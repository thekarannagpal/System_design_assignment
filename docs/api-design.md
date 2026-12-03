# API Design

All private endpoints require `Authorization: Bearer <JWT>`.

| Method | Path | Description |
|---|---|---|
| POST | /api/auth/register | Register |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Current user |
| POST | /api/reminders | Create reminder |
| GET | /api/reminders | Paginated reminders |
| GET | /api/reminders/:id | Get reminder |
| PUT | /api/reminders/:id | Update reminder |
| DELETE | /api/reminders/:id | Delete reminder |
| PATCH | /api/reminders/:id/status | Activate/deactivate |
| POST | /api/reminders/:id/mark-paid | Mark paid |
| GET | /api/payments/history | Payment history |
| GET | /api/payments/upcoming | Upcoming reminders |
| GET | /api/dashboard/summary | Dashboard summary |

Validation errors return 400, unauthenticated requests 401, missing resources 404, uniqueness conflicts 409, and unexpected errors 500.
