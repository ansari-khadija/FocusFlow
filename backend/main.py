
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy import inspect, text

from database import engine, Base
import models

from routers import focus, tasks, students, timetable


app = FastAPI(
    title="FocusFlow API",
    description="Student Productivity and Time Management API",
    version="1.0.0"
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5500",
        "http://127.0.0.1:5500"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

@app.on_event("startup")
def create_tables():

    # Create missing tables without deleting existing data
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        columns = [
            row[1] for row in connection.exec_driver_sql(
                "PRAGMA table_info(subject_priorities)"
            )
        ]

        if "study_days" not in columns:
            connection.exec_driver_sql(
                "ALTER TABLE subject_priorities "
                "ADD COLUMN study_days VARCHAR DEFAULT '' NOT NULL"
            )

    inspector = inspect(engine)

    # --------------------------------------
    # STUDY SESSION MIGRATIONS
    # --------------------------------------

    if inspector.has_table("study_sessions"):

        study_session_columns = {
            column["name"]
            for column in inspector.get_columns("study_sessions")
        }

        study_session_migrations = {
            "paused_at": "DATETIME",
            "paused_seconds": "INTEGER NOT NULL DEFAULT 0",
            "planned_duration_seconds": "INTEGER"
        }

        with engine.begin() as connection:

            for column_name, column_type in study_session_migrations.items():

                if column_name not in study_session_columns:

                    connection.execute(
                        text(
                            f"ALTER TABLE study_sessions "
                            f"ADD COLUMN {column_name} {column_type}"
                        )
                    )

    # --------------------------------------
    # SUBJECT PRIORITY MIGRATIONS
    # --------------------------------------

    inspector = inspect(engine)

    if inspector.has_table("subject_priorities"):

        subject_columns = {
            column["name"]
            for column in inspector.get_columns("subject_priorities")
        }

        subject_migrations = {
            "duration_minutes_per_week":
                "INTEGER NOT NULL DEFAULT 180",

            "duration_minutes_per_session":
                "INTEGER NOT NULL DEFAULT 45"
        }

        with engine.begin() as connection:

            for column_name, column_type in subject_migrations.items():

                if column_name not in subject_columns:

                    connection.execute(
                        text(
                            f"ALTER TABLE subject_priorities "
                            f"ADD COLUMN {column_name} {column_type}"
                        )
                    )


# ==========================================
# API ROUTERS
# ==========================================

app.include_router(students.router)
app.include_router(focus.router)
app.include_router(tasks.router)
app.include_router(timetable.router)


# ==========================================
# HOME ROUTE
# ==========================================

@app.get("/")
def home():

    return {
        "message": "Welcome to FocusFlow API",
        "status": "Running successfully"
    }


# ==========================================
# ABOUT ROUTE
# ==========================================

@app.get("/about")
def about():

    return {
        "project": "FocusFlow",
        "purpose": "Help students manage their time and improve focus"
    }
