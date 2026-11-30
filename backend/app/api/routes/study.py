from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import case, select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.db.database import get_db
from app.models.assessment import AssessmentConfig
from app.models.resource import Resource
from app.models.study import StudyTask
from app.models.user import User
from app.schemas.study import StudyOverview, StudyTaskCreate, StudyTaskResponse, StudyTaskUpdate
from app.services.assessments import assessment_lock_reason, pool_size
from app.services.resources import resource_access, resource_is_available
from app.services.study import study_overview


router = APIRouter(prefix="/study", tags=["student study"])
Student = Annotated[User, Depends(get_current_user)]
Database = Annotated[Session, Depends(get_db)]


@router.get("/overview", response_model=StudyOverview)
def overview(response: Response, student: Student, db: Database) -> StudyOverview:
    response.headers["Cache-Control"] = "private, no-store"
    return study_overview(db, student)


@router.get("/tasks", response_model=list[StudyTaskResponse])
def tasks(response: Response, student: Student, db: Database) -> list[StudyTask]:
    response.headers["Cache-Control"] = "private, no-store"
    return list(db.scalars(
        select(StudyTask).where(StudyTask.user_id == student.id).order_by(
            StudyTask.completed_at.is_not(None),
            case((StudyTask.completed_at.is_(None), StudyTask.scheduled_for)),
            StudyTask.completed_at.desc(),
            StudyTask.id.desc(),
        )
    ))


@router.post("/tasks", response_model=StudyTaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(data: StudyTaskCreate, student: Student, db: Database) -> StudyTask:
    if data.resource_id is not None:
        resource = db.get(Resource, data.resource_id)
        if resource is None or not resource_is_available(resource):
            raise HTTPException(status_code=404, detail="This material is unavailable.")
        if not resource_access(db, student, resource).allowed:
            raise HTTPException(status_code=403, detail="Open access to this material before adding it to your plan.")
    if data.assessment_id is not None:
        config = db.get(AssessmentConfig, data.assessment_id)
        if config is None or not config.is_published or not pool_size(db, config):
            raise HTTPException(status_code=404, detail="This practice test is unavailable.")
        if assessment_lock_reason(db, student, config, is_admin=False) is not None:
            raise HTTPException(status_code=403, detail="Access to this practice test is required.")

    task = StudyTask(user_id=student.id, **data.model_dump())
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def _task_for_update(db: Session, student: User, task_id: int) -> StudyTask:
    task = db.scalar(select(StudyTask).where(
        StudyTask.id == task_id, StudyTask.user_id == student.id
    ).with_for_update())
    if task is None:
        raise HTTPException(status_code=404, detail="Study task not found.")
    return task


@router.patch("/tasks/{task_id}", response_model=StudyTaskResponse)
def update_task(task_id: int, data: StudyTaskUpdate, student: Student, db: Database) -> StudyTask:
    task = _task_for_update(db, student, task_id)
    updates = data.model_dump(exclude_unset=True)
    completed = updates.pop("completed", None)
    if completed is not None:
        task.completed_at = (task.completed_at or datetime.now(timezone.utc)) if completed else None
    for key, value in updates.items():
        setattr(task, key, value)
    db.commit()
    db.refresh(task)
    return task


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, student: Student, db: Database) -> None:
    db.delete(_task_for_update(db, student, task_id))
    db.commit()
