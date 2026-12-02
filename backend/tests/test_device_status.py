"""Device presence: a device is Online only while it is actually heartbeating (WhatsApp style).

Bug: `Device.status` was only flipped to OFFLINE by a Celery beat task. Where that task is not running (local dev, a
stopped worker) devices last seen weeks ago kept showing "Online". Readers now derive the status from the last heartbeat.

Run:  cd backend && pytest tests/test_device_status.py -v
"""
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from sqlalchemy.dialects import postgresql

from app.core.config import settings
from app.models.devices import DeviceStatus
from app.services.device_status import effective_status, live_clause, status_clause

NOW = datetime(2026, 12, 2, 6, 0, tzinfo=UTC)
LIMIT = settings.DEVICE_OFFLINE_AFTER_SECONDS


def dev(status, beat_ago=None, seen_ago=None):
    return SimpleNamespace(
        status=status,
        last_heartbeat_at=None if beat_ago is None else NOW - timedelta(seconds=beat_ago),
        last_seen_at=None if seen_ago is None else NOW - timedelta(seconds=seen_ago),
    )


def test_recent_heartbeat_stays_online():
    assert effective_status(dev(DeviceStatus.ONLINE, beat_ago=30), NOW) == DeviceStatus.ONLINE
    assert effective_status(dev(DeviceStatus.ONLINE, beat_ago=LIMIT - 1), NOW) == DeviceStatus.ONLINE


def test_stale_heartbeat_shows_offline_even_though_row_says_online():
    d = dev(DeviceStatus.ONLINE, beat_ago=18 * 86400)
    assert effective_status(d, NOW) == DeviceStatus.OFFLINE
    assert effective_status(dev(DeviceStatus.ONLINE, beat_ago=LIMIT + 1), NOW) == DeviceStatus.OFFLINE


def test_other_live_statuses_also_expire_but_keep_their_name_while_fresh():
    for s in (DeviceStatus.IDLE, DeviceStatus.LOCKED, DeviceStatus.SLEEPING):
        assert effective_status(dev(s, beat_ago=10), NOW) == s
        assert effective_status(dev(s, beat_ago=LIMIT + 60), NOW) == DeviceStatus.OFFLINE


def test_never_heartbeated_is_offline_unless_just_seen():
    assert effective_status(dev(DeviceStatus.ONLINE), NOW) == DeviceStatus.OFFLINE
    assert effective_status(dev(DeviceStatus.ONLINE, seen_ago=5), NOW) == DeviceStatus.ONLINE  # falls back to last_seen_at


def test_final_statuses_are_left_alone():
    assert effective_status(dev(DeviceStatus.OFFLINE, beat_ago=1), NOW) == DeviceStatus.OFFLINE
    assert effective_status(dev(DeviceStatus.DECOMMISSIONED, beat_ago=1), NOW) == DeviceStatus.DECOMMISSIONED


def test_naive_timestamps_are_treated_as_utc():
    d = SimpleNamespace(status=DeviceStatus.ONLINE, last_heartbeat_at=(NOW - timedelta(seconds=10)).replace(tzinfo=None), last_seen_at=None)
    assert effective_status(d, NOW) == DeviceStatus.ONLINE


def sql(clause):
    return str(clause.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": False}))


def test_sql_filters_use_the_heartbeat_cutoff():
    assert "last_heartbeat_at >=" in sql(live_clause(NOW))
    assert "last_heartbeat_at >=" in sql(status_clause(DeviceStatus.ONLINE, NOW))
    off = sql(status_clause(DeviceStatus.OFFLINE, NOW))
    assert "last_heartbeat_at <" in off and "IS NULL" in off
    assert "last_heartbeat_at" not in sql(status_clause(DeviceStatus.DECOMMISSIONED, NOW))
