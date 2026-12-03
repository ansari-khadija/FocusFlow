# FocusFlow – Student Productivity Platform

**Plan Better. Focus Deeper. Achieve More.**

FocusFlow is a student productivity and study management platform designed to help students organize their academic schedules, manage tasks, track study sessions, and monitor their progress.

## Features

- **Dashboard:** Overview of tasks, study activities, and progress.
- **Focus Timer:** Dedicated study timer with focus and break modes.
- **Task Manager:** Create, manage, and complete academic tasks.
- **Study Timetable:** Generate personalized weekly study schedules.
- **Subject Prioritization:** Organize subjects based on priority and examination dates.
- **Study Progress:** Track completed sessions and study performance.
- **Automatic Scheduling:** Generate and reschedule study sessions based on availability.

## Technology Stack

**Frontend**
- HTML5
- CSS3
- JavaScript

**Backend**
- Python
- FastAPI
- SQLAlchemy
- Pydantic

**Database**
- SQLite (development)

## Project Structure

```text
FocusFlow/
│
├── backend/
│   ├── auth.py
│   ├── main.py
│   ├── database.py
│   ├── models.py
│   ├── schemas.py
│   └── routers/
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── requirements.txt
├── README.md
└── .gitignore
```

## Local Installation

1. Clone the repository:

```bash
git clone https://github.com/ansari-khadija/FocusFlow.git
cd FocusFlow
```

2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Start the FastAPI backend:

```bash
cd backend
uvicorn main:app --reload
```

4. Open the frontend using VS Code Live Server.

## Project Goal

FocusFlow aims to make study planning more organized and effective by connecting scheduling, task management, focus sessions, and progress tracking in one platform.

---

**Developed as a student productivity project.**

made by
KHADIJA_ANSARI  