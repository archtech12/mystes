"""Date range utilities for period-based report filtering."""

from datetime import UTC, date, datetime, timedelta


def date_range_for_period(
    period: str,
    from_date: str | None = None,
    to_date: str | None = None,
) -> tuple[datetime, datetime]:
    """Return (start_dt, end_dt) in UTC for the requested period.

    period: "today" | "yesterday" | "week" | "month" | "custom"
    from_date / to_date: ISO date strings (YYYY-MM-DD), required when period == "custom".
    """
    today = date.today()

    if period == "yesterday":
        d = today - timedelta(days=1)
        start = datetime(d.year, d.month, d.day, tzinfo=UTC)
        end = datetime(d.year, d.month, d.day, 23, 59, 59, 999999, tzinfo=UTC)

    elif period == "week":
        # Monday of current ISO week
        monday = today - timedelta(days=today.weekday())
        start = datetime(monday.year, monday.month, monday.day, tzinfo=UTC)
        end = datetime(today.year, today.month, today.day, 23, 59, 59, 999999, tzinfo=UTC)

    elif period == "month":
        start = datetime(today.year, today.month, 1, tzinfo=UTC)
        end = datetime(today.year, today.month, today.day, 23, 59, 59, 999999, tzinfo=UTC)

    elif period == "custom":
        try:
            start_d = date.fromisoformat(from_date or today.isoformat())
            end_d = date.fromisoformat(to_date or today.isoformat())
        except ValueError as err:
            raise ValueError(f"Invalid date format: {err}") from err
        start = datetime(start_d.year, start_d.month, start_d.day, tzinfo=UTC)
        end = datetime(end_d.year, end_d.month, end_d.day, 23, 59, 59, 999999, tzinfo=UTC)

    else:
        # Default: today
        start = datetime(today.year, today.month, today.day, tzinfo=UTC)
        end = datetime(today.year, today.month, today.day, 23, 59, 59, 999999, tzinfo=UTC)

    if end < start:
        end = start.replace(hour=23, minute=59, second=59, microsecond=999999)

    return start, end
