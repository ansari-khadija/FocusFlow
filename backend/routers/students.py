from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from passlib.context import CryptContext
from fastapi.security import OAuth2PasswordRequestForm

from auth import create_access_token, get_current_student
from database import get_db
from models import Student
from schemas import StudentCreate, StudentResponse


router = APIRouter(
    prefix="/students",
    tags=["Students"]
)

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)


# ==========================================
# STUDENT REGISTRATION
# ==========================================

@router.post(
    "/register",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED
)
def register_student(
    student: StudentCreate,
    db: Session = Depends(get_db)
):
    existing_student = db.query(Student).filter(
        Student.email == student.email
    ).first()

    if existing_student:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    hashed_password = pwd_context.hash(student.password)

    new_student = Student(
        name=student.name,
        email=student.email,
        password=hashed_password
    )

    db.add(new_student)
    db.commit()
    db.refresh(new_student)

    return new_student


# ==========================================
# STUDENT LOGIN
# ==========================================

@router.post("/login")
def login_student(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    student = db.query(Student).filter(
        Student.email == form_data.username
    ).first()

    if not student:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not pwd_context.verify(
        form_data.password,
        student.password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    access_token = create_access_token(
        data={"sub": str(student.id)}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# ==========================================
# GET LOGGED-IN STUDENT PROFILE
# ==========================================

@router.get(
    "/me",
    response_model=StudentResponse
)
def get_student_profile(
    current_student: Student = Depends(get_current_student)
):
    return current_student