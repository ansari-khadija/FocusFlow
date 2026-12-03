const API_URL = "http://127.0.0.1:8000";

// ==================================================
// GLOBAL VARIABLES
// ==================================================
let nextDashboardSession = null;
let currentStudent = null;
let currentTasks = [];
let timetableSubjects = [];
let generatedTimetable = [];

let timerInterval = null;
let remainingSeconds = 25 * 60;
let selectedMinutes = 25;
let focusMode = "focus";
let timerRunning = false;
let activeSessionId = null;
let timerPaused = false;
let currentTimetableSessionId = null;

const studyDays = [
    "Monday", "Tuesday", "Wednesday", "Thursday",
    "Friday", "Saturday", "Sunday"
];

// ==================================================
// HELPERS
// ==================================================

function getElement(id) {
    return document.getElementById(id);
}

function setText(id, value) {
    const element = getElement(id);
    if (element) element.textContent = value;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function showMessage(id, message, success = true) {
    const element = getElement(id);
    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "green" : "red";
}

function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getArrayResponse(response, key) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.[key])) return response[key];
    return [];
}

// ==================================================
// API REQUEST — REPLACE COMPLETELY
// ==================================================

async function apiRequest(endpoint, options = {}) {
    const token = localStorage.getItem("access_token");

    const headers = new Headers(options.headers || {});

    if (options.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }

    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    let response;

    try {
        response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers
        });
    } catch (error) {
        console.error("Actual fetch error:", error);
        console.error("Failed endpoint:", endpoint);
        console.error("API URL:", API_URL);

        throw error;
    }
    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        localStorage.removeItem("access_token");

        currentStudent = null;
        showLogin();

        showMessage(
            "loginMessage",
            "Session expired. Please login again.",
            false
        );

        throw new Error("Invalid or expired token. Login again.");
    }

    if (!response.ok) {
        throw new Error(
            data.detail || `Request failed: ${response.status}`
        );
    }

    return data;
}
// ==================================================
// PAGE SWITCHING
// ==================================================

function showLogin() {
    getElement("loginPage")?.classList.remove("hidden");
    getElement("registerPage")?.classList.add("hidden");
    getElement("dashboardPage")?.classList.add("hidden");
}

function showRegister() {
    getElement("loginPage")?.classList.add("hidden");
    getElement("registerPage")?.classList.remove("hidden");
    getElement("dashboardPage")?.classList.add("hidden");
}

function showDashboard() {
    getElement("loginPage")?.classList.add("hidden");
    getElement("registerPage")?.classList.add("hidden");
    getElement("dashboardPage")?.classList.remove("hidden");
}

getElement("showRegister")?.addEventListener("click", event => {
    event.preventDefault();
    showRegister();
});

getElement("showLogin")?.addEventListener("click", event => {
    event.preventDefault();
    showLogin();
});

// ==================================================
// REGISTRATION
// ==================================================

getElement("registerForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const student = {
        name: getElement("registerName").value.trim(),
        email: getElement("registerEmail").value.trim(),
        password: getElement("registerPassword").value
    };

    if (!student.name || !student.email || !student.password) {
        showMessage("registerMessage", "Please fill in all fields.", false);
        return;
    }

    showMessage("registerMessage", "Creating account...");

    try {
        await apiRequest("/students/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(student)
        });

        showMessage("registerMessage", "Account created! Please login.");
        getElement("registerForm").reset();

        setTimeout(showLogin, 1200);

    } catch (error) {
        showMessage("registerMessage", error.message, false);
    }
});

// ==================================================
// LOGIN
// ==================================================

getElement("loginForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const formData = new URLSearchParams();

    formData.append("username", getElement("loginEmail").value.trim());
    formData.append("password", getElement("loginPassword").value);

    showMessage("loginMessage", "Logging in...");

    try {
        const response = await fetch(`${API_URL}/students/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: formData
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.detail || "Login failed.");
        }

        if (!data.access_token) {
            throw new Error("Access token was not returned.");
        }

        localStorage.setItem("access_token", data.access_token);

        await loadDashboard();

    } catch (error) {
        showMessage("loginMessage", error.message, false);
    }
});

// ==================================================
// DASHBOARD
// ==================================================

async function loadDashboard() {
    try {
        currentStudent = await apiRequest("/students/me");

        showDashboard();

        const name = currentStudent.name || "Student";

        setText("userName", name);
        setText("welcomeName", name);
        setText("userAvatar", name.charAt(0).toUpperCase());

        await Promise.all([
            loadTasks(),
            loadFocusStatistics(),
            loadTimetableSubjects()
        ]);

        await restoreActiveFocusSession();

        await loadNextTimetableSession();

    } catch (error) {
        console.error("Dashboard error:", error);

        localStorage.removeItem("access_token");
        currentStudent = null;

        showLogin();
        showMessage("loginMessage", error.message, false);
    }
}

// ==================================================
// TASK MANAGER
// ==================================================

async function loadTasks() {
    try {
        const response = await apiRequest("/tasks/");

        currentTasks = getArrayResponse(response, "tasks");

        renderTasks();

    } catch (error) {
        console.error("Task loading error:", error);

        setText("dashboardTasks", "Unable to load tasks.");
        setText("tasksContent", "Unable to load tasks.");
    }
}

function renderTasks() {
    const container = getElement("tasksContent");
    const dashboardContainer = getElement("dashboardTasks");

    const completed = currentTasks.filter(task => task.completed).length;

    setText("totalTasks", currentTasks.length);
    setText("completedTasks", completed);

    if (dashboardContainer) {
        dashboardContainer.innerHTML = currentTasks.length
            ? currentTasks.slice(0, 5).map(task => `
                <div class="task-preview">
                    <span>${escapeHTML(task.title)}</span>
                    <span>${task.completed ? "Completed" : "Pending"}</span>
                </div>
            `).join("")
            : '<p class="empty-state">No tasks yet. Add your first task!</p>';
    }

    if (!container) return;

    if (!currentTasks.length) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>No tasks yet!</h3>
                <p>Add your first task to get started.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = currentTasks.map(task => `
        <div class="task-card">
            <div class="task-details">
                <h3>${escapeHTML(task.title)}</h3>
                <p>${escapeHTML(task.description || "No description")}</p>
                <small>Deadline: ${escapeHTML(task.deadline || "Not set")}</small>
                <p><strong>${task.completed ? "Completed" : "Pending"}</strong></p>
            </div>

            <div class="task-actions">
                ${!task.completed ? `
                    <button type="button"
                        class="primary-button"
                        data-action="complete"
                        data-id="${Number(task.id)}">
                        Complete
                    </button>
                ` : ""}

                <button type="button"
                    class="delete-button"
                    data-action="delete"
                    data-id="${Number(task.id)}">
                    Delete
                </button>
            </div>
        </div>
    `).join("");
}

// ADD TASK

getElement("taskForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const title = getElement("taskTitle").value.trim();
    const description = getElement("taskDescription").value.trim();
    const deadlineValue = getElement("taskDeadline")?.value || "";

    if (!title) {
        showMessage("taskMessage", "Please enter a task title.", false);
        return;
    }

    const taskData = {
        title,
        description,
        deadline: deadlineValue || null
    };

    try {
        await apiRequest("/tasks/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(taskData)
        });

        getElement("taskForm").reset();

        showMessage("taskMessage", "Task added successfully!");

        await loadTasks();

    } catch (error) {
        showMessage("taskMessage", error.message, false);
    }
});

// COMPLETE OR DELETE TASK

getElement("tasksContent")?.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const taskId = button.dataset.id;
    const action = button.dataset.action;

    if (action === "delete" &&
        !confirm("Are you sure you want to delete this task?")) {
        return;
    }

    button.disabled = true;

    try {
        if (action === "complete") {
            await apiRequest(`/tasks/${taskId}/complete`, {
                method: "PUT"
            });
        } else if (action === "delete") {
            await apiRequest(`/tasks/${taskId}`, {
                method: "DELETE"
            });
        }

        await loadTasks();

    } catch (error) {
        alert(error.message);
        button.disabled = false;
    }
});

// ==================================================
// FOCUS STATISTICS
// ==================================================

async function loadFocusStatistics() {
    try {
        const stats = await apiRequest("/focus/statistics");

        const totalMinutes = Number(stats.total_study_minutes ?? 0);
        const totalSessions = Number(stats.total_sessions ?? 0);

        setText("studyTime", `${totalMinutes} min`);
        setText("totalSessions", totalSessions);

    } catch (error) {
        console.error("Focus statistics error:", error);

        setText("studyTime", "--");
        setText("totalSessions", "--");
    }
}

// ==================================================
// NAVIGATION
// ==================================================

const pageNames = {
    home: "Dashboard",
    focus: "Focus Timer",
    tasks: "Task Manager",
    timetable: "Timetable",
    progress: "Study Progress",
    profile: "My Profile"
};

function openPage(page) {
    document.querySelectorAll(".page-section").forEach(section => {
        section.classList.add("hidden");
    });

    getElement(`${page}Section`)?.classList.remove("hidden");

    setText("pageTitle", pageNames[page] || "Dashboard");

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle("active", link.dataset.page === page);
    });

    if (page === "focus") loadFocusHistory();
    if (page === "timetable") loadTimetable();
    if (page === "profile") loadProfile();
    if (page === "tasks") loadTasks();
    if (page === "progress") loadTimetableProgress();
}

document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", event => {
        event.preventDefault();
        openPage(button.dataset.page);
    });
});

// ==================================================
// PROFILE
// ==================================================

async function loadProfile() {
    if (!currentStudent) return;

    showMessage("profileMessage", "Loading profile...");

    try {
        const name = currentStudent.name || "Student";
        const email = currentStudent.email || "Not available";
        const studentId = currentStudent.id ?? "Not available";

        setText("profileAvatar", name.charAt(0).toUpperCase());
        setText("profileName", name);
        setText("profileEmail", email);
        setText("profileFullName", name);
        setText("profileEmailInfo", email);
        setText("profileStudentId", studentId);

        const [focus, progress] = await Promise.all([
            apiRequest("/focus/statistics"),
            apiRequest("/timetable/progress")
        ]);

        const totalSessions = Number(focus.total_sessions ?? 0);
        const totalMinutes = Number(focus.total_study_minutes ?? 0);

        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        const weeklyPercentage = Number(
            progress.weekly_completion_percentage ?? 0
        );

        setText("profileTotalSessions", totalSessions);

        setText(
            "profileStudyTime",
            hours > 0 ? `${hours}h ${minutes}m` : `${minutes} min`
        );

        setText("profileWeeklyProgress", `${weeklyPercentage.toFixed(1)}%`);

        showMessage("profileMessage", "Profile loaded successfully.");

    } catch (error) {
        console.error("Profile error:", error);
        showMessage("profileMessage", "Unable to load profile statistics.", false);
    }
}


 // ==================================================
 // LOGOUT — FIXED
 // ==================================================

function logout() {
    // Remove authentication
    localStorage.removeItem("access_token");

    // Reset application state
    currentStudent = null;
    currentTasks = [];
    timetableSubjects = [];
    generatedTimetable = [];
    nextDashboardSession = null;

    activeSessionId = null;
    currentTimetableSessionId = null;

    timerPaused = false;
    timerRunning = false;
    remainingSeconds = 25 * 60;
    selectedMinutes = 25;
    focusMode = "focus";

    // Stop timer safely
    if (timerInterval !== null) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    // Clear user information
    setText("userName", "");
    setText("welcomeName", "");
    setText("userAvatar", "");
    setText("nextStudySession", "No upcoming study session");

    // Clear previous user's rendered data
    [
        "subjectList",
        "generatedTimetable",
        "dashboardSubjects",
        "dashboardTasks",
        "tasksContent",
        "focusHistory",
        "subjectProgressList"
    ].forEach(id => {
        const element = getElement(id);
        if (element) element.innerHTML = "";
    });

    // Reset focus subject dropdown
    const subjectSelect = getElement("focusSubject");

    if (subjectSelect) {
        subjectSelect.innerHTML =
            '<option value="">Select a subject</option>';
    }

    // Reset login form
    getElement("loginForm")?.reset();

    // Use your EXISTING page-switching function
    showLogin();

    // Clear messages
    showMessage("loginMessage", "");
    showMessage("registerMessage", "");
    showMessage("taskMessage", "");
    showMessage("focusMessage", "");

    console.log("Logged out successfully.");
}

// Attach logout button
getElement("logoutButton")?.addEventListener("click", logout);

// ==================================================
// FOCUS TIMER
// ==================================================

const timerDisplay = getElement("timerDisplay");
const timerStatus = getElement("timerStatus");
const focusSubject = getElement("focusSubject");

const startTimerButton = getElement("startTimer");
const pauseTimerButton = getElement("pauseTimer");
const resetTimerButton = getElement("resetTimer");

// CONNECT TIMETABLE DURATION TO FOCUS TIMER
focusSubject?.addEventListener("change", async () => {
    if (timerRunning || activeSessionId !== null) return;

    const subject = focusSubject.value.trim();

    if (!subject) return;

    try {
        // Get the latest generated timetable sessions
        const response = await timetableRequest("/generated");

        generatedTimetable = getArrayResponse(response, "sessions");

        // Find the earliest pending session for this subject
        const session = generatedTimetable
            .filter(s =>
                s.subject.toLowerCase() === subject.toLowerCase() &&
                !s.completed
            )
            .sort((a, b) =>
                `${a.study_date} ${a.start_time}`.localeCompare(
                    `${b.study_date} ${b.start_time}`
                )
            )[0];

        if (!session) {
            currentTimetableSessionId = null;
            showMessage(
                "focusMessage",
                "No pending timetable session found for this subject. Using the default timer."
            );
            return;
        }

        const start = String(session.start_time).slice(0, 5).split(":");
        const end = String(session.end_time).slice(0, 5).split(":");

        const duration =
            (Number(end[0]) * 60 + Number(end[1])) -
            (Number(start[0]) * 60 + Number(start[1]));

        if (duration <= 0) {
            throw new Error("Invalid timetable session duration.");
        }

        selectedMinutes = duration;
        remainingSeconds = duration * 60;
        currentTimetableSessionId = session.id;

        focusMode = "focus";
        timerPaused = false;

        document.querySelectorAll(".focus-mode").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.mode === "focus"
            );
        });

        updateTimerDisplay();

        showMessage(
            "focusMessage",
            `${subject}: ${duration}-minute timetable session loaded.`
        );

    } catch (error) {
        console.error("Timetable duration error:", error);
        showMessage("focusMessage", error.message, false);
    }
});

function updateTimerDisplay() {
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;

    if (timerDisplay) {
        timerDisplay.textContent =
            `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
}

function runTimer() {
    if (timerInterval !== null) {
        clearInterval(timerInterval);
    }

    timerRunning = true;

    timerInterval = setInterval(async () => {
        if (remainingSeconds > 0) {
            remainingSeconds--;
            updateTimerDisplay();
        }

        if (remainingSeconds <= 0) {
            clearInterval(timerInterval);
            timerInterval = null;
            timerRunning = false;

            await finishTimer();
        }
    }, 1000);
}

// SELECT TIMER MODE

document.querySelectorAll(".focus-mode").forEach(button => {
    button.addEventListener("click", () => {
        if (timerRunning || activeSessionId !== null) {
            showMessage(
                "focusMessage",
                "Reset your current session before changing modes.",
                false
            );
            return;
        }

        document.querySelectorAll(".focus-mode").forEach(item => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        selectedMinutes = Number(button.dataset.minutes);
        focusMode = button.dataset.mode;

        remainingSeconds = selectedMinutes * 60;
        timerPaused = false;
        currentTimetableSessionId = null;

        if (timerStatus) {
            timerStatus.textContent =
                focusMode === "focus" ? "Ready to focus!" : "Ready for a break?";
        }

        showMessage("focusMessage", "");

        if (startTimerButton) startTimerButton.disabled = false;
        if (pauseTimerButton) pauseTimerButton.disabled = true;

        updateTimerDisplay();
    });
});

// START OR RESUME TIMER

startTimerButton?.addEventListener("click", async () => {
    if (timerRunning) return;

    startTimerButton.disabled = true;
    showMessage("focusMessage", "");

    try {
        if (focusMode === "focus" && activeSessionId !== null) {
            if (timerPaused) {
                await apiRequest(`/focus/resume/${activeSessionId}`, {
                    method: "POST"
                });

                timerPaused = false;
            }

        } else if (focusMode === "focus") {
            const subject = focusSubject?.value.trim();

            if (!subject) {
                showMessage("focusMessage", "Please select a subject.", false);
                focusSubject?.focus();
                startTimerButton.disabled = false;
                return;
            }

            const result = await apiRequest(
                `/focus/start?subject=${encodeURIComponent(subject)}&duration_seconds=${selectedMinutes * 60}`,
                { method: "POST" }
            );

            activeSessionId = result.session_id;
            timerPaused = false;

            showMessage("focusMessage", "Study session started!");
        }

        timerRunning = true;

        if (timerStatus) {
            timerStatus.textContent =
                focusMode === "focus" ? "Stay focused!" : "Enjoy your break!";
        }

        startTimerButton.disabled = true;

        if (pauseTimerButton) pauseTimerButton.disabled = false;

        runTimer();

    } catch (error) {
        showMessage("focusMessage", error.message, false);
        startTimerButton.disabled = false;
    }
});

// PAUSE TIMER

pauseTimerButton?.addEventListener("click", async () => {
    if (!timerRunning) return;

    pauseTimerButton.disabled = true;

    try {
        if (focusMode === "focus" && activeSessionId !== null) {
            await apiRequest(`/focus/pause/${activeSessionId}`, {
                method: "POST"
            });

            timerPaused = true;
        }

        clearInterval(timerInterval);
        timerInterval = null;
        timerRunning = false;

        if (timerStatus) timerStatus.textContent = "Timer paused";

        if (startTimerButton) startTimerButton.disabled = false;

        pauseTimerButton.disabled = true;

        showMessage("focusMessage", "Your timer is paused.");

    } catch (error) {
        showMessage("focusMessage", `Unable to pause: ${error.message}`, false);
        pauseTimerButton.disabled = false;
    }
});

// STOP BACKEND SESSION

async function stopFocusSession() {
    if (activeSessionId === null) return true;

    const sessionId = activeSessionId;

    try {
        const result = await apiRequest(`/focus/stop/${sessionId}`, {
            method: "POST"
        });

        activeSessionId = null;
        timerPaused = false;

        showMessage(
            "focusMessage",
            `Session saved! ${result.duration_minutes ?? 0} minutes studied.`
        );

        await Promise.all([
            loadFocusStatistics(),
            loadFocusHistory()
        ]);

        return true;

    } catch (error) {
        showMessage("focusMessage", `Unable to save session: ${error.message}`, false);
        return false;
    }
}

// FINISH TIMER

async function finishTimer() {
    if (focusMode === "focus") {
        const stopped = await stopFocusSession();

        if (stopped) {
            if (timerStatus) timerStatus.textContent = "Focus session completed!";

            showMessage(
                "focusMessage",
                "Well done! Your study session has been saved."
            );

            // Mark generated timetable session completed
            if (currentTimetableSessionId !== null) {
                try {
                    await apiRequest(
                        `/timetable/complete/${currentTimetableSessionId}`,
                        { method: "PUT" }
                    );

                    await loadTimetable();
                    await loadTimetableProgress();

                } catch (error) {
                    console.error("Timetable completion error:", error);
                }

                currentTimetableSessionId = null;
            }

        } else {
            if (timerStatus) timerStatus.textContent = "Session could not be saved";
        }

    } else {
        if (timerStatus) timerStatus.textContent = "Break completed!";
        showMessage("focusMessage", "Break finished. Well done!");
    }

    if (startTimerButton) startTimerButton.disabled = false;
    if (pauseTimerButton) pauseTimerButton.disabled = true;
}

// RESET TIMER

resetTimerButton?.addEventListener("click", async () => {
    resetTimerButton.disabled = true;

    if (timerInterval !== null) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    timerRunning = false;

    if (activeSessionId !== null) {
        const stopped = await stopFocusSession();

        if (!stopped) {
            if (timerStatus) timerStatus.textContent = "Unable to reset session";

            resetTimerButton.disabled = false;

            if (startTimerButton) startTimerButton.disabled = false;
            if (pauseTimerButton) pauseTimerButton.disabled = true;

            return;
        }
    }

    remainingSeconds = selectedMinutes * 60;
    timerPaused = false;
    currentTimetableSessionId = null;

    if (timerStatus) {
        timerStatus.textContent =
            focusMode === "focus" ? "Ready to focus!" : "Ready for a break?";
    }

    showMessage("focusMessage", "");

    if (startTimerButton) startTimerButton.disabled = false;
    if (pauseTimerButton) pauseTimerButton.disabled = true;

    resetTimerButton.disabled = false;

    updateTimerDisplay();
});

// RESTORE ACTIVE SESSION

async function restoreActiveFocusSession() {
    try {
        const result = await apiRequest("/focus/active");

        if (!result.active || !result.session) return;

        const session = result.session;

        activeSessionId = session.session_id;
        focusMode = "focus";
        timerPaused = Boolean(session.paused);

        const plannedSeconds =
            Number(session.planned_duration_seconds) || 25 * 60;

        selectedMinutes = Math.max(1, Math.ceil(plannedSeconds / 60));

        remainingSeconds = Math.max(
            0,
            plannedSeconds - Number(session.elapsed_seconds || 0)
        );

        if (focusSubject) focusSubject.value = session.subject || "";

        document.querySelectorAll(".focus-mode").forEach(button => {
            const selected =
                button.dataset.mode === "focus" &&
                Number(button.dataset.minutes) === selectedMinutes;

            button.classList.toggle("active", selected);
        });

        updateTimerDisplay();

        if (remainingSeconds <= 0) {
            if (timerStatus) timerStatus.textContent = "Finishing your session...";

            if (startTimerButton) startTimerButton.disabled = true;
            if (pauseTimerButton) pauseTimerButton.disabled = true;

            await finishTimer();
            return;
        }

        if (session.paused) {
            timerRunning = false;

            if (timerStatus) timerStatus.textContent = "Timer paused";

            showMessage(
                "focusMessage",
                "Previous session restored. Press Start to resume."
            );

            if (startTimerButton) startTimerButton.disabled = false;
            if (pauseTimerButton) pauseTimerButton.disabled = true;

        } else {
            if (timerStatus) timerStatus.textContent = "Study session restored!";

            showMessage(
                "focusMessage",
                "Your active study session has been recovered."
            );

            if (startTimerButton) startTimerButton.disabled = true;
            if (pauseTimerButton) pauseTimerButton.disabled = false;

            runTimer();
        }

    } catch (error) {
        console.error("Session recovery error:", error);
    }
}

 // ==================================================
 // LOAD AND DISPLAY RECENT STUDY HISTORY
 // ==================================================


async function loadFocusHistory() {
    const container = getElement("focusHistory");

    if (!container) return;

    try {
        const data = await apiRequest("/focus/history");

        const sessions = Array.isArray(data.sessions)
            ? data.sessions
            : [];

        if (sessions.length === 0) {
            container.innerHTML = `
                <p class="empty-history">
                    No study sessions yet. Start your first session!
                </p>
            `;
            return;
        }

        container.innerHTML = sessions.slice(0, 5).map(session => `
            <div class="history-item">

                <div class="history-details">
                    <h4>${escapeHTML(session.subject || "Study Session")}</h4>

                    <small>
                        ${session.start_time
                            ? new Date(session.start_time).toLocaleDateString()
                            : ""}
                    </small>
                </div>

                <strong>
                    ${Number(session.duration_minutes || 0)} min
                </strong>

                <button
                    type="button"
                    class="history-delete-button"
                    data-history-id="${Number(session.session_id)}"
                    aria-label="Delete study history">
                    Delete
                </button>

            </div>
        `).join("");

    } catch (error) {
        console.error("Focus history error:", error);
        container.textContent = "Unable to load study history.";
    }
}
// ==================================================
// DELETE A STUDY HISTORY RECORD
// ==================================================


getElement("focusHistory")?.addEventListener("click", async event => {

    const button = event.target.closest(".history-delete-button");

    if (!button) return;

    const sessionId = button.dataset.historyId;

    if (!sessionId || !Number.isInteger(Number(sessionId))) {
        alert("Invalid study session ID.");
        return;
    }

    if (!confirm("Are you sure you want to delete this study history?")) {
        return;
    }

    button.disabled = true;
    button.textContent = "Deleting...";

    try {

        await apiRequest(`/focus/history/${sessionId}`, {
            method: "DELETE"
        });

        await Promise.all([
            loadFocusHistory(),
            loadFocusStatistics()
        ]);

        console.log("Study history deleted successfully.");

    } catch (error) {

        alert("Unable to delete history: " + error.message);

        button.disabled = false;
        button.textContent = "Delete";
    }
});

// ==================================================
// FOCUSFLOW TIMETABLE MODULE - FIXED
// ==================================================

function timetableRequest(endpoint, options = {}) {
    return apiRequest(`/timetable${endpoint}`, options);
}

function getSubjectDaysStorageKey() {
    return `focusflow_subject_days_${currentStudent?.id || "default"}`;
}

function getSavedSubjectDays() {
    try {
        return JSON.parse(
            localStorage.getItem(getSubjectDaysStorageKey()) || "{}"
        );
    } catch {
        return {};
    }
}

// Remove duplicate names from the displayed list.
// Existing database records are not deleted.
function uniqueSubjects(subjects) {
    const seen = new Set();

    return subjects.filter(subject => {
        const key = String(subject.subject || "")
            .trim()
            .toLowerCase();

        if (!key || seen.has(key)) return false;

        seen.add(key);
        return true;
    });
}

// ==================================================
// CREATE SUBJECT FORMS
// ==================================================

function createSubjectForms() {
    const count = Number(getElement("subjectCount")?.value);
    const container = getElement("subjectForms");

    if (!container) return;

    if (!Number.isInteger(count) || count < 1 || count > 15) {
        showMessage("subjectMessage", "Select 1-15 subjects.", false);
        return;
    }

    container.innerHTML = "";

    for (let i = 1; i <= count; i++) {
        const form = document.createElement("div");
        form.className = "subject-form";

        form.innerHTML = `
            <h3>Subject ${i}</h3>

            <label>Subject Name</label>
            <input class="new-subject-name"
                maxlength="100"
                required
                placeholder="Enter subject name">

            <label>Importance / Priority</label>
            <select class="new-subject-priority">
                <option value="1">1 - Low</option>
                <option value="2">2 - Normal</option>
                <option value="3" selected>3 - Medium</option>
                <option value="4">4 - High</option>
                <option value="5">5 - Very High</option>
            </select>

            <label>Study Session Duration (minutes)</label>
            <input type="number"
                class="new-subject-duration"
                value="45"
                min="15"
                max="480"
                required>

            <label>Exam Date (Optional)</label>
            <input type="date" class="new-subject-exam">

            <p>This duration will be used when generating your timetable.</p>

            <label>Which days do you want to study this subject?</label>

            <div class="study-days-options">
                ${studyDays.map(day => `
                    <label>
                        <input type="checkbox"
                            class="new-subject-day"
                            value="${day}">
                        ${day}
                    </label>
                `).join("")}
            </div>
        `;

        container.appendChild(form);
    }

    showMessage("subjectMessage", "Subject forms created.");
}

// ==================================================
// SAVE OR UPDATE SUBJECTS
// ==================================================

async function saveTimetableSubjects() {
    const forms = document.querySelectorAll(".subject-form");

    if (!forms.length) {
        showMessage("subjectMessage", "Generate subject forms first.", false);
        return;
    }

    const savedDays = getSavedSubjectDays();
    const submitted = new Set();
    const button = getElement("saveSubjects");

    button.disabled = true;

    try {
        // Always fetch the latest records before saving.
        const response = await timetableRequest("/subjects");
        timetableSubjects = uniqueSubjects(
            getArrayResponse(response, "subjects")
        );

        for (let i = 0; i < forms.length; i++) {
            const form = forms[i];

            const name = form.querySelector(".new-subject-name")
                .value.trim();

            const priority = Number(
                form.querySelector(".new-subject-priority").value
            );

            const duration = Number(
                form.querySelector(".new-subject-duration").value
            );

            const examDate =
                form.querySelector(".new-subject-exam").value || null;

            const days = Array.from(
                form.querySelectorAll(".new-subject-day:checked")
            ).map(input => input.value);

            const key = name.toLowerCase();

            if (!name || submitted.has(key)) {
                throw new Error(
                    !name ? `Enter Subject ${i + 1} name.` :
                    `Duplicate subject: ${name}`
                );
            }

            if (priority < 1 || priority > 5 ||
                !Number.isInteger(priority)) {
                throw new Error(`Invalid priority for ${name}.`);
            }

            if (!Number.isInteger(duration) ||
                duration < 15 || duration > 480) {
                throw new Error(`Invalid duration for ${name}.`);
            }

            if (!days.length) {
                throw new Error(`Select study days for ${name}.`);
            }

            if (examDate && examDate < formatDate(new Date())) {
                throw new Error(`Exam date for ${name} is in the past.`);
            }

            submitted.add(key);

            const existing = timetableSubjects.find(
                item => String(item.subject).trim().toLowerCase() === key
            );

           const payload = {
                subject: name,
                priority: priority,
                exam_date: examDate,
                study_days: days,
                duration_minutes_per_week: days.length * duration,
                duration_minutes_per_session: duration
            };

            if (existing) {
                await timetableRequest(`/subjects/${existing.id}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                });
            } else {
                await timetableRequest("/subjects", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                });
            }

            savedDays[key] = days;
        }

        localStorage.setItem(
            getSubjectDaysStorageKey(),
            JSON.stringify(savedDays)
        );

        showMessage("subjectMessage", "Subjects saved successfully!");

        await loadTimetableSubjects();

    } catch (error) {
        showMessage("subjectMessage", error.message, false);
    } finally {
        button.disabled = false;
    }
}

// ==================================================
// LOAD AND DISPLAY SUBJECTS
// ==================================================

async function loadTimetableSubjects() {
    const container = getElement("subjectList");

    try {
        const response = await timetableRequest("/subjects");

        timetableSubjects = uniqueSubjects(
            getArrayResponse(response, "subjects")
        );

        updateFocusSubjectOptions();
        renderDashboardSubjects();

        if (!container) return;

        if (!timetableSubjects.length) {
            container.innerHTML = "<p>No subjects added yet.</p>";
            return;
        }

        const savedDays = getSavedSubjectDays();

        container.innerHTML = timetableSubjects.map(subject => {
            const key = subject.subject.trim().toLowerCase();

            let days = subject.study_days;

            if (typeof days === "string") {
                try {
                    days = JSON.parse(days);
                } catch {
                    days = days.split(",");
                }
            }

            if (!Array.isArray(days) || !days.length) {
                days = savedDays[key] || [];
            }

            return `
                <div class="subject-item">
                    <h3>${escapeHTML(subject.subject)}</h3>

                    <p>Priority: ${Number(subject.priority)} / 5</p>

                    <p>
                        Session Duration:
                        ${Number(subject.duration_minutes_per_session || 45)}
                        minutes
                    </p>

                    <p>
                        Exam Date:
                        ${escapeHTML(subject.exam_date || "Not set")}
                    </p>

                    <p>
                        Study Days:
                        ${days.length
                            ? days.map(day => escapeHTML(day.trim())).join(", ")
                            : "Not selected"}
                    </p>

                    <button
                        type="button"
                        class="delete-subject-button"
                        data-id="${Number(subject.id)}">
                        Delete Subject
                    </button>
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Subject loading error:", error);

        if (container) {
            container.textContent = error.message;
        }
    }
}

// ==================================================
// FOCUS TIMER SUBJECTS
// ==================================================

function updateFocusSubjectOptions() {
    const select = getElement("focusSubject");
    if (!select) return;

    const previous = select.value;

    select.innerHTML = `
        <option value="">Select a subject</option>
        ${timetableSubjects.map(subject => `
            <option value="${escapeHTML(subject.subject)}">
                ${escapeHTML(subject.subject)}
            </option>
        `).join("")}
    `;

    if (timetableSubjects.some(s => s.subject === previous)) {
        select.value = previous;
    }
}

// ==================================================
// DASHBOARD SUBJECTS
// ==================================================

function renderDashboardSubjects() {
    const container = getElement("dashboardSubjects");
    if (!container) return;

    container.innerHTML = timetableSubjects.length
        ? timetableSubjects.map(subject => `
            <div class="task-preview">
                <span>${escapeHTML(subject.subject)}</span>
                <span>Priority: ${Number(subject.priority)}/5</span>
            </div>
        `).join("")
        : "<p>No subjects added yet.</p>";
}

// ==================================================
// DELETE SUBJECT
// ==================================================

getElement("subjectList")?.addEventListener("click", async event => {
    const button = event.target.closest(".delete-subject-button");
    if (!button) return;

    const id = Number(button.dataset.id);

    const subject = timetableSubjects.find(
        item => Number(item.id) === id
    );

    if (!subject || !confirm(`Delete ${subject.subject}?`)) return;

    button.disabled = true;

    try {
        await timetableRequest(`/subjects/${id}`, {
            method: "DELETE"
        });

        const saved = getSavedSubjectDays();
        delete saved[subject.subject.toLowerCase()];

        localStorage.setItem(
            getSubjectDaysStorageKey(),
            JSON.stringify(saved)
        );

        await loadTimetableSubjects();
        await loadTimetable();

        showMessage("subjectMessage", "Subject deleted successfully!");

    } catch (error) {
        button.disabled = false;
        showMessage("subjectMessage", error.message, false);
    }
});

// ==================================================
// SAVE AVAILABILITY
// ==================================================

async function saveBackendAvailability() {
    const saved = getSavedSubjectDays();
    const selected = new Set();

    Object.values(saved).forEach(days => {
        if (Array.isArray(days)) {
            days.forEach(day => selected.add(day));
        }
    });

    if (!selected.size) {
        throw new Error("Save subjects and select study days first.");
    }

    const response = await timetableRequest("/availability");

    const existing = new Set(
        getArrayResponse(response, "availability").map(
            item => String(item.day_of_week).toLowerCase()
        )
    );

    for (const day of selected) {
        if (existing.has(day.toLowerCase())) continue;

        await timetableRequest("/availability", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                day_of_week: day,
                start_time: "15:00:00",
                end_time: "21:00:00"
            })
        });
    }
}

// ==================================================
// GENERATE TIMETABLE
// ==================================================


async function generateTimetable() {
    const button = getElement("generateTimetable");

        if (button) button.disabled = true;

        try {
            await loadTimetableSubjects();

            if (!timetableSubjects.length) {
                throw new Error("Add subjects first.");
            }

            await saveBackendAvailability();

            showMessage("generateMessage", "Creating your study plan...");

            const result = await timetableRequest("/generate", {
                method: "POST"
            });

            await loadTimetable();
            await loadNextTimetableSession();

            // Automatically create timetable sessions as tasks
            const sessions = generatedTimetable || [];

            const existingTasks = await apiRequest("/tasks/");
            const tasks = getArrayResponse(existingTasks, "tasks");

            for (const session of sessions) {
                if (session.completed || session.study_date < formatDate(new Date())) {
                    continue;
                }

                const taskTitle =
                    `Study ${session.subject} - ${session.study_date}`;

                const alreadyExists = tasks.some(
                    task => task.title === taskTitle
                );

                if (alreadyExists) continue;

                await apiRequest("/tasks/", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        title: taskTitle,
                        description:
                            `Study ${session.subject} from ` +
                            `${String(session.start_time).slice(0, 5)} to ` +
                            `${String(session.end_time).slice(0, 5)}. ` +
                            `Duration: ${Math.round(
                                (
                                    new Date(`1970-01-01T${session.end_time}`) -
                                    new Date(`1970-01-01T${session.start_time}`)
                                ) / 60000
                            )} minutes.`,
                        deadline: session.study_date
                    })
                });
            }

            await loadTasks();
            await loadNextTimetableSession();

            showMessage(
                "generateMessage",
                `Study plan generated! ${result.generated_sessions || 0} sessions created.`
            );

        } catch (error) {
            showMessage("generateMessage", error.message, false);
        } finally {
            if (button) button.disabled = false;
        }
}

// ==================================================
// LOAD TABLES
// ==================================================
async function loadTimetable() {
    const container = getElement("generatedTimetable");

    if (!container) return;

    try {
        await loadTimetableSubjects();

        const response = await timetableRequest("/generated");

        generatedTimetable = getArrayResponse(response, "sessions");

        generatedTimetable.sort((a, b) =>
            `${a.study_date} ${a.start_time}`.localeCompare(
                `${b.study_date} ${b.start_time}`
            )
        );

        const today = formatDate(new Date());

        const getStatus = session => {
            if (session.completed) return "Completed";
            if (session.study_date < today) return "Missed";
            return "Pending";
        };

        const studyRows = generatedTimetable.map(session => {
            const status = getStatus(session);

            return `
                <tr>
                    <td>${escapeHTML(session.subject)}</td>

                    <td>
                        ${escapeHTML(String(session.start_time).slice(0, 5))}
                        -
                        ${escapeHTML(String(session.end_time).slice(0, 5))}
                    </td>

                    <td>${escapeHTML(session.study_date)}</td>

                    <td>
                        <span class="schedule-status status-${status.toLowerCase()}">
                            ${status}
                        </span>
                    </td>

                    <td>
                        ${!session.completed ? `
                            <button
                                type="button"
                                class="start-timetable-session"
                                data-id="${Number(session.id)}">
                                Start
                            </button>

                            <button
                                type="button"
                                class="complete-timetable-session"
                                data-id="${Number(session.id)}">
                                Complete
                            </button>
                        ` : ""}

                        <button
                            type="button"
                            class="delete-timetable-session"
                            data-id="${Number(session.id)}">
                            Delete
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        const exams = timetableSubjects
            .filter(subject => subject.exam_date)
            .sort((a, b) => a.exam_date.localeCompare(b.exam_date));

        const examRows = exams.map(subject => {
            const daysLeft = Math.ceil(
                (
                    new Date(subject.exam_date + "T00:00:00") -
                    new Date(today + "T00:00:00")
                ) / 86400000
            );

            return `
                <tr>
                    <td>${escapeHTML(subject.subject)}</td>
                    <td>${escapeHTML(subject.exam_date)}</td>
                    <td>
                        ${daysLeft < 0
                            ? "Date passed"
                            : daysLeft === 0
                                ? "Today"
                                : `${daysLeft} days left`}
                    </td>
                </tr>
            `;
        }).join("");

        container.innerHTML = `
            <div class="table-responsive">
                <table class="study-schedule-table">
                    <thead>
                        <tr>
                            <th>Subject</th>
                            <th>Duration / Time</th>
                            <th>Session Date</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${studyRows || `
                            <tr>
                                <td colspan="5">
                                    No study sessions generated.
                                </td>
                            </tr>
                        `}
                    </tbody>
                </table>
            </div>

            <div class="table-responsive exam-table-section">
                <h3>Upcoming Exams</h3>

                <table class="exam-date-table">
                    <thead>
                        <tr>
                            <th>Subject</th>
                            <th>Exam Date</th>
                            <th>Reminder</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${examRows || `
                            <tr>
                                <td colspan="3">
                                    No exam dates added yet.
                                </td>
                            </tr>
                        `}
                    </tbody>
                </table>
            </div>
        `;

    } catch (error) {
        console.error("Timetable error:", error);
        container.textContent = error.message;
    }
}

// ==================================================
// TIMETABLE BUTTON EVENTS - SINGLE HANDLER
// ==================================================

getElement("generatedTimetable")?.addEventListener("click", async event => {
    const startButton = event.target.closest(".start-timetable-session");
    const completeButton = event.target.closest(".complete-timetable-session");
    const deleteButton = event.target.closest(".delete-timetable-session");

    try {
        if (startButton) {
            const session = generatedTimetable.find(
                s => Number(s.id) === Number(startButton.dataset.id)
            );

            if (!session) return;

            if (timerRunning || activeSessionId !== null) {
                showMessage("focusMessage", "Finish or reset your current session first.", false);
                return;
            }

            const start = String(session.start_time).slice(0,5).split(":");
            const end = String(session.end_time).slice(0,5).split(":");

            const duration =
                (Number(end[0]) * 60 + Number(end[1])) -
                (Number(start[0]) * 60 + Number(start[1]));

            if (duration <= 0) throw new Error("Invalid session duration.");

            currentTimetableSessionId = session.id;
            selectedMinutes = duration;
            remainingSeconds = duration * 60;
            focusMode = "focus";
            timerPaused = false;

            if (focusSubject) focusSubject.value = session.subject;

            document.querySelectorAll(".focus-mode").forEach(b => {
                b.classList.toggle(
                    "active",
                    b.dataset.mode === "focus"
                );
            });

            updateTimerDisplay();
            openPage("focus");

            showMessage(
                "focusMessage",
                `${session.subject} selected: ${duration} minutes.`
            );
            return;
        }

        if (completeButton) {
            completeButton.disabled = true;

            await timetableRequest(
                `/complete/${Number(completeButton.dataset.id)}`,
                {method: "PUT"}
            );

            await loadTimetable();
            await loadTimetableProgress();
            await loadNextTimetableSession();
            return;
        }

        if (deleteButton) {
            if (!confirm("Delete this study session?")) return;

            deleteButton.disabled = true;

            await timetableRequest(
                `/generated/${Number(deleteButton.dataset.id)}`,
                {method: "DELETE"}
            );

            await loadTimetable();
            await loadNextTimetableSession();
            await loadTimetableProgress();
        }

    } catch (error) {
        alert(error.message);
    }
});

// ==================================================
// DASHBOARD NEXT SESSION
// ==================================================

async function loadNextTimetableSession() {
    const button = getElement("startScheduledStudy");

    try {
        const response = await timetableRequest("/generated");

        const sessions = getArrayResponse(response, "sessions");
        const today = formatDate(new Date());

        const pending = sessions
            .filter(s => !s.completed && s.study_date >= today)
            .sort((a,b) =>
                `${a.study_date} ${a.start_time}`.localeCompare(
                    `${b.study_date} ${b.start_time}`
                )
            );

        nextDashboardSession = pending[0] || null;

        if (!nextDashboardSession) {
            setText("nextStudySession", "No upcoming study session");
            if (button) button.disabled = true;
            return;
        }

        const s = nextDashboardSession;

        setText(
            "nextStudySession",
            `${s.subject} - ${s.study_date} ${String(s.start_time).slice(0,5)}`
        );

        if (button) {
            button.disabled = false;
            button.textContent = "Start Scheduled Study";
        }

    } catch (error) {
        console.error(error);
    }
}

getElement("startScheduledStudy")?.addEventListener("click", () => {
    if (!nextDashboardSession) return;

    const id = Number(nextDashboardSession.id);

    const button = document.querySelector(
        `.start-timetable-session[data-id="${id}"]`
    );

    if (button) {
        button.click();
    } else {
        openPage("timetable");
        loadTimetable();
        alert("Open the timetable and start your scheduled session.");
    }
});

// ==================================================
// DELETE ACTIVE STUDY PLAN - ONE LISTENER ONLY
// ==================================================

getElement("deleteAllTimetable")?.addEventListener("click", async event => {
    event.preventDefault();

    if (!confirm("Delete the active study plan?")) return;

    const button = event.currentTarget;
    button.disabled = true;

    try {
        await timetableRequest("/generated", {
            method: "DELETE"
        });

        generatedTimetable = [];
        nextDashboardSession = null;
        currentTimetableSessionId = null;

        await loadTimetable();
        await loadNextTimetableSession();
        await loadTimetableProgress();

        showMessage("generateMessage", "Study plan deleted successfully!");

    } catch (error) {
        showMessage("generateMessage", error.message, false);
    } finally {
        button.disabled = false;
    }
});

// ==================================================
// FORM EVENTS - REGISTER ONCE
// ==================================================

getElement("generateSubjectForms")?.addEventListener(
    "click", createSubjectForms
);

getElement("saveSubjects")?.addEventListener(
    "click", saveTimetableSubjects
);

getElement("generateTimetable")?.addEventListener(
    "click", generateTimetable
);

getElement("subjectCount")?.addEventListener("change", () => {
    getElement("subjectForms").innerHTML = "";
});

// ==================================================
// HIDE / RESTORE TIMETABLE - FIXED
// ==================================================

function setupStudyPlanVisibility() {
    const section = getElement("timetableSection");
    const hideButton = getElement("removeStudyPlanSection");
    const restoreButton = getElement("restoreStudyPlanSection");

    if (!section || !hideButton || !restoreButton) return;

    const storageKey = "focusflowStudyPlanSectionHidden";

    function updateVisibility(hidden) {
        section.classList.toggle("hidden", hidden);
        hideButton.classList.toggle("hidden", hidden);
        restoreButton.classList.toggle("hidden", !hidden);

        localStorage.setItem(storageKey, String(hidden));
    }

    const initiallyHidden = localStorage.getItem(storageKey) === "true";

    updateVisibility(initiallyHidden);

    hideButton.onclick = () => updateVisibility(true);
    restoreButton.onclick = () => updateVisibility(false);
}

setupStudyPlanVisibility();

// ==================================================
// STUDY PROGRESS
// ==================================================

async function loadTimetableProgress() {
    const message = getElement("progressMessage");
    const container = getElement("subjectProgressList");

    if (message) message.textContent = "Loading progress...";

    try {
        const [progress, subjects, focus] = await Promise.all([
            apiRequest("/timetable/progress"),
            apiRequest("/timetable/subject-progress"),
            apiRequest("/focus/statistics")
        ]);

        const todayTotal = Number(progress?.today?.total_sessions || 0);
        const todayDone = Number(progress?.today?.completed_sessions || 0);

        setText("todaySessions", `${todayDone} / ${todayTotal}`);

        const total = Number(progress?.this_week?.total_sessions || 0);
        const done = Number(progress?.this_week?.completed_sessions || 0);
        const percentage = Math.min(100, Math.max(
            0, Number(progress?.weekly_completion_percentage || 0)
        ));

        setText("weeklySessions", `${done} / ${total}`);
        setText("weeklyPercentage", `${percentage.toFixed(1)}%`);
        setText("weeklyProgressLabel", `${percentage.toFixed(1)}%`);

        const bar = getElement("weeklyProgressBar");
        if (bar) bar.style.width = `${percentage}%`;

        const minutes = Number(focus?.total_study_minutes || 0);
        setText(
            "totalFocusTime",
            `${Math.floor(minutes / 60)}h ${minutes % 60}m`
        );

        const data = subjects?.subject_progress || {};
        const names = Object.keys(data);

        if (container) {
            container.innerHTML = names.length
                ? names.map(name => {
                    const item = data[name];
                    const total = Number(item.total_sessions || 0);
                    const completed = Number(item.completed_sessions || 0);
                    const pending = Number(item.pending_sessions || 0);
                    const percent = total
                        ? (completed / total) * 100 : 0;

                    return `
                        <div class="subject-progress-item">
                            <h4>${escapeHTML(name)} - ${percent.toFixed(1)}%</h4>
                            <div class="progress-track">
                                <div class="progress-fill"
                                    style="width:${percent}%"></div>
                            </div>
                            <p>Completed: ${completed} |
                               Pending: ${pending} |
                               Total: ${total}</p>
                        </div>
                    `;
                }).join("")
                : "<p>No subject progress yet.</p>";
        }

        if (message) message.textContent = "Progress updated.";

    } catch (error) {
        console.error(error);
        if (message) message.textContent = error.message;
    }
}

getElement("refreshProgress")?.addEventListener(
    "click", loadTimetableProgress
);

// ==================================================
// STARTUP
// ==================================================

async function checkLogin() {
    if (localStorage.getItem("access_token")) {
        await loadDashboard();
    } else {
        showLogin();
    }
}

checkLogin();
