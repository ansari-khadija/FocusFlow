# FocusFlow

**A Student Productivity and Study Management Platform**

FocusFlow is a web-based productivity application designed to help students organize their studies, manage academic tasks, plan study sessions, and track their progress.

The goal is to make studying more structured, manageable, and consistent through one simple dashboard.

## Features

### 1. Student Authentication
- Student registration and login.
- Password hashing.
- JWT-based authentication.
- Protected API endpoints.

### 2. Dashboard
- Centralized student dashboard.
- Overview of study activities.
- Quick access to productivity tools.
- Display of upcoming study sessions.

### 3. Focus Timer
- Start, pause, resume, and stop study sessions.
- Select the subject being studied.
- Record study session duration.
- Track focus history and statistics.

### 4. Task Manager
- Create and manage academic tasks.
- Add task descriptions and deadlines.
- Mark tasks as completed.
- Track assignment and project progress.

### 5. Study Timetable
- Manage study subjects.
- Set subject priorities.
- Configure weekly study availability.
- Set exam dates and study durations.
- Generate a personalized weekly study timetable.
- Track scheduled and completed study sessions.

### 6. Study Progress
- Monitor completed study sessions.
- Track focus time.
- View weekly study progress.
- Monitor subject-level progress.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python, FastAPI |
| Database | SQLite (current development setup) |
| ORM | SQLAlchemy |
| Data Validation | Pydantic |
| Authentication | JWT |
| Password Security | Passlib and bcrypt |
| API Server | Uvicorn |
| Version Control | Git and GitHub |

## Project Structure

```text
FocusFlow/
│
├── backend/
│   ├── routers/
│   │   ├── focus.py
│   │   ├── students.py
│   │   ├── tasks.py
│   │   └── timetable.py
│   │
│   ├── auth.py
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   └── schemas.py
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── venv/
├── .gitignore
├── requirements.txt
└── README.md
```

The virtual environment is local and is not included in the Git repository.

## Installation and Setup

### Prerequisites

- Python 3.10 or later
- Git
- Visual Studio Code (recommended)
- Live Server extension for VS Code

### 1. Clone the Repository

```bash
git clone https://github.com/ansari-khadija/FocusFlow.git
```

Navigate into the project:

```bash
cd FocusFlow
```

### 2. Create a Virtual Environment

```bash
python -m venv venv
```

Activate it on Windows PowerShell:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

### 3. Install Dependencies

```bash
python -m pip install -r requirements.txt
```

### 4. Configure Environment Variables

Set a JWT secret key in PowerShell:

```powershell
$env:JWT_SECRET_KEY = "replace-with-a-secure-secret"
```

For local development, use a secure randomly generated secret. Never commit secrets to GitHub.

### 5. Start the Backend

Navigate into the backend directory:

```bash
cd backend
```

Start FastAPI:

```bash
uvicorn main:app --reload
```

Backend address:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 6. Start the Frontend

Open another terminal from the project root.

Open the `frontend` folder in VS Code and launch `index.html` using Live Server.

Frontend address:

```text
http://127.0.0.1:5500
```

Keep both the frontend and backend running while using the application.

## API Modules

| Module | Responsibility |
|---|---|
| Students | Registration, login and authentication |
| Focus | Study sessions and focus statistics |
| Tasks | Academic task management |
| Timetable | Availability, subjects and timetable generation |

## Database

FocusFlow currently uses SQLite with SQLAlchemy.

The database tables include:

- students
- study_sessions
- tasks
- student_availability
- subject_priorities
- timetables

The application creates missing tables during startup and includes database schema migration logic.

PostgreSQL migration is planned for production deployment.

## Security

- JWT-based authentication.
- Password hashing.
- Protected student-specific API operations.
- Environment-based secret configuration.
- Git-ignored local database and secret files.

## Deployment

Production deployment is planned using:

- Cloudflare Pages for the frontend.
- Render for the FastAPI backend.
- Neon PostgreSQL for persistent production database storage.
- A custom domain for public access.

**Deployment is not yet configured.** The current repository is prepared for future deployment, but the production website is not live.

## Future Improvements

- Production PostgreSQL integration.
- Public website deployment.
- Custom domain configuration.
- Progressive Web App (PWA) support.
- Enhanced study analytics.
- Additional productivity features.

## Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test your changes.
5. Submit a pull request.

## License

This project is currently available for viewing and development through GitHub. A formal open-source license has not yet been selected.

---
**MADE BY__Khadija Ansari**
**FocusFlow — Plan Better. Focus Deeper. Study Smarter.**