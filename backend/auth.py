
import jwt
import os

from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from database import get_db
from models import Student


# JWT Secret Key
SECRET_KEY = os.getenv("JWT_SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is not configured")


# JWT Algorithm
ALGORITHM = "HS256"


# Token expiry time
ACCESS_TOKEN_EXPIRE_MINUTES = 30


# Generate JWT token
def create_access_token(data: dict):

    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode.update({"exp": expire})

    token = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return token


# Verify JWT token
def verify_access_token(token: str):

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        student_id = payload.get("sub")

        if student_id is None:
            return None

        return student_id

    except jwt.InvalidTokenError:
        return None

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/students/login"
)


def get_current_student(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):

    student_id = verify_access_token(token)

    if student_id is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"}
        )

    student = db.query(Student).filter(
        Student.id == int(student_id)
    ).first()

    if student is None:
        raise HTTPException(
            status_code=401,
            detail="Student not found"
        )

    return student