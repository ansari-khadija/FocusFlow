
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import Task, Student
from schemas import TaskCreate, TaskResponse
from auth import get_current_student


router = APIRouter(
    prefix="/tasks",
    tags=["Task Manager"]
)


# Create a new task
@router.post("/", response_model=TaskResponse)
def create_task(
    task: TaskCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    new_task = Task(
        student_id=current_student.id,
        title=task.title,
        description=task.description,
        deadline=task.deadline,
        completed=False
    )

    db.add(new_task)
    db.commit()
    db.refresh(new_task)

    return new_task


# Get all tasks of the logged-in student
@router.get("/")
def get_tasks(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    tasks = db.query(Task).filter(
        Task.student_id == current_student.id
    ).order_by(Task.id.desc()).all()

    return {
        "total_tasks": len(tasks),
        "tasks": tasks
    }


# Mark a task as completed
@router.put("/{task_id}/complete")
def complete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.student_id == current_student.id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    task.completed = True

    db.commit()
    db.refresh(task)

    return {
        "message": "Task completed successfully!",
        "task_id": task.id,
        "title": task.title,
        "completed": task.completed
    }


# Delete a task
@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student)
):
    task = db.query(Task).filter(
        Task.id == task_id,
        Task.student_id == current_student.id
    ).first()

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    db.delete(task)
    db.commit()

    return {
        "message": "Task deleted successfully!",
        "task_id": task_id
    }
