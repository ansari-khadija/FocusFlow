from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    Date,
    Time,
    UniqueConstraint
)
from sqlalchemy.sql import func

from database import Base


# ==========================================
# STUDENT TABLE
# ==========================================

class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)


# ==========================================
# STUDY SESSION TABLE
# ==========================================

class StudySession(Base):
    __tablename__ = "study_sessions"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    subject = Column(String, nullable=False)

    duration = Column(Integer, default=0)

    start_time = Column(
        DateTime,
        server_default=func.now()
    )

    end_time = Column(DateTime, nullable=True)

    paused_at = Column(DateTime, nullable=True)

    paused_seconds = Column(
        Integer,
        default=0,
        nullable=False
    )

    planned_duration_seconds = Column(
        Integer,
        nullable=True
    )


# ==========================================
# TASK TABLE
# ==========================================

class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    title = Column(String, nullable=False)

    description = Column(String, nullable=True)

    completed = Column(
        Boolean,
        default=False,
        nullable=False
    )

    deadline = Column(Date, nullable=True)

    created_at = Column(
        DateTime,
        server_default=func.now()
    )


# ==========================================
# STUDENT AVAILABILITY TABLE
# ==========================================

class StudentAvailability(Base):
    __tablename__ = "student_availability"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    day_of_week = Column(String, nullable=False)

    start_time = Column(Time, nullable=False)

    end_time = Column(Time, nullable=False)


# ==========================================
# SUBJECT PRIORITY TABLE
# ==========================================

class SubjectPriority(Base):
    __tablename__ = "subject_priorities"

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "subject",
            name="unique_student_subject"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False,
        index=True
    )

    subject = Column(
        String(100),
        nullable=False
    )

    # Weekly study duration in minutes
    duration_minutes_per_week = Column(
        Integer,
        default=180,
        nullable=False
    )

    # Desired duration for one study session
    duration_minutes_per_session = Column(
        Integer,
        default=45,
        nullable=False
    )

    # Priority from 1 to 5
    priority = Column(
        Integer,
        default=1,
        nullable=False
    )

    # Optional examination date
    exam_date = Column(
        Date,
        nullable=True
    )
    study_days = Column(String, default="", nullable=False)

# ==========================================
# TIMETABLE TABLE
# ==========================================

class Timetable(Base):
    __tablename__ = "timetables"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    subject = Column(
        String(100),
        nullable=False
    )

    study_date = Column(
        Date,
        nullable=False
    )

    start_time = Column(
        Time,
        nullable=False
    )

    end_time = Column(
        Time,
        nullable=False
    )

    completed = Column(
        Boolean,
        default=False,
        nullable=False
    )