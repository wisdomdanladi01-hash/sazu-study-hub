from app.core.security import create_access_token
from app.models.academic import Course
from app.models.resource import Resource
from app.models.user import Role, User


def create_resource_admin(db_session):
    role = Role(name="admin", description="Resource administrator")
    db_session.add(role)
    db_session.flush()
    admin = User(
        email="video-admin@example.com",
        full_name="Video Administrator",
        password_hash="unused-password-hash",
        role_id=role.id,
        is_active=True,
    )
    db_session.add(admin)
    db_session.commit()
    return create_access_token(admin.id)


def test_admin_can_add_course_video_without_upload_and_students_use_video_page(client, db_session):
    token = create_resource_admin(db_session)
    course = Course(code="CSC 101", title="Introduction to Computing")
    db_session.add(course)
    db_session.commit()

    response = client.post(
        "/api/v1/admin/resources",
        headers={"Authorization": f"Bearer {token}"},
        data={
            "title": "Introduction to algorithms",
            "course_id": str(course.id),
            "video_url": "https://youtu.be/abcdefghijk",
            "is_published": "true",
            "access_policy": "public",
            "requires_verification": "false",
        },
    )

    assert response.status_code == 201, response.text
    result = response.json()
    assert result["course_id"] == course.id
    assert result["video_url"] == "https://www.youtube.com/watch?v=abcdefghijk"
    assert result["mime_type"] == "video/youtube"
    assert result["file_size_bytes"] == 0
    update_response = client.patch(
        f"/api/v1/admin/resources/{result['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"video_url": "https://www.youtube.com/shorts/lmnopqrstuv"},
    )
    assert update_response.status_code == 200, update_response.text
    assert update_response.json()["video_url"] == "https://www.youtube.com/watch?v=lmnopqrstuv"

    resource = db_session.get(Resource, result["id"])
    assert resource is not None
    assert resource.storage_path == ""
    student = User(
        email="video-student@example.com",
        full_name="Video Student",
        password_hash="unused-password-hash",
        is_active=True,
    )
    db_session.add(student)
    db_session.commit()

    viewer_response = client.get(
        f"/api/v1/resources/{result['id']}/viewer",
        headers={"Authorization": f"Bearer {create_access_token(student.id)}"},
    )
    assert viewer_response.status_code == 409

    delete_response = client.delete(
        f"/api/v1/admin/resources/{result['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert delete_response.status_code == 204


def test_admin_video_link_must_be_https_youtube_url(client, db_session):
    token = create_resource_admin(db_session)
    course = Course(code="MTH 101", title="Foundations of Mathematics")
    db_session.add(course)
    db_session.commit()

    response = client.post(
        "/api/v1/admin/resources",
        headers={"Authorization": f"Bearer {token}"},
        data={
            "title": "Unsafe link",
            "course_id": str(course.id),
            "video_url": "https://youtube.com.attacker.invalid/watch?v=abcdefghijk",
        },
    )

    assert response.status_code == 422
