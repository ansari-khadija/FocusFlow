from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel

from datetime import time, date, datetime, timedelta

from database import get_db
from models import StudentAvailability, SubjectPriority, Timetable
from schemas import SubjectCreate, SubjectUpdate
from auth import get_current_student




router = APIRouter(
    prefix="/timetable",
    tags=["Timetable Generator"]
)


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

class AvailabilityCreate(BaseModel):
    day_of_week: str
    start_time: time
    end_time: time


class ManualReschedule(BaseModel):
    session_id: int
    new_date: date
    new_start_time: time
    new_end_time: time


# ==========================================
# CONSTANTS
# ==========================================

DAYS = [
    "Monday", "Tuesday", "Wednesday",
    "Thursday", "Friday", "Saturday", "Sunday"
]

DEFAULT_SESSION_DURATION = 45
MIN_SESSION_DURATION = 15
MAX_SESSION_DURATION = 480


# ==========================================
# HELPER FUNCTIONS
# ==========================================

def check_overlap(start1, end1, start2, end2):
    return start1 < end2 and end1 > start2


def get_student_session(
    db,
    student_id,
    study_date,
    start_time,
    end_time,
    exclude_id=None
):
    query = db.query(Timetable).filter(
        Timetable.student_id == student_id,
        Timetable.study_date == study_date
    )

    if exclude_id is not None:
        query = query.filter(Timetable.id != exclude_id)

    for session in query.all():
        if check_overlap(
            start_time,
            end_time,
            session.start_time,
            session.end_time
        ):
            return session

    return None


def round_up_to_15_minutes(value):
    minute = value.minute
    remainder = minute % 15

    if remainder:
        value += timedelta(minutes=15 - remainder)

    return value.replace(second=0, microsecond=0)


def get_available_slots(db, student_id, start_date, days=7):

    slots = []

    availability = db.query(StudentAvailability).filter(
        StudentAvailability.student_id == student_id
    ).all()

    now = datetime.now()

    for day_offset in range(days):

        current_date = start_date + timedelta(days=day_offset)
        day_name = current_date.strftime("%A")

        for available in availability:

            if available.day_of_week.lower() != day_name.lower():
                continue

            start_dt = datetime.combine(
                current_date,
                available.start_time
            )

            end_dt = datetime.combine(
                current_date,
                available.end_time
            )

            if current_date == now.date() and start_dt < now:
                start_dt = round_up_to_15_minutes(now)

            while start_dt < end_dt:

                slots.append({
                    "study_date": current_date,
                    "start_time": start_dt.time(),
                    "availability_end": end_dt.time()
                })

                start_dt += timedelta(minutes=15)

    slots.sort(
        key=lambda slot: (
            slot["study_date"],
            slot["start_time"]
        )
    )

    return slots


def get_session_duration(session):
    start = datetime.combine(
        session.study_date,
        session.start_time
    )

    end = datetime.combine(
        session.study_date,
        session.end_time
    )

    duration = int((end - start).total_seconds() / 60)

    return max(0, duration)


def find_free_slot(
    db,
    student_id,
    slots,
    duration_minutes,
    exclude_id=None
):
    for slot in slots:

        start_dt = datetime.combine(
            slot["study_date"],
            slot["start_time"]
        )

        end_dt = start_dt + timedelta(
            minutes=duration_minutes
        )

        availability_end = datetime.combine(
            slot["study_date"],
            slot["availability_end"]
        )

        if end_dt > availability_end:
            continue

        if slot["study_date"] == date.today():
            if start_dt < datetime.now():
                continue

        conflict = get_student_session(
            db,
            student_id,
            slot["study_date"],
            start_dt.time(),
            end_dt.time(),
            exclude_id
        )

        if not conflict:
            return {
                "study_date": slot["study_date"],
                "start_time": start_dt.time(),
                "end_time": end_dt.time()
            }

    return None


# ==========================================
# AVAILABILITY ROUTES
# ==========================================

@router.post("/availability")
def add_availability(
    data: AvailabilityCreate,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    day = data.day_of_week.strip().capitalize()

    if day not in DAYS:
        raise HTTPException(
            status_code=400,
            detail="Invalid day of the week"
        )

    if data.end_time <= data.start_time:
        raise HTTPException(
            status_code=400,
            detail="End time must be after start time"
        )

    existing = db.query(StudentAvailability).filter(
        StudentAvailability.student_id == student.id,
        func.lower(StudentAvailability.day_of_week) == day.lower()
    ).first()

    if existing:
        existing.start_time = data.start_time
        existing.end_time = data.end_time
    else:
        existing = StudentAvailability(
            student_id=student.id,
            day_of_week=day,
            start_time=data.start_time,
            end_time=data.end_time
        )

        db.add(existing)

    db.commit()
    db.refresh(existing)

    return {
        "message": "Availability saved successfully",
        "availability": existing.id
    }


@router.get("/availability")
def get_availability(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    return db.query(StudentAvailability).filter(
        StudentAvailability.student_id == student.id
    ).order_by(
        StudentAvailability.id
    ).all()


@router.delete("/availability/{availability_id}")
def delete_availability(
    availability_id: int,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    availability = db.query(StudentAvailability).filter(
        StudentAvailability.id == availability_id,
        StudentAvailability.student_id == student.id
    ).first()

    if not availability:
        raise HTTPException(
            status_code=404,
            detail="Availability not found"
        )

    db.delete(availability)
    db.commit()

    return {
        "message": "Availability deleted successfully"
    }


# ==========================================
# SUBJECT ROUTES
# ==========================================

@router.post("/subjects")
def add_subject(
    data: SubjectCreate,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    subject_name = data.subject.strip()

    if not subject_name:
        raise HTTPException(
            status_code=400,
            detail="Subject name cannot be empty"
        )

    if data.exam_date and data.exam_date < date.today():
        raise HTTPException(
            status_code=400,
            detail="Exam date cannot be in the past"
        )

    existing = db.query(SubjectPriority).filter(
        SubjectPriority.student_id == student.id,
        func.lower(func.trim(SubjectPriority.subject))
        == subject_name.lower()
    ).first()

    if existing:

        existing.subject = subject_name

        existing.duration_minutes_per_week = (
            data.duration_minutes_per_week
        )

        existing.duration_minutes_per_session = (
            getattr(
                data,
                "duration_minutes_per_session",
                DEFAULT_SESSION_DURATION
            )
        )

        existing.priority = data.priority
        existing.exam_date = data.exam_date
        existing.study_days = ",".join(data.study_days)

    else:

        existing = SubjectPriority(
            student_id=student.id,
            subject=subject_name,
            study_days=",".join(data.study_days),
            duration_minutes_per_week=(
                data.duration_minutes_per_week
            ),
            duration_minutes_per_session=(
                getattr(
                    data,
                    "duration_minutes_per_session",
                    DEFAULT_SESSION_DURATION
                )
            ),
            priority=data.priority,
            exam_date=data.exam_date
        )

        db.add(existing)

    db.commit()
    db.refresh(existing)

    return {
        "message": "Subject saved successfully",
        "subject_id": existing.id,
        "subject": existing.subject,
        "duration_minutes_per_week": (
            existing.duration_minutes_per_week
        ),
        "duration_minutes_per_session": (
            existing.duration_minutes_per_session
        ),
        "priority": existing.priority,
        "exam_date": existing.exam_date,
        "study_days": (existing.study_days or "").split(","),
    }


@router.get("/subjects")
def get_subjects(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):
    return db.query(SubjectPriority).filter(
        SubjectPriority.student_id == student.id
    ).all()


@router.put("/subjects/{subject_id}")
def update_subject(
    subject_id: int,
    data: SubjectUpdate,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    subject = db.query(SubjectPriority).filter(
        SubjectPriority.id == subject_id,
        SubjectPriority.student_id == student.id
    ).first()

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found"
        )

    subject_name = data.subject.strip()

    if not subject_name:
        raise HTTPException(
            status_code=400,
            detail="Subject name cannot be empty"
        )

    if data.exam_date and data.exam_date < date.today():
        raise HTTPException(
            status_code=400,
            detail="Exam date cannot be in the past"
        )

    duplicate = db.query(SubjectPriority).filter(
        SubjectPriority.student_id == student.id,
        SubjectPriority.id != subject_id,
        func.lower(func.trim(SubjectPriority.subject))
        == subject_name.lower()
    ).first()

    if duplicate:
        raise HTTPException(
            status_code=400,
            detail="This subject already exists"
        )

    subject.subject = subject_name

    subject.duration_minutes_per_week = (
        data.duration_minutes_per_week
    )

    subject.duration_minutes_per_session = (
        getattr(
            data,
            "duration_minutes_per_session",
            DEFAULT_SESSION_DURATION
        )
    )

    subject.priority = data.priority
    subject.exam_date = data.exam_date
    subject.study_days = ",".join(data.study_days)

    db.commit()
    db.refresh(subject)

    return {
        "message": "Subject updated successfully",
        "subject_id": subject.id,
        "study_days": (subject.study_days or "").split(","),
    }


@router.delete("/subjects/{subject_id}")
def delete_subject(
    subject_id: int,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    subject = db.query(SubjectPriority).filter(
        SubjectPriority.id == subject_id,
        SubjectPriority.student_id == student.id
    ).first()

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found"
        )

    db.delete(subject)
    db.commit()

    return {
        "message": "Subject deleted successfully"
    }


# ==========================================
# GENERATE TIMETABLE
# ==========================================


@router.post("/generate")
def generate_timetable(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):
    subjects = db.query(SubjectPriority).filter(
        SubjectPriority.student_id == student.id
    ).all()

    if not subjects:
        raise HTTPException(
            status_code=400,
            detail="Please add subjects first"
        )

    availability = db.query(StudentAvailability).filter(
        StudentAvailability.student_id == student.id
    ).all()

    if not availability:
        raise HTTPException(
            status_code=400,
            detail="Please add your available study hours first"
        )

    today = date.today()
    last_day = today + timedelta(days=6)

    slots = get_available_slots(
        db, student.id, today, 7
    )

    if not slots:
        raise HTTPException(
            status_code=400,
            detail="No available study time was found"
        )

    try:
        # Delete pending sessions; preserve completed sessions
        db.query(Timetable).filter(
            Timetable.student_id == student.id,
            Timetable.study_date >= today,
            Timetable.study_date <= last_day,
            Timetable.completed == False
        ).delete(synchronize_session=False)

        db.flush()

        # Get completed sessions
        completed_sessions = db.query(Timetable).filter(
            Timetable.student_id == student.id,
            Timetable.study_date >= today,
            Timetable.study_date <= last_day,
            Timetable.completed == True
        ).all()

        completed_minutes = {}
        scheduled_dates = {}

        for session in completed_sessions:
            key = session.subject.strip().lower()

            completed_minutes[key] = (
                completed_minutes.get(key, 0)
                + get_session_duration(session)
            )

            scheduled_dates.setdefault(key, set()).add(
                session.study_date
            )

        # Sort by priority and exam date
        subjects.sort(
            key=lambda subject: (
                -subject.priority,
                subject.exam_date or date.max
            )
        )

        remaining_subjects = []

        for subject in subjects:
            key = subject.subject.strip().lower()

            required_minutes = int(
                subject.duration_minutes_per_week or 0
            )

            remaining = max(
                0,
                required_minutes - completed_minutes.get(key, 0)
            )

            if remaining <= 0:
                continue

            session_duration = int(
                getattr(
                    subject,
                    "duration_minutes_per_session",
                    DEFAULT_SESSION_DURATION
                ) or DEFAULT_SESSION_DURATION
            )

            session_duration = max(
                MIN_SESSION_DURATION,
                min(session_duration, MAX_SESSION_DURATION)
            )

            remaining_subjects.append({
                "subject": subject.subject,
                "remaining": remaining,
                "session_duration": session_duration,
                "study_days": [
                    day.strip()
                    for day in (subject.study_days or "").split(",")
                    if day.strip()
                ]
            })

       
        generated_count = 0
        unscheduled_subjects = []

        scheduled_dates = {}

        for session in completed_sessions:
            key = session.subject.strip().lower()
            scheduled_dates.setdefault(key, set()).add(session.study_date)

        # Schedule all eligible subjects across the 7-day period
        for day_offset in range(7):

            current_date = today + timedelta(days=day_offset)
            day_name = current_date.strftime("%A").lower()

            for subject in remaining_subjects:

                if subject["remaining"] <= 0:
                    continue

                subject_key = subject["subject"].strip().lower()

                allowed_days = {
                    day.strip().lower()
                    for day in subject["study_days"]
                }

                if allowed_days and day_name not in allowed_days:
                    continue

                if current_date in scheduled_dates.get(subject_key, set()):
                    continue

                duration = min(
                    subject["session_duration"],
                    subject["remaining"]
                )

                daily_slots = [
                    slot for slot in slots
                    if slot["study_date"] == current_date
                ]

                free_slot = find_free_slot(
                    db,
                    student.id,
                    daily_slots,
                    duration
                )

                if not free_slot:
                    continue

                new_session = Timetable(
                    student_id=student.id,
                    subject=subject["subject"],
                    study_date=free_slot["study_date"],
                    start_time=free_slot["start_time"],
                    end_time=free_slot["end_time"],
                    completed=False
                )

                db.add(new_session)
                db.flush()

                subject["remaining"] -= duration
                generated_count += 1

                scheduled_dates.setdefault(
                    subject_key, set()
                ).add(current_date)

        for subject in remaining_subjects:
            if subject["remaining"] > 0:
                unscheduled_subjects.append({
                    "subject": subject["subject"],
                    "remaining_minutes": subject["remaining"]
                })

        db.commit()

        return {
            "message": "Study timetable generated successfully",
            "generated_sessions": generated_count,
            "unscheduled_subjects": unscheduled_subjects
        }

    except Exception:
        db.rollback()
        raise


# ==========================================
# GET GENERATED TIMETABLE
# ==========================================

@router.get("/generated")
def get_generated_timetable(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    return db.query(Timetable).filter(
        Timetable.student_id == student.id
    ).order_by(
        Timetable.study_date,
        Timetable.start_time
    ).all()


# ==========================================
# DELETE GENERATED SESSION
# ==========================================

@router.delete("/generated/{session_id}")
def delete_generated_session(
    session_id: int,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):
    session = db.query(Timetable).filter(
        Timetable.id == session_id,
        Timetable.student_id == student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Study session not found"
        )

    db.delete(session)
    db.commit()

    return {
        "message": "Study session deleted successfully"
    }


# ==========================================
# DELETE ALL PENDING SESSIONS
# ==========================================

@router.delete("/generated")
def delete_all_generated(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    deleted = db.query(Timetable).filter(
        Timetable.student_id == student.id,
        Timetable.completed == False
    ).delete(synchronize_session=False)

    db.commit()

    return {
        "message": "Pending timetable sessions deleted",
        "deleted_sessions": deleted
    }


# ==========================================
# COMPLETE SESSION
# ==========================================

@router.put("/complete/{session_id}")
def complete_session(
    session_id: int,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    session = db.query(Timetable).filter(
        Timetable.id == session_id,
        Timetable.student_id == student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Timetable session not found"
        )

    if session.completed:
        return {
            "message": "Study session is already completed"
        }

    session.completed = True

    db.commit()

    return {
        "message": "Study session completed successfully"
    }


# ==========================================
# MANUAL RESCHEDULE
# ==========================================

@router.post("/manual-reschedule")
def manual_reschedule(
    data: ManualReschedule,
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    session = db.query(Timetable).filter(
        Timetable.id == data.session_id,
        Timetable.student_id == student.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Timetable session not found"
        )

    if session.completed:
        raise HTTPException(
            status_code=400,
            detail="Completed sessions cannot be rescheduled"
        )

    if data.new_date < date.today():
        raise HTTPException(
            status_code=400,
            detail="New date cannot be in the past"
        )

    if data.new_end_time <= data.new_start_time:
        raise HTTPException(
            status_code=400,
            detail="End time must be after start time"
        )

    day_name = data.new_date.strftime("%A")

    availability = db.query(StudentAvailability).filter(
        StudentAvailability.student_id == student.id,
        func.lower(StudentAvailability.day_of_week)
        == day_name.lower()
    ).first()

    if not availability:
        raise HTTPException(
            status_code=400,
            detail="You have not set availability for this day"
        )

    if (
        data.new_start_time < availability.start_time
        or data.new_end_time > availability.end_time
    ):
        raise HTTPException(
            status_code=400,
            detail="New time is outside your available hours"
        )

    conflict = get_student_session(
        db,
        student.id,
        data.new_date,
        data.new_start_time,
        data.new_end_time,
        exclude_id=session.id
    )

    if conflict:
        raise HTTPException(
            status_code=400,
            detail="This time conflicts with another study session"
        )

    if data.new_date == date.today():

        start_dt = datetime.combine(
            data.new_date,
            data.new_start_time
        )

        if start_dt < datetime.now():
            raise HTTPException(
                status_code=400,
                detail="Cannot reschedule into a past time"
            )

    session.study_date = data.new_date
    session.start_time = data.new_start_time
    session.end_time = data.new_end_time

    db.commit()

    return {
        "message": "Session rescheduled successfully"
    }


# ==========================================
# RESCHEDULE MISSED SESSIONS
# ==========================================

@router.post("/reschedule")
def reschedule_missed_sessions(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    today = date.today()

    missed_sessions = db.query(Timetable).filter(
        Timetable.student_id == student.id,
        Timetable.study_date < today,
        Timetable.completed == False
    ).order_by(
        Timetable.study_date,
        Timetable.start_time
    ).all()

    if not missed_sessions:
        return {
            "message": "No missed sessions to reschedule",
        "rescheduled_sessions": 0,
        "remaining_missed_sessions": 0
        }

    slots = get_available_slots(
        db,
        student.id,
        today,
        7
    )

    rescheduled = 0

    for missed in missed_sessions:

        duration = get_session_duration(missed)

        if duration <= 0:
            continue

        free_slot = find_free_slot(
            db,
            student.id,
            slots,
            duration,
            exclude_id=missed.id
        )

        if not free_slot:
            continue

        missed.study_date = free_slot["study_date"]
        missed.start_time = free_slot["start_time"]
        missed.end_time = free_slot["end_time"]

        rescheduled += 1

    db.commit()

    return {
        "message": "Missed sessions processed",
        "rescheduled_sessions": rescheduled,
        "remaining_missed_sessions": (
            len(missed_sessions) - rescheduled
        )
    }


# ==========================================
# DAILY AND WEEKLY PROGRESS
# ==========================================

@router.get("/progress")
def get_timetable_progress(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    today = date.today()

    week_start = today - timedelta(
        days=today.weekday()
    )

    week_end = week_start + timedelta(days=6)

    today_sessions = db.query(Timetable).filter(
        Timetable.student_id == student.id,
        Timetable.study_date == today
    ).all()

    weekly_sessions = db.query(Timetable).filter(
        Timetable.student_id == student.id,
        Timetable.study_date >= week_start,
        Timetable.study_date <= week_end
    ).all()

    today_total = len(today_sessions)

    today_completed = sum(
        1 for session in today_sessions
        if session.completed
    )

    weekly_total = len(weekly_sessions)

    weekly_completed = sum(
        1 for session in weekly_sessions
        if session.completed
    )

    percentage = (
        round(
            (weekly_completed / weekly_total) * 100,
            2
        )
        if weekly_total
        else 0
    )

    return {
        "today": {
            "total_sessions": today_total,
            "completed_sessions": today_completed
        },
        "this_week": {
            "total_sessions": weekly_total,
            "completed_sessions": weekly_completed
        },
        "weekly_completion_percentage": percentage
    }


# ==========================================
# SUBJECT-WISE PROGRESS
# ==========================================

@router.get("/subject-progress")
def get_subject_progress(
    db: Session = Depends(get_db),
    student=Depends(get_current_student)
):

    sessions = db.query(Timetable).filter(
        Timetable.student_id == student.id
    ).all()

    subject_progress = {}

    for session in sessions:

        subject = session.subject

        if subject not in subject_progress:

            subject_progress[subject] = {
                "total_sessions": 0,
                "completed_sessions": 0,
                "pending_sessions": 0,
                "completed_minutes": 0
            }

        subject_progress[subject]["total_sessions"] += 1

        if session.completed:

            subject_progress[subject]["completed_sessions"] += 1

            subject_progress[subject]["completed_minutes"] += (
                get_session_duration(session)
            )

        else:

            subject_progress[subject]["pending_sessions"] += 1

    return {
        "subject_progress": subject_progress
    }