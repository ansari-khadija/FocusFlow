
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, date, time

from sqlalchemy import func

from database import get_db
from models import StudySession, Student
from auth import get_current_student


router = APIRouter(
    prefix="/focus",
    tags=["Focus Tracker"]
)


# Helper: Find a student's active session
def get_active_session(db: Session, student_id: int):
    return db.query(StudySession).filter(
        StudySession.student_id == student_id,
        StudySession.end_time.is_(None)
    ).first()


# Start a study session
@router.post("/start")
def start_session(
    subject: str,
    duration_seconds: int = None,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    if not subject.strip():
        raise HTTPException(
            status_code=400,
            detail="Subject cannot be empty"
        )

    active_session = get_active_session(db, current_student.id)

    if active_session:
        raise HTTPException(
            status_code=400,
            detail="You already have an active study session"
        )

    if duration_seconds is not None and duration_seconds <= 0:
        raise HTTPException(
            status_code=400,
            detail="Duration must be greater than zero"
        )

    new_session = StudySession(
        student_id=current_student.id,
        subject=subject.strip(),
        start_time=datetime.now(),
        paused_seconds=0,
        planned_duration_seconds=duration_seconds
    )

    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    return {
        "message": "Study session started successfully!",
        "session_id": new_session.id,
        "subject": new_session.subject,
        "start_time": new_session.start_time,
        "paused": False,
        "planned_duration_seconds": new_session.planned_duration_seconds
    }


# Pause a study session
@router.post("/pause/{session_id}")
def pause_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    session = db.query(StudySession).filter(
        StudySession.id == session_id,
        StudySession.student_id == current_student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Study session not found"
        )

    if session.end_time is not None:
        raise HTTPException(
            status_code=400,
            detail="Study session is already stopped"
        )

    if session.paused_at is not None:
        raise HTTPException(
            status_code=400,
            detail="Study session is already paused"
        )

    session.paused_at = datetime.now()

    db.commit()
    db.refresh(session)

    return {
        "message": "Study session paused successfully!",
        "session_id": session.id,
        "paused_at": session.paused_at,
        "paused": True
    }


# Resume a study session
@router.post("/resume/{session_id}")
def resume_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    session = db.query(StudySession).filter(
        StudySession.id == session_id,
        StudySession.student_id == current_student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Study session not found"
        )

    if session.end_time is not None:
        raise HTTPException(
            status_code=400,
            detail="Study session is already stopped"
        )

    if session.paused_at is None:
        raise HTTPException(
            status_code=400,
            detail="Study session is not paused"
        )

    pause_duration = (
        datetime.now() - session.paused_at
    ).total_seconds()

    session.paused_seconds = (
        (session.paused_seconds or 0) + int(pause_duration)
    )

    session.paused_at = None

    db.commit()
    db.refresh(session)

    return {
        "message": "Study session resumed successfully!",
        "session_id": session.id,
        "paused_seconds": session.paused_seconds,
        "paused": False
    }


# Get the current active session
@router.get("/active")
def get_active_study_session(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    session = get_active_session(db, current_student.id)

    if not session:
        return {
            "active": False,
            "session": None
        }

    current_pause_seconds = 0

    if session.paused_at is not None:
        current_pause_seconds = int(
            (datetime.now() - session.paused_at).total_seconds()
        )

    elapsed_seconds = int(
        (datetime.now() - session.start_time).total_seconds()
    )

    elapsed_seconds -= (
        (session.paused_seconds or 0) + current_pause_seconds
    )

    return {
        "active": True,
        "session": {
            "session_id": session.id,
            "subject": session.subject,
            "start_time": session.start_time,
            "paused": session.paused_at is not None,
            "paused_at": session.paused_at,
            "paused_seconds": (
                (session.paused_seconds or 0) + current_pause_seconds
            ),
            "planned_duration_seconds": session.planned_duration_seconds,
            "elapsed_seconds": max(0, elapsed_seconds)
        }
    }


# Stop a study session
@router.post("/stop/{session_id}")
def stop_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    session = db.query(StudySession).filter(
        StudySession.id == session_id,
        StudySession.student_id == current_student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Study session not found"
        )

    if session.end_time is not None:
        raise HTTPException(
            status_code=400,
            detail="Study session is already stopped"
        )

    session.end_time = datetime.now()

    # Include any pause that is still active
    current_pause_seconds = 0

    if session.paused_at is not None:
        current_pause_seconds = int(
            (session.end_time - session.paused_at).total_seconds()
        )

    total_paused_seconds = (
        (session.paused_seconds or 0) + current_pause_seconds
    )

    elapsed_seconds = (
        session.end_time - session.start_time
    ).total_seconds()

    active_seconds = max(
        0,
        int(elapsed_seconds) - total_paused_seconds
    )

    session.duration = active_seconds // 60
    session.paused_at = None

    db.commit()
    db.refresh(session)

    return {
        "message": "Study session completed!",
        "subject": session.subject,
        "duration_minutes": session.duration,
        "duration_seconds": active_seconds
    }


# Get Student Study Session History
@router.get("/history")
def get_study_history(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    sessions = db.query(StudySession).filter(
        StudySession.student_id == current_student.id
    ).order_by(
        StudySession.start_time.desc()
    ).all()

    total_minutes = sum(
        session.duration or 0 for session in sessions
    )

    return {
        "total_sessions": len(sessions),
        "total_study_minutes": total_minutes,
        "total_study_hours": round(total_minutes / 60, 2),
        "sessions": [
            {
                "session_id": session.id,
                "subject": session.subject,
                "start_time": session.start_time,
                "end_time": session.end_time,
                "duration_minutes": session.duration
            }
            for session in sessions
        ]
    }


# Get Daily Study Statistics
@router.get("/statistics")
def get_daily_statistics(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    today = date.today()

    start_of_day = datetime.combine(today, time.min)
    end_of_day = datetime.combine(today, time.max)

    sessions = db.query(StudySession).filter(
        StudySession.student_id == current_student.id,
        StudySession.start_time >= start_of_day,
        StudySession.start_time <= end_of_day,
        StudySession.end_time.isnot(None)
    ).all()

    total_minutes = sum(
        session.duration or 0 for session in sessions
    )

    subject_statistics = {}

    for session in sessions:
        subject = session.subject

        subject_statistics[subject] = (
            subject_statistics.get(subject, 0)
            + (session.duration or 0)
        )

    return {
        "date": today,
        "total_sessions": len(sessions),
        "total_study_minutes": total_minutes,
        "total_study_hours": round(total_minutes / 60, 2),
        "subject_statistics": subject_statistics
    }
# DELETE A STUDY HISTORY RECORD
@router.delete("/history/{session_id}")
def delete_study_history(
    session_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    session = db.query(StudySession).filter(
        StudySession.id == session_id,
        StudySession.student_id == current_student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Study history not found"
        )

    # Do not delete a currently active session
    if session.end_time is None:
        raise HTTPException(
            status_code=400,
            detail="Stop the active study session before deleting it."
        )

    db.delete(session)
    db.commit()

    return {
        "message": "Study history deleted successfully!",
        "session_id": session_id
    }
