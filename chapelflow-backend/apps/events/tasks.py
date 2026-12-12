from celery import shared_task


@shared_task
def send_due_event_reminders():
    """
    Spec Phase 7: "Event -> Reminder schedule -> Celery -> Notification.
    Never fake notification delivery." Runs periodically (see
    config/celery.py beat schedule). For every due, unsent EventReminder,
    fans out a real apps.notifications.Notification to every CONFIRMED
    registrant on that occurrence and lets the existing provider
    abstraction decide SENT vs STUBBED -- this task never marks anything
    "sent" itself beyond "a Notification was created and handed to
    deliver_notification".

    Idempotent: `sent=True` is stamped in the same pass a reminder is
    picked up, before any Notification is created, so a slow run
    overlapping with the next beat tick can't double up.
    """
    from django.db import transaction
    from django.utils import timezone

    from .models import EventReminder, EventRegistrationStatus

    due = EventReminder.objects.select_for_update(skip_locked=True).filter(
        sent=False, send_at__lte=timezone.now(),
    ).select_related("schedule", "schedule__event")

    reminders_processed = 0
    notifications_created = 0

    with transaction.atomic():
        for reminder in due:
            reminder.sent = True
            reminder.save(update_fields=["sent"])
            reminders_processed += 1

            registrations = reminder.schedule.registrations.filter(
                status=EventRegistrationStatus.CONFIRMED,
            ).select_related("member", "member__user")

            from apps.notifications.models import NotificationCategory
            from apps.notifications.preferences import queue_notification

            event = reminder.schedule.event
            for registration in registrations:
                if not registration.member.user_id:
                    continue
                notification = queue_notification(
                    recipient=registration.member.user,
                    recipient_member=registration.member,
                    category=NotificationCategory.EVENT,
                    channel=reminder.channel,
                    title=f"Reminder: {event.title}",
                    body=f"{event.title} starts at {reminder.schedule.occurrence_start:%Y-%m-%d %H:%M}.",
                    idempotency_key=f"event-reminder:{reminder.id}:{registration.member.user_id}:{reminder.channel}",
                )
                if notification:
                    notifications_created += 1

    return {"reminders_processed": reminders_processed, "notifications_created": notifications_created}


@shared_task
def notify_carol_announcement(announcement_id: str) -> dict:
    """Fan out an approved Carol announcement through members' existing preferences."""
    from django.contrib.auth import get_user_model
    from apps.notifications.models import NotificationCategory, NotificationChannel
    from apps.notifications.preferences import queue_notification
    from .models import CarolAnnouncement

    announcement = CarolAnnouncement.objects.select_related(
        "programme", "programme__event",
    ).filter(pk=announcement_id, is_published=True).first()
    if announcement is None:
        return {"created": 0, "skipped": True}

    User = get_user_model()
    recipients = User.objects.filter(
        branch_id=announcement.programme.event.branch_id,
        is_active=True,
    ).only("id")
    published_version = announcement.published_at.isoformat() if announcement.published_at else "published"
    created = 0
    for recipient in recipients.iterator(chunk_size=500):
        notification = queue_notification(
            recipient=recipient,
            category=NotificationCategory.EVENT,
            channel=NotificationChannel.IN_APP,
            title=announcement.title,
            body=announcement.body,
            href="/christmas/carol",
            idempotency_key=(
                f"carol-announcement:{announcement.id}:{published_version}:"
                f"{recipient.id}:IN_APP"
            ),
        )
        if notification:
            created += 1
    return {"created": created}
