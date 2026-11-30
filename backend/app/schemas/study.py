from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.schemas.assessment import CourseRef


class StudyScore(BaseModel):
    attempt_id: int
    assessment_id: int
    course_code: str
    title: str
    submitted_at: datetime
    score_percent: float


class StudyTopic(BaseModel):
    course: CourseRef
    topic: str
    accuracy: int
    answered: int


class StudyLink(BaseModel):
    id: int
    title: str


class StudyRecommendation(BaseModel):
    course: CourseRef
    reason: Literal["topic_review", "course_review", "strength", "recent_course", "your_level"]
    topic: str | None = None
    material: StudyLink | None = None
    practice: StudyLink | None = None


class StudyOverview(BaseModel):
    completed_attempts: int
    average_score: int | None
    recent_scores: list[StudyScore]
    focus_topics: list[StudyTopic]
    strengths: list[StudyTopic]
    recommendations: list[StudyRecommendation]


TaskTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class StudyTaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TaskTitle
    scheduled_for: date
    resource_id: int | None = Field(default=None, gt=0)
    assessment_id: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_source(self) -> "StudyTaskCreate":
        if self.resource_id is not None and self.assessment_id is not None:
            raise ValueError("Choose one material or practice test per task.")
        return self


class StudyTaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TaskTitle | None = None
    scheduled_for: date | None = None
    completed: bool | None = None

    @model_validator(mode="after")
    def require_values(self) -> "StudyTaskUpdate":
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Provide a value for each field you update.")
        return self


class StudyTaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    scheduled_for: date
    resource_id: int | None
    assessment_id: int | None
    completed_at: datetime | None
