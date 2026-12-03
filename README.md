# FocusFlow – Student Productivity & Study Management System

FocusFlow is a student productivity web application designed to help students organize their study schedules, manage tasks, track progress, and improve focus through structured study sessions.

## Features

- **Student Authentication:** Secure student registration and login using JWT authentication.
- **Dashboard:** Centralized overview of study activities and productivity.
- **Focus Timer:** Dedicated study timer with focus sessions, short breaks, and long breaks.
- **Task Manager:** Create, manage, and track assignments and study tasks.
- **Study Timetable:** Generate personalized weekly study schedules based on availability, subject priorities, exam dates, and session durations.
- **Study Progress:** Monitor completed sessions and daily, weekly, and subject-wise progress.
- **Automatic Scheduling:** Organize study sessions while avoiding time conflicts and preserving completed sessions.
- **Session Management:** Complete, delete, and manually reschedule study sessions.

## Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript

### Backend
- Python
- FastAPI
- SQLAlchemy
- Pydantic
- SQLite
- JWT Authentication

## Project Structure

```text
FocusFlow/
├── backend/
│   ├── main.py
│   ├── auth.py
│   ├── database.py
│   ├── models.py
│   ├── schemas.py
│   └── routers/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── requirements.txt
└── README.md
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd FocusFlow
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables

Create a `.env` file in the backend directory and configure:

```env
JWT_SECRET_KEY=your_secure_random_secret_key
```

Never upload your real secret key or `.env` file to GitHub.

### 4. Start the backend

```bash
cd backend
uvicorn main:app --reload
```

Backend API:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Start the frontend

Open `frontend/index.html` using VS Code Live Server.

## API

The backend provides API routes for:

- Student registration and authentication
- Focus timer and study sessions
- Task management
- Study timetable generation
- Availability management
- Study progress tracking
- Session completion and rescheduling

## Security

- JWT-based authentication.
- Password hashing.
- Environment-based secret key configuration.
- Student-specific data access.

## Future Improvements

- Cloud database integration.
- Deployment with a custom domain.
- Improved analytics and productivity reports.
- Additional study planning features.

## KHADIJA_ANSARI

Developed as a Python and web development project.

**Project:** FocusFlow  
**Purpose:** Helping students plan smarter, stay focused, and track their academic productivity.