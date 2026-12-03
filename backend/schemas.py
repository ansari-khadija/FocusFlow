from pydantic import BaseModel, EmailStr, Field, ConfigDict
from datetime import date, datetime


# ==========================================
# STUDENT SCHEMAS
# ==========================================

class StudentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)


class StudentResponse(BaseModel):
    id: int
    name: str
    email: EmailStr

    model_config = ConfigDict(from_attributes=True)


class StudentLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)


# ==========================================
# TASK SCHEMAS
# ==========================================

class TaskCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    deadline: date | None = None


class TaskResponse(BaseModel):
    id: int
    title: str
    description: str | None
    completed: bool
    deadline: date | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# SUBJECT SCHEMAS
# ==========================================

class SubjectCreate(BaseModel):
    subject: str = Field(min_length=1, max_length=100)

    # Existing weekly study target
    duration_minutes_per_week: int = Field(
        default=180,
        ge=15,
        le=10080
    )

    # New desired duration for one study session
    duration_minutes_per_session: int = Field(
        default=45,
        ge=15,
        le=480
    )

    priority: int = Field(
        default=1,
        ge=1,
        le=5
    )

    exam_date: date | None = None
    study_days: list[str] = Field(default_factory=list)


class SubjectUpdate(BaseModel):
    subject: str = Field(min_length=1, max_length=100)

    duration_minutes_per_week: int = Field(
        default=180,
        ge=15,
        le=10080
    )

    duration_minutes_per_session: int = Field(
        default=45,
        ge=15,
        le=480
    )

    priority: int = Field(
        ge=1,
        le=5
    )

    exam_date: date | None = None
    study_days: list[str] = Field(default_factory=list)


class SubjectResponse(BaseModel):
    id: int
    student_id: int
    subject: str
    duration_minutes_per_week: int

    duration_minutes_per_session: int = 45

    priority: int
    exam_date: date | None
    study_days: list[str] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)