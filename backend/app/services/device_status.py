"""Device presence, WhatsApp style: a device is online only while its agent is actually heartbeating.

`Device.status` is only ever set to a live value by a heartbeat; nothing flips it back when the app closes or the
machine loses power. The Celery task `device_health.mark_stale_devices_offline` does that on a schedule, but it is not
running in every setup (for example local development), which left devices that were last seen weeks ago showing as
Online. So readers must not trust the stored status alone: this module derives the status from the last heartbeat.
"""
from datetime import UTC, datetime, timedelta

from sqlalchemy import and_, or_

from app.core.config import settings
from app.models.devices import Device, DeviceStatus

# Statuses a heartbeat can set. Anything else (offline, decommissioned) is final until the next heartbeat.
LIVE_STATUSES = (DeviceStatus.ONLINE, DeviceStatus.IDLE, DeviceStatus.LOCKED, DeviceStatus.SLEEPING)


def heartbeat_cutoff(now: datetime | None = None) -> datetime:
    return (now or datetime.now(UTC)) - timedelta(seconds=settings.DEVICE_OFFLINE_AFTER_SECONDS)


def effective_status(device, now: datetime | None = None) -> DeviceStatus:
    """The status to show: a live status counts only if the last heartbeat is recent."""
    if device.status not in LIVE_STATUSES:
        return device.status
    beat = device.last_heartbeat_at or device.last_seen_at
    if beat is None:
        return DeviceStatus.OFFLINE
    if beat.tzinfo is None:
        beat = beat.replace(tzinfo=UTC)
    return device.status if beat >= heartbeat_cutoff(now) else DeviceStatus.OFFLINE


def live_clause(now: datetime | None = None):
    """SQL: devices that are really online right now."""
    return and_(Device.status.in_(LIVE_STATUSES), Device.last_heartbeat_at >= heartbeat_cutoff(now))


def status_clause(status: DeviceStatus, now: datetime | None = None):
    """SQL for `?status=` filters, consistent with effective_status."""
    cutoff = heartbeat_cutoff(now)
    if status == DeviceStatus.OFFLINE:
        return or_(Device.status == DeviceStatus.OFFLINE,
                   and_(Device.status.in_(LIVE_STATUSES), or_(Device.last_heartbeat_at.is_(None), Device.last_heartbeat_at < cutoff)))
    if status in LIVE_STATUSES:
        return and_(Device.status == status, Device.last_heartbeat_at >= cutoff)
    return Device.status == status
