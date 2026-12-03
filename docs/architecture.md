# Architecture Notes

The system is a modular monolith split into separately runnable API, scheduler and worker processes. API instances are stateless. PostgreSQL is the source of truth. Redis/BullMQ is the asynchronous work transport.

## Scheduling lifecycle
1. Reminder stores due day, timezone and nextDueAt.
2. Scheduler periodically batch-queries active reminders near their due window.
3. It inserts a unique notification-log row and enqueues a job.
4. Worker rechecks reminder state, sends via provider adapter and updates the log.
5. Scheduler advances nextDueAt after the due occurrence.

For stronger production durability, use a transactional outbox table and a dispatcher to publish jobs after commit.
