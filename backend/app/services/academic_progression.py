from app.models.academic import AcademicLevel


def next_academic_level(
    current_level_id: int, ordered_levels: list[AcademicLevel]
) -> AcademicLevel | None:
    current_index = next(
        (index for index, level in enumerate(ordered_levels) if level.id == current_level_id),
        None,
    )
    if current_index is None or current_index + 1 >= len(ordered_levels):
        return None
    return ordered_levels[current_index + 1]
