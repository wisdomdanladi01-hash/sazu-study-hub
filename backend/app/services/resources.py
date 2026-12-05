from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.dependencies import get_user_capabilities
from app.core.private_storage import (
    delete_private_storage_key,
    resolve_private_storage_key,
)
from app.core.storage import get_storage_provider
from app.models.academic import (
    AcademicLevel,
    AcademicSession,
    Course,
    CourseOffering,
    ResourceType,
    Semester,
    StudentAcademicProfile,
)
from app.models.audit import AuditEvent
from app.models.commerce import AccessPackage, Entitlement, PackageCourse, PackageResource, Payment
from app.models.resource import (
    Resource,
    ResourceCategory,
    ResourceCourseOffering,
    ResourceFile,
)
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.resource import AccessPolicy
from app.services.errors import ConflictError, NotFoundError, PolicyError


_RESOURCE_REFERENCES = {
    "category_id": ResourceCategory,
    "course_id": Course,
    "course_offering_id": CourseOffering,
    "academic_level_id": AcademicLevel,
    "academic_session_id": AcademicSession,
    "semester_id": Semester,
    "resource_type_id": ResourceType,
}

_YOUTUBE_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_YOUTUBE_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}


def normalize_youtube_url(value: str) -> str:
    parsed = urlparse(value.strip())
    host = (parsed.hostname or "").lower()
    video_id = ""
    if parsed.scheme != "https" or host not in _YOUTUBE_HOSTS:
        raise PolicyError("Use a valid HTTPS YouTube video link.")
    if host == "youtu.be":
        video_id = parsed.path.strip("/").split("/")[0]
    elif parsed.path == "/watch":
        video_id = parse_qs(parsed.query).get("v", [""])[0]
    else:
        match = re.match(r"^/(?:embed|shorts|live)/([^/]+)", parsed.path)
        video_id = match.group(1) if match else ""
    if not _YOUTUBE_ID.fullmatch(video_id):
        raise PolicyError("The YouTube link must point to a single video.")
    return f"https://www.youtube.com/watch?v={video_id}"


def _validate_references(db: Session, values: dict[str, Any]) -> None:
    for field_name, model in _RESOURCE_REFERENCES.items():
        reference_id = values.get(field_name)
        if reference_id is not None and db.get(model, reference_id) is None:
            raise PolicyError(f"The selected {field_name.removesuffix('_id').replace('_', ' ')} does not exist.")

    semester_id = values.get("semester_id")
    session_id = values.get("academic_session_id")
    if semester_id is not None and session_id is not None:
        if db.get(Semester, semester_id).academic_session_id != session_id:
            raise PolicyError("The semester must belong to the original academic session.")

    available_from = values.get("available_from")
    available_until = values.get("available_until")
    if available_from is not None and available_until is not None:
        if _utc(available_until) <= _utc(available_from):
            raise PolicyError("available_until must be later than available_from.")


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _audit(db: Session, actor_id: int, action: str, resource_id: int) -> None:
    db.add(
        AuditEvent(
            actor_user_id=actor_id,
            action=action,
            target_type="resource",
            target_id=str(resource_id),
        )
    )


def create_resource(
    db: Session,
    admin: User,
    *,
    title: str,
    description: str | None,
    source_note: str | None = None,
    category_id: int | None,
    course_id: int | None,
    course_offering_id: int | None = None,
    academic_level_id: int | None = None,
    academic_session_id: int | None = None,
    semester_id: int | None = None,
    resource_type_id: int | None = None,
    is_published: bool = False,
    access_policy: AccessPolicy = "subscription_or_entitlement",
    preview_policy: str = "none",
    preview_content: str | None = None,
    requires_verification: bool = True,
    available_from: datetime | None = None,
    available_until: datetime | None = None,
    original_filename: str = "",
    content_type: str | None = None,
    content: bytes | None = None,
    files: list[tuple[bytes, str, str | None]] | None = None,
    additional_offering_ids: list[int] | None = None,
    video_url: str | None = None,
) -> Resource:
    # Auto-populate course, level, semester from offering if provided
    if course_offering_id is not None:
        offering = db.get(CourseOffering, course_offering_id)
        if offering is not None:
            if course_id is None:
                course_id = offering.course_id
            if academic_level_id is None:
                academic_level_id = offering.academic_level_id
            if semester_id is None:
                semester_id = offering.semester_id

    if academic_session_id is None and semester_id is not None:
        semester = db.get(Semester, semester_id)
        academic_session_id = semester.academic_session_id if semester is not None else None

    values = {
        "category_id": category_id,
        "course_id": course_id,
        "course_offering_id": course_offering_id,
        "academic_level_id": academic_level_id,
        "academic_session_id": academic_session_id,
        "semester_id": semester_id,
        "resource_type_id": resource_type_id,
        "available_from": available_from,
        "available_until": available_until,
    }
    _validate_references(db, values)

    file_items = files or []
    if not file_items and content:
        file_items = [(content, original_filename, content_type)]

    normalized_video_url = normalize_youtube_url(video_url) if video_url else None
    if normalized_video_url and (file_items or course_id is None):
        raise PolicyError("A YouTube resource must be linked to a course and cannot include uploaded files.")
    if not file_items and not normalized_video_url:
        raise ValueError("At least one valid file or image must be provided.")

    stored_files = []
    if file_items:
        storage_provider = get_storage_provider()
        try:
            for idx, (f_content, f_name, f_mime) in enumerate(file_items, start=1):
                stored = storage_provider.store_file(
                    f_content, f_name, f_mime, subfolder="resources"
                )
                stored_files.append((stored, idx))
        except Exception:
            for stored, _ in stored_files:
                storage_provider.delete_file(stored.storage_key)
            raise

    if stored_files:
        primary_stored, _ = stored_files[0]
        file_name = primary_stored.original_filename
        storage_path = primary_stored.storage_key
        storage_provider_name = primary_stored.storage_provider
        mime_type = primary_stored.content_type
        total_bytes = sum(stored.size_bytes for stored, _ in stored_files)
        checksum = primary_stored.sha256
    else:
        file_name = f"{title.strip()[:246]}.youtube"
        storage_path = ""
        storage_provider_name = "youtube"
        mime_type = "video/youtube"
        total_bytes = 0
        checksum = None

    resource = Resource(
        title=title.strip(),
        description=description,
        source_note=(source_note or "").strip() or None,
        video_url=normalized_video_url,
        file_name=file_name,
        storage_path=storage_path,
        storage_provider=storage_provider_name,
        mime_type=mime_type,
        file_size_bytes=total_bytes,
        file_checksum_sha256=checksum,
        created_by_id=admin.id,
        is_published=is_published,
        access_policy=access_policy,
        preview_policy=preview_policy,
        preview_content=preview_content,
        requires_verification=requires_verification,
        **values,
    )

    try:
        db.add(resource)
        db.flush()

        # Add ResourceFile records
        for stored, order in stored_files:
            rf = ResourceFile(
                resource_id=resource.id,
                storage_provider=stored.storage_provider,
                storage_key=stored.storage_key,
                original_filename=stored.original_filename,
                mime_type=stored.content_type,
                file_size_bytes=stored.size_bytes,
                file_checksum_sha256=stored.sha256,
                page_order=order,
            )
            db.add(rf)

        # Associate course offerings
        all_offerings = set()
        if course_offering_id:
            all_offerings.add(course_offering_id)
        if additional_offering_ids:
            all_offerings.update(additional_offering_ids)

        for off_id in all_offerings:
            db.add(ResourceCourseOffering(resource_id=resource.id, course_offering_id=off_id))

        _audit(db, admin.id, "admin.resource_created", resource.id)
        db.commit()
        db.refresh(resource)
        return resource
    except SQLAlchemyError:
        db.rollback()
        if stored_files:
            storage_provider = get_storage_provider()
            for stored, _ in stored_files:
                storage_provider.delete_file(stored.storage_key)
        raise


def list_resources(
    db: Session,
    *,
    include_unpublished: bool,
    search: str | None,
    category_id: int | None,
    course_id: int | None,
    academic_level_id: int | None,
    limit: int,
    offset: int,
) -> list[Resource]:
    query = select(Resource)
    if not include_unpublished:
        now = datetime.now(timezone.utc)
        query = query.where(
            Resource.is_published.is_(True),
            or_(Resource.available_from.is_(None), Resource.available_from <= now),
            or_(Resource.available_until.is_(None), Resource.available_until > now),
        )
    if search and search.strip():
        raw_s = search.strip()
        spaceless_s = re.sub(r"\s+", "", raw_s)
        spaced_s = re.sub(r"([a-zA-Z]+)(\d+)", r"\1 \2", raw_s)
        tokens = [t for t in re.split(r"[\s\-_]+", raw_s) if t]

        search_terms = {raw_s, spaceless_s, spaced_s}

        term_conditions = []
        for term in search_terms:
            term_conditions.extend([
                Resource.title.ilike(f"%{term}%"),
                Resource.description.ilike(f"%{term}%"),
                Resource.file_name.ilike(f"%{term}%"),
                Course.code.ilike(f"%{term}%"),
                Course.title.ilike(f"%{term}%"),
            ])

        if len(tokens) > 1:
            token_and_clauses = []
            for tok in tokens:
                token_and_clauses.append(
                    or_(
                        Resource.title.ilike(f"%{tok}%"),
                        Resource.description.ilike(f"%{tok}%"),
                        Resource.file_name.ilike(f"%{tok}%"),
                        Course.code.ilike(f"%{tok}%"),
                        Course.title.ilike(f"%{tok}%"),
                    )
                )
            query = query.outerjoin(Course, Resource.course_id == Course.id).where(
                or_(
                    or_(*term_conditions),
                    and_(*token_and_clauses),
                )
            )
        else:
            query = query.outerjoin(Course, Resource.course_id == Course.id).where(
                or_(*term_conditions)
            )
    if category_id is not None:
        query = query.where(Resource.category_id == category_id)
    if course_id is not None:
        query = query.where(Resource.course_id == course_id)
    if academic_level_id is not None:
        query = query.where(Resource.academic_level_id == academic_level_id)
    return list(
        db.scalars(
            query.order_by(Resource.created_at.desc(), Resource.id.desc())
            .limit(limit)
            .offset(offset)
        )
    )


def get_resource(db: Session, resource_id: int) -> Resource:
    resource = db.get(Resource, resource_id)
    if resource is None:
        raise NotFoundError("Resource not found.")
    return resource


def list_resource_files(db: Session, resource_id: int) -> list[ResourceFile]:
    return list(
        db.scalars(
            select(ResourceFile)
            .where(ResourceFile.resource_id == resource_id)
            .order_by(ResourceFile.page_order.asc(), ResourceFile.id.asc())
        )
    )


def get_resource_file(db: Session, resource_id: int, file_id: int) -> ResourceFile:
    file = db.scalar(
        select(ResourceFile).where(
            ResourceFile.id == file_id, ResourceFile.resource_id == resource_id
        )
    )
    if file is None:
        raise NotFoundError("Resource file not found.")
    return file


def update_resource(
    db: Session, admin: User, resource: Resource, changes: dict[str, Any]
) -> Resource:
    metadata = changes.copy()
    if {"semester_id", "academic_session_id"} & changes.keys():
        metadata["semester_id"] = changes.get("semester_id", resource.semester_id)
        metadata["academic_session_id"] = changes.get("academic_session_id", resource.academic_session_id)
    _validate_references(db, metadata)
    combined_values = {
        "available_from": changes.get("available_from", resource.available_from),
        "available_until": changes.get("available_until", resource.available_until),
    }
    if combined_values["available_from"] is not None and combined_values["available_until"] is not None:
        if _utc(combined_values["available_until"]) <= _utc(combined_values["available_from"]):
            raise PolicyError("available_until must be later than available_from.")

    if "video_url" in changes:
        if not resource.video_url:
            raise PolicyError("A document cannot be changed into a video resource.")
        if not changes["video_url"] or not changes["video_url"].strip():
            raise PolicyError("The YouTube video link cannot be blank.")
        changes["video_url"] = normalize_youtube_url(changes["video_url"])

    previous_offering = resource.course_offering_id
    for field_name, value in changes.items():
        if field_name == "title":
            value = value.strip()
        if field_name == "source_note":
            value = (value or "").strip() or None
        setattr(resource, field_name, value)

    if "course_offering_id" in changes and previous_offering and previous_offering != resource.course_offering_id:
        previous_link = db.scalar(select(ResourceCourseOffering).where(
            ResourceCourseOffering.resource_id == resource.id,
            ResourceCourseOffering.course_offering_id == previous_offering,
        ))
        if previous_link is not None:
            db.delete(previous_link)
    if changes.get("course_offering_id"):
        off_id = changes["course_offering_id"]
        exists_assoc = db.scalar(
            select(ResourceCourseOffering.id).where(
                ResourceCourseOffering.resource_id == resource.id,
                ResourceCourseOffering.course_offering_id == off_id,
            )
        )
        if not exists_assoc:
            db.add(ResourceCourseOffering(resource_id=resource.id, course_offering_id=off_id))
    try:
        _audit(db, admin.id, "admin.resource_updated", resource.id)
        db.commit()
        db.refresh(resource)
        return resource
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("The resource conflicts with existing platform records.") from exc


def replace_resource_file(
    db: Session,
    admin: User,
    resource: Resource,
    original_filename: str,
    content_type: str | None,
    content: bytes,
) -> Resource:
    storage_provider = get_storage_provider()
    stored = storage_provider.store_file(content, original_filename, content_type)
    old_storage_path = resource.storage_path
    resource.storage_path = stored.storage_key
    resource.storage_provider = stored.storage_provider
    resource.file_name = stored.original_filename
    resource.mime_type = stored.content_type
    resource.file_size_bytes = stored.size_bytes
    resource.file_checksum_sha256 = stored.sha256

    try:
        # Also update or insert primary resource file record
        primary_rf = db.scalar(
            select(ResourceFile)
            .where(ResourceFile.resource_id == resource.id, ResourceFile.page_order == 1)
        )
        if primary_rf is None:
            primary_rf = ResourceFile(
                resource_id=resource.id,
                storage_provider=stored.storage_provider,
                storage_key=stored.storage_key,
                original_filename=stored.original_filename,
                mime_type=stored.content_type,
                file_size_bytes=stored.size_bytes,
                file_checksum_sha256=stored.sha256,
                page_order=1,
            )
            db.add(primary_rf)
        else:
            primary_rf.storage_key = stored.storage_key
            primary_rf.storage_provider = stored.storage_provider
            primary_rf.original_filename = stored.original_filename
            primary_rf.mime_type = stored.content_type
            primary_rf.file_size_bytes = stored.size_bytes
            primary_rf.file_checksum_sha256 = stored.sha256

        _audit(db, admin.id, "admin.resource_file_replaced", resource.id)
        db.commit()
        db.refresh(resource)
    except SQLAlchemyError:
        db.rollback()
        storage_provider.delete_file(stored.storage_key)
        raise

    storage_provider.delete_file(old_storage_path)
    return resource


def delete_resource(db: Session, admin: User, resource: Resource) -> None:
    referenced_by_package = db.scalar(
        select(PackageResource.id).where(PackageResource.resource_id == resource.id).limit(1)
    )
    referenced_by_entitlement = db.scalar(
        select(Entitlement.id).where(Entitlement.resource_id == resource.id).limit(1)
    )
    if referenced_by_package is not None or referenced_by_entitlement is not None:
        raise ConflictError("Remove this resource from packages and entitlements before deleting it.")

    storage_provider = get_storage_provider()
    resource_id = resource.id
    keys_to_delete = [resource.storage_path] if resource.storage_path else []
    for rf in resource.files:
        if rf.storage_key and rf.storage_key not in keys_to_delete:
            keys_to_delete.append(rf.storage_key)

    try:
        db.delete(resource)
        _audit(db, admin.id, "admin.resource_deleted", resource_id)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("The resource is still referenced by other platform records.") from exc

    for key in keys_to_delete:
        storage_provider.delete_file(key)


def list_resource_categories(db: Session) -> list[ResourceCategory]:
    return list(db.scalars(select(ResourceCategory).order_by(ResourceCategory.name.asc())))


def create_resource_category(
    db: Session, admin: User, name: str, description: str | None
) -> ResourceCategory:
    category = ResourceCategory(name=name.strip(), description=description)
    try:
        db.add(category)
        db.flush()
        _audit(db, admin.id, "admin.resource_category_created", category.id)
        db.commit()
        db.refresh(category)
        return category
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("A resource category with this name already exists.") from exc


@dataclass(frozen=True)
class AccessDecision:
    """Result of an access check. ``expires_at`` is None when access has no end date."""

    allowed: bool
    expires_at: datetime | None = None
    reason: str | None = None


def is_verified_student(db: Session, user: User) -> bool:
    return (
        db.scalar(
            select(StudentAcademicProfile.id).where(
                StudentAcademicProfile.user_id == user.id,
                StudentAcademicProfile.verified_level_id.is_not(None),
            )
        )
        is not None
    )


def can_preview_resources(db: Session, user: User) -> bool:
    return bool({"preview_resources", "manage_resources"} & get_user_capabilities(user, db))


def student_level_id(db: Session, user: User) -> int | None:
    return db.scalar(
        select(StudentAcademicProfile.verified_level_id).where(StudentAcademicProfile.user_id == user.id)
    )


def _matches_level(
    db: Session, expected: int | None, resource: Resource | None, course_id: int | None, semester_id: int | None
) -> bool:
    if expected is None:
        return False
    if resource is not None and resource.academic_level_id is not None:
        return resource.academic_level_id == expected
    if course_id is None:
        return False
    query = select(CourseOffering.id).where(
        CourseOffering.course_id == course_id, CourseOffering.academic_level_id == expected
    )
    if semester_id is not None:
        query = query.where(CourseOffering.semester_id == semester_id)
    return db.scalar(query.limit(1)) is not None


def package_covers_target(
    db: Session,
    package: AccessPackage,
    *,
    level_id: int | None,
    resource: Resource | None = None,
    course_id: int | None = None,
    semester_id: int | None = None,
    selecting_resource: bool = False,
) -> bool:
    """Apply the same pass scope to offers, checkout, and active grants."""
    kind = package.package_type
    if resource is not None:
        course_id = resource.course_id
        semester_id = resource.semester_id

    if kind in ("resource", "resource_package"):
        if resource is None:
            return False
        if package.resource_id is not None:
            return resource.id == package.resource_id
        if selecting_resource and kind == "resource_package" and package.academic_level_id is not None:
            return _matches_level(db, package.academic_level_id, resource, course_id, semester_id)
        return db.scalar(
            select(PackageResource.id).where(
                PackageResource.package_id == package.id, PackageResource.resource_id == resource.id
            ).limit(1)
        ) is not None

    if kind == "course":
        if (
            course_id is None or semester_id is None or package.semester_id is None
            or semester_id != package.semester_id
        ):
            return False
        if package.course_id is not None:
            return course_id == package.course_id and semester_id == package.semester_id
        return db.scalar(
            select(PackageCourse.id).where(
                PackageCourse.package_id == package.id, PackageCourse.course_id == course_id
            ).limit(1)
        ) is not None

    if kind == "level":
        return _matches_level(db, package.academic_level_id, resource, course_id, semester_id) and (
            package.semester_id is None or package.semester_id == semester_id
        )

    if resource is not None and resource.access_policy == "entitlement_only":
        return False

    source_semester = db.get(Semester, semester_id) if semester_id is not None else None
    expected_level = package.academic_level_id or level_id
    matches_level = _matches_level(db, expected_level, resource, course_id, semester_id)

    if kind in ("subscription", "semester"):
        if source_semester is None or package.semester_id is None or expected_level is None:
            return False
        if source_semester.id == package.semester_id:
            # Older material can lack course and level metadata for its exact term.
            return matches_level or (
                package.academic_level_id is None
                and resource is not None
                and resource.academic_level_id is None
                and course_id is None
            )
        covered_semester = db.get(Semester, package.semester_id)
        return bool(
            matches_level and covered_semester
            and covered_semester.number == source_semester.number
            and source_semester.starts_on < covered_semester.starts_on
        )

    if kind == "session" and package.academic_session_id is not None and matches_level:
        source_session_id = resource.academic_session_id if resource is not None else None
        if source_session_id is None and source_semester is not None:
            source_session_id = source_semester.academic_session_id
        source_session = db.get(AcademicSession, source_session_id) if source_session_id is not None else None
        covered_session = db.get(AcademicSession, package.academic_session_id)
        return bool(covered_session and (source_session is None or source_session.starts_on <= covered_session.starts_on))

    return False


def find_paid_entitlement(
    db: Session,
    user: User,
    *,
    resource_id: int | None,
    course_id: int | None,
    semester_id: int | None,
) -> tuple[int, datetime | None] | None:
    """Return the longest valid paid grant covering this resource or course."""
    now = datetime.now(timezone.utc)
    resource = db.get(Resource, resource_id) if resource_id is not None else None
    if resource_id is not None and resource is None:
        return None
    if resource is not None:
        course_id = resource.course_id
        semester_id = resource.semester_id

    level_id = student_level_id(db, user)
    grants = db.execute(
        select(Entitlement, AccessPackage, Subscription)
        .join(Payment, Payment.id == Entitlement.payment_id)
        .outerjoin(AccessPackage, AccessPackage.id == Entitlement.package_id)
        .outerjoin(Subscription, Subscription.id == Entitlement.subscription_id)
        .where(
            Entitlement.user_id == user.id,
            Entitlement.status == "active",
            Entitlement.granted_at <= now,
            or_(Entitlement.expires_at.is_(None), Entitlement.expires_at > now),
            Payment.user_id == user.id,
            Payment.status == "succeeded",
        )
    )
    best = None
    for grant, package, subscription in grants:
        expiry = _utc(grant.expires_at) if grant.expires_at is not None else None
        if grant.subscription_id is not None:
            if (
                subscription is None
                or subscription.user_id != user.id
                or subscription.status != "active"
                or not subscription.is_active
                or not (_utc(subscription.starts_at) <= now < _utc(subscription.ends_at))
                or (resource is not None and resource.access_policy == "entitlement_only")
            ):
                continue
            end = _utc(subscription.ends_at)
            expiry = min(expiry, end) if expiry is not None else end
        elif package is not None and package.package_type == "session":
            session = db.get(AcademicSession, package.academic_session_id) if package.academic_session_id else None
            if session is None or not (session.starts_on <= now.date() <= session.ends_on):
                continue
        elif (
            package is not None and package.package_type in ("subscription", "semester")
            and grant.resource_id is None and grant.course_id is None
        ):
            continue

        if grant.resource_id is not None:
            covered = resource_id == grant.resource_id
        elif grant.course_id is not None:
            covered = course_id == grant.course_id
            if package is not None and package.package_type == "course":
                semester = db.get(Semester, package.semester_id) if package.semester_id else None
                covered = bool(
                    covered and semester is not None
                    and semester_id == semester.id
                    and semester.starts_on <= now.date() <= semester.ends_on
                )
        else:
            covered = package is not None and package_covers_target(
                db, package, level_id=level_id, resource=resource, course_id=course_id, semester_id=semester_id
            )
        if covered:
            if expiry is None:
                return grant.id, None
            if best is None or expiry > best[1]:
                best = (grant.id, expiry)
    return best


def resource_access(db: Session, user: User | None, resource: Resource) -> AccessDecision:
    """Decide whether the reader may open the resource and when access expires."""
    if user is not None and can_preview_resources(db, user):
        return AccessDecision(True)
    if not resource_is_available(resource):
        return AccessDecision(False, reason="unavailable")
    if user is None:
        return AccessDecision(False, reason="sign_in_required")
    if resource.requires_verification and not is_verified_student(db, user):
        return AccessDecision(False, reason="verification_required")

    available_until = _utc(resource.available_until) if resource.available_until is not None else None
    if resource.access_policy == "public":
        return AccessDecision(True, available_until)

    found = find_paid_entitlement(
        db, user, resource_id=resource.id, course_id=resource.course_id, semester_id=resource.semester_id
    )
    if found is None:
        return AccessDecision(False, reason="subscription_required")
    expires_at = found[1]
    if available_until is not None:
        expires_at = min(expires_at, available_until) if expires_at is not None else available_until
    return AccessDecision(True, expires_at)


def can_download_resource(db: Session, user: User, resource: Resource) -> bool:
    return resource_access(db, user, resource).allowed


def resource_download_path(resource: Resource) -> Path:
    storage_provider = get_storage_provider()
    path = storage_provider.resolve_local_path(resource.storage_path)
    if path is None or not path.is_file():
        # Fall back to checking local private storage directory
        path = resolve_private_storage_key(resource.storage_path)
        if not path.is_file():
            raise NotFoundError("Resource file not found.")
    return path


def resource_file_download_path(file: ResourceFile) -> Path:
    storage_provider = get_storage_provider()
    path = storage_provider.resolve_local_path(file.storage_key)
    if path is None or not path.is_file():
        path = resolve_private_storage_key(file.storage_key)
        if not path.is_file():
            raise NotFoundError("Resource file not found.")
    return path


def resource_is_available(resource: Resource, now: datetime | None = None) -> bool:
    current = now or datetime.now(timezone.utc)
    if not resource.is_published:
        return False
    if resource.available_from is not None and _utc(resource.available_from) > current:
        return False
    if resource.available_until is not None and _utc(resource.available_until) <= current:
        return False
    return True


def compute_courses_material_coverage(db: Session, course_ids: list[int] | None = None) -> dict[int, dict[str, Any]]:
    """
    Computes learning material completeness and coverage for academic courses:
    - has_handout: whether a lecture handout/notes resource exists
    - has_test_pq: whether a continuous assessment test past question exists
    - has_exam_pq: whether a semester exam past question exists
    - has_solution: whether a marking guide or solution key exists
    - status: 'complete' (has all 3 core materials), 'partial' (1-2), or 'missing_all' (0)
    - missing_items: list of missing material labels
    - available_items: list of available material labels
    """
    query = select(Resource).where(Resource.is_published.is_(True))
    if course_ids is not None:
        query = query.where(Resource.course_id.in_(course_ids))
    resources = db.scalars(query).all()

    resource_types = {rt.id: rt.name.lower() for rt in db.scalars(select(ResourceType)).all()}

    resources_by_course: dict[int, list[Resource]] = {}
    for r in resources:
        if r.course_id:
            resources_by_course.setdefault(r.course_id, []).append(r)

    courses_query = select(Course)
    if course_ids is not None:
        courses_query = courses_query.where(Course.id.in_(course_ids))
    courses = db.scalars(courses_query).all()

    coverage_map: dict[int, dict[str, Any]] = {}
    for c in courses:
        c_resources = resources_by_course.get(c.id, [])
        has_handout = False
        has_test_pq = False
        has_exam_pq = False
        has_solution = False

        handouts_count = 0
        test_pqs_count = 0
        exam_pqs_count = 0
        solutions_count = 0

        for r in c_resources:
            rt_name = resource_types.get(r.resource_type_id, "") if r.resource_type_id else ""
            title_lower = (r.title or "").lower()
            desc_lower = (r.description or "").lower()
            combined = f"{rt_name} {title_lower} {desc_lower}"

            if "solution" in combined or "marking" in combined or "answer" in combined:
                has_solution = True
                solutions_count += 1
            if "test" in combined or "c.a." in combined or "continuous assessment" in combined:
                has_test_pq = True
                test_pqs_count += 1
            elif "exam" in combined or "examination" in combined:
                has_exam_pq = True
                exam_pqs_count += 1
            elif "handout" in combined or "lecture note" in combined or "syllabus" in combined or "module" in combined or "slide" in combined:
                has_handout = True
                handouts_count += 1
            else:
                if "handout" in rt_name:
                    has_handout = True
                    handouts_count += 1
                elif "test" in rt_name:
                    has_test_pq = True
                    test_pqs_count += 1
                elif "exam" in rt_name:
                    has_exam_pq = True
                    exam_pqs_count += 1

        missing = []
        if not has_handout:
            missing.append("Lecture Handout")
        if not has_test_pq:
            missing.append("Test Past Question")
        if not has_exam_pq:
            missing.append("Exam Past Question")

        available = []
        if has_handout:
            available.append("Lecture Handout")
        if has_test_pq:
            available.append("Test Past Question")
        if has_exam_pq:
            available.append("Exam Past Question")
        if has_solution:
            available.append("Solution & Marking Guide")

        available_core_count = (1 if has_handout else 0) + (1 if has_test_pq else 0) + (1 if has_exam_pq else 0)
        status = "complete" if available_core_count == 3 else ("partial" if available_core_count > 0 else "missing_all")

        coverage_map[c.id] = {
            "has_handout": has_handout,
            "has_test_pq": has_test_pq,
            "has_exam_pq": has_exam_pq,
            "has_solution": has_solution,
            "status": status,
            "missing_items": missing,
            "available_items": available,
            "available_core_count": available_core_count,
            "total_core_count": 3,
            "counts": {
                "handouts": handouts_count,
                "test_pqs": test_pqs_count,
                "exam_pqs": exam_pqs_count,
                "solutions": solutions_count,
                "total": len(c_resources),
            },
        }

    return coverage_map

