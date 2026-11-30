from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.academic import Course, CourseOffering, CurriculumVersion, StudentAcademicProfile
from app.models.assessment import AssessmentAttempt, AssessmentConfig
from app.models.resource import Resource
from app.models.user import User
from app.schemas.assessment import CourseRef
from app.schemas.study import StudyLink, StudyOverview, StudyRecommendation, StudyScore, StudyTopic
from app.services.assessments import assessment_lock_reason, pool_size
from app.services.resources import resource_access


@dataclass
class TopicEvidence:
    course: CourseRef
    topic: str
    answered: int = 0
    correct: int = 0
    sources: set[int] = field(default_factory=set)

    def as_topic(self) -> StudyTopic:
        return StudyTopic(
            course=self.course,
            topic=self.topic,
            accuracy=round(100 * self.correct / self.answered),
            answered=self.answered,
        )


def _course_ref(course: Course) -> CourseRef:
    return CourseRef(id=course.id, code=course.code, title=course.title)


def _profile_courses(db: Session, student: User) -> list[Course]:
    profile = db.scalar(select(StudentAcademicProfile).where(StudentAcademicProfile.user_id == student.id))
    if profile is None or profile.verified_level_id is None:
        return []

    offerings = select(CourseOffering.course_id).where(
        CourseOffering.is_active.is_(True),
        CourseOffering.academic_level_id == profile.verified_level_id,
    )
    if profile.programme_id is not None:
        programme_offerings = offerings.join(CurriculumVersion).where(
            CurriculumVersion.programme_id == profile.programme_id
        )
        cohort = or_(
            Course.id.in_(programme_offerings),
            (Course.programme_id == profile.programme_id) & (Course.academic_level_id == profile.verified_level_id),
        )
    elif profile.department_id is not None:
        cohort = (Course.department_id == profile.department_id) & or_(
            Course.id.in_(offerings), Course.academic_level_id == profile.verified_level_id
        )
    else:
        return []

    return list(db.scalars(select(Course).where(Course.is_active.is_(True), cohort).order_by(Course.code).limit(12)))


def _material_for(db: Session, user: User, course_id: int, sources: set[int], now: datetime) -> StudyLink | None:
    match = case((Resource.id.in_(sources), 0), else_=1)
    materials = db.scalars(
        select(Resource).where(
            Resource.course_id == course_id,
            Resource.is_published.is_(True),
            or_(Resource.available_from.is_(None), Resource.available_from <= now),
            or_(Resource.available_until.is_(None), Resource.available_until > now),
        ).order_by(match, Resource.created_at.desc(), Resource.id.desc())
    )
    for material in materials:
        if resource_access(db, user, material).allowed:
            return StudyLink(id=material.id, title=material.title)
    return None


def _practice_for(
    db: Session, user: User, course_id: int, topic: str | None, sources: set[int]
) -> StudyLink | None:
    configs = list(db.scalars(
        select(AssessmentConfig)
        .where(AssessmentConfig.course_id == course_id, AssessmentConfig.is_published.is_(True))
        .options(selectinload(AssessmentConfig.resource_links))
        .order_by(AssessmentConfig.id.desc())
    ))
    if topic is not None:
        topic_key = topic.casefold()
        configs = [config for config in configs if not config.topics or any(
            value.casefold() == topic_key for value in config.topics
        )]
    configs.sort(key=lambda config: (
        topic is not None and not config.topics,
        bool(sources) and not sources.intersection(config.resource_ids),
    ))
    limited_ids = [config.id for config in configs if config.max_attempts is not None]
    usage = dict(db.execute(
        select(AssessmentAttempt.config_id, func.count())
        .where(AssessmentAttempt.user_id == user.id, AssessmentAttempt.config_id.in_(limited_ids))
        .group_by(AssessmentAttempt.config_id)
    ).all()) if limited_ids else {}
    for config in configs:
        if config.max_attempts is not None and usage.get(config.id, 0) >= config.max_attempts:
            continue
        if pool_size(db, config) and assessment_lock_reason(db, user, config, is_admin=False) is None:
            return StudyLink(id=config.id, title=config.title)
    return None


def study_overview(db: Session, user: User) -> StudyOverview:
    now = datetime.now(timezone.utc)
    attempts = db.execute(
        select(AssessmentAttempt, AssessmentConfig)
        .join(AssessmentConfig, AssessmentConfig.id == AssessmentAttempt.config_id)
        .where(
            AssessmentAttempt.user_id == user.id,
            AssessmentAttempt.status.in_(("submitted", "expired")),
            AssessmentAttempt.score_percent.is_not(None),
            AssessmentAttempt.submitted_at >= now - timedelta(days=90),
        )
        .order_by(AssessmentAttempt.submitted_at.desc(), AssessmentAttempt.id.desc())
        .limit(100)
    ).all()
    course_ids = {
        (attempt.question_snapshot or {}).get("course_id", config.course_id) for attempt, config in attempts
    }
    courses = {course.id: _course_ref(course) for course in db.scalars(select(Course).where(Course.id.in_(course_ids)))}
    scores: list[StudyScore] = []
    course_scores: dict[int, list[float]] = defaultdict(list)
    topics: dict[tuple[int, str], TopicEvidence] = {}
    seen_questions: set[tuple[int, int]] = set()

    for attempt, config in attempts:
        snapshot = attempt.question_snapshot or {}
        course = courses.get(snapshot.get("course_id", config.course_id))
        if course is None:
            continue
        scores.append(StudyScore(
            attempt_id=attempt.id,
            assessment_id=config.id,
            course_code=course.code,
            title=snapshot.get("title", config.title),
            submitted_at=attempt.submitted_at,
            score_percent=attempt.score_percent,
        ))
        course_scores[course.id].append(attempt.score_percent)
        if not snapshot.get("reveal_answers", False):
            continue
        for question in snapshot.get("questions", []):
            question_id = question["id"]
            key = (course.id, question_id)
            answer = (attempt.answers or {}).get(str(question_id))
            topic = (question.get("topic") or "").strip()
            if answer is None or not topic or key in seen_questions:
                continue

            seen_questions.add(key)
            topic_key = course.id, topic.casefold()
            evidence = topics.setdefault(topic_key, TopicEvidence(course=course, topic=topic))
            evidence.answered += 1
            if answer == question["correct_key"]:
                evidence.correct += 1
            if question.get("resource_id") is not None:
                evidence.sources.add(question["resource_id"])

    measured_topics = [evidence.as_topic() for evidence in topics.values() if evidence.answered >= 3]
    focus = sorted(
        (topic for topic in measured_topics if topic.accuracy < 65),
        key=lambda topic: (topic.accuracy, -topic.answered, topic.topic),
    )
    strengths = sorted(
        (topic for topic in measured_topics if topic.accuracy >= 80),
        key=lambda topic: (-topic.accuracy, -topic.answered, topic.topic),
    )
    targets: dict[tuple[int, str], StudyTopic | None] = {}
    for topic in focus:
        targets.setdefault((topic.course.id, "topic_review"), topic)
    for topic in strengths:
        targets.setdefault((topic.course.id, "strength"), topic)
    covered_courses = {course_id for course_id, _ in targets}
    for course_id in sorted(course_scores, key=lambda key: course_scores[key][0]):
        if course_id in covered_courses:
            continue
        reason = "course_review" if course_scores[course_id][0] < 65 else "recent_course"
        targets[(course_id, reason)] = None
        covered_courses.add(course_id)
    for course in _profile_courses(db, user):
        if course.id not in covered_courses:
            courses[course.id] = _course_ref(course)
            targets[(course.id, "your_level")] = None

    recommendations = []
    for (course_id, reason), topic in targets.items():
        sources = topics[(course_id, topic.topic.casefold())].sources if topic else set()
        material = _material_for(db, user, course_id, sources, now)
        practice_sources = sources | ({material.id} if material else set())
        practice = _practice_for(db, user, course_id, topic.topic if topic else None, practice_sources)
        if material is not None or practice is not None:
            recommendations.append(StudyRecommendation(
                course=courses[course_id],
                reason=reason,
                topic=topic.topic if topic else None,
                material=material,
                practice=practice,
            ))
            if len(recommendations) == 4:
                break

    return StudyOverview(
        completed_attempts=len(scores),
        average_score=round(sum(score.score_percent for score in scores) / len(scores)) if scores else None,
        recent_scores=scores[:8],
        focus_topics=focus[:4],
        strengths=strengths[:4],
        recommendations=recommendations,
    )
