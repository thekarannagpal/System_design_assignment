# Monthly Household Payment Reminder System

A runnable backend prototype for recurring household salaries and bills, designed with a scale-out path for one million users.

## Features
- JWT registration/login and per-user data isolation
- CRUD for monthly reminders
- Mark payment as paid and view payment history
- Dashboard summary and upcoming reminders
- PostgreSQL via Prisma
- Redis + BullMQ asynchronous notification queue
- Separate scheduler and worker processes
- Mock push-notification adapter for local testing
- Zod validation, pagination, indexes and unique constraints

## Run locally
1. Copy `.env.example` to `.env`.
2. Run `docker compose up -d postgres redis`.
3. Run `npm install`.
4. Run `npx prisma generate`.
5. Run `npx prisma db push`.
6. In separate terminals run `npm run dev`, `npm run scheduler`, and `npm run worker`.

API base URL: `http://localhost:4000`; health check: `GET /health`.

## Example API flow
Register:
```bash
curl -X POST http://localhost:4000/api/auth/register \
 -H "Content-Type: application/json" \
 -d '{"name":"Demo User","email":"demo@example.com","password":"password123","timezone":"Asia/Kolkata"}'
```
Use returned token:
```bash
curl -X POST http://localhost:4000/api/reminders \
 -H "Authorization: Bearer YOUR_TOKEN" -H "Content-Type: application/json" \
 -d '{"title":"Cook Salary","category":"STAFF_SALARY","amount":5000,"dueDay":5}'
```

## Architecture
```mermaid
flowchart TD
 U[Web / Mobile Users] --> LB[Load Balancer]
 LB --> API[Stateless Express API instances]
 API --> DB[(PostgreSQL)]
 API --> R[(Redis / BullMQ)]
 S[Scheduler process] --> DB
 S --> R
 R --> W[Horizontally scalable workers]
 W --> N[Notification provider adapter]
 W --> DB
```

## Services and rationale
- PostgreSQL: relational integrity, transactions, indexes, unique constraints.
- Redis/BullMQ: asynchronous processing, retries, concurrency control and queue visibility.
- Scheduler: batch-scans due reminders and enqueues work; no per-user cron process.
- Notification adapter: mock in development; replace with Firebase Admin SDK for production.
- Docker: repeatable local environment and independently deployable API/scheduler/worker processes.

## Scheduling approach
The scheduler polls active reminders in batches, creates uniquely keyed notification log records and enqueues advance/due jobs. BullMQ retries transient delivery errors with exponential backoff. The worker rechecks that the reminder is active before sending. The database unique constraint on `(reminderId, dueDate, notificationType)` prevents duplicate notification-log creation.

## One-million-user scaling plan
At six active reminders per user, the system may manage six million recurring reminders. Keep API instances stateless behind a load balancer; scale workers horizontally based on queue depth; batch scheduler queries over indexed `isActive,nextDueAt`; use PgBouncer/managed connection pooling; partition large payment/notification tables by time when justified; use Redis high availability; apply per-user rate limits; monitor queue lag, retries, DB latency and provider failures. Load-test with realistic distributions before claiming a capacity number.

## Important prototype limitations
- This is a backend prototype, not a verified production deployment or a load-tested million-user system.
- Notification delivery is mocked by default. Configure Firebase Admin credentials and replace the adapter before production.
- For production-grade timezone/DST behavior, use a timezone-aware library and test local wall-clock times.
- For high-volume production scheduling, use a durable database outbox pattern so database writes and queue publication cannot diverge after a crash.
- Add refresh-token/session revocation, password reset, audit events, provider rate limiting and operational dashboards before production.

## Test manually
1. Register a user and copy the JWT.
2. Create a reminder.
3. List and update reminders.
4. Mark a reminder paid.
5. Start scheduler and worker; use a reminder with a due date in the scheduler's scan window to observe mock notification logs.
