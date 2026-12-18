# SmartQ API endpoints

Base URL: `http://localhost:5000/api`. Private routes require `Authorization: Bearer <JWT>`. Responses use `{ "success": boolean, "data": ..., "message"?: string }`; validation failures may include an `errors` array.

## Authentication

| Method and path | Access | Notes |
|---|---|---|
| `POST /auth/register` | Public | Create a customer or organization-admin account. Phone is optional unless `OTP_REQUIRED=true`; a verified registration token can be supplied as `registrationToken`. |
| `POST /auth/login` | Public | Email and password sign-in remains available. |
| `POST /auth/otp/request` | Public, rate-limited | Body includes `purpose` (`login` or `register`), `channel` (`phone` or `email`), and the matching destination. Registration also requires `name` and `email`. |
| `POST /auth/otp/verify` | Public, rate-limited | Body includes `purpose`, `channel`, destination, and six-digit `code`. Registration returns a short-lived registration token; login returns a JWT. |
| `GET /auth/me` | Authenticated | Return the current user profile. |

OTP codes expire after ten minutes and are limited to five verification attempts. OTP verification records store a code hash, not the clear-text code. Development returns a demo code for presentation; production does not.

## Organizations and services

| Method and path | Access | Notes |
|---|---|---|
| `GET /organizations?search=&category=&page=&limit=` | Public | Browse approved organizations. Result includes `isOpen`, current waiting count, estimated wait, and pagination metadata. |
| `GET /organizations/:id/public` | Public | Approved organization details without owner/private data. |
| `POST /organizations/register` | Customer / Organization Admin | Submit an organization for approval. |
| `GET /organizations/admin/all` | Super Admin | List organizations for review. |
| `PATCH /organizations/:id/status` | Super Admin | Set `approved`, `rejected`, `suspended`, or `pending`; optional `reason` is written to the audit log. |
| `POST /organizations/:id/branches` | Organization Admin / Super Admin | Add a branch; organization admins are limited to their organization. |
| `POST /organizations/:id/departments` | Organization Admin / Super Admin | Add a department; changes are audited. |
| `GET /organizations/:id/staff?page=&limit=` | Organization Admin / Super Admin | List staff in the organization. |
| `POST /organizations/:id/staff` | Organization Admin / Super Admin | Create staff assigned to a branch. |
| `PATCH /organizations/:id/staff/:staffId` | Organization Admin / Super Admin | Set `{ "isActive": boolean }`; changes are audited. |
| `GET /organizations/:id` | Organization Admin / Staff / Super Admin | Private organization-management details. |
| `GET /services?organization=&branch=&page=&limit=` | Public | List active services belonging to approved organizations. |
| `POST /services` | Organization Admin / Super Admin | Create a live-queue or appointment service. |
| `GET /services/:serviceId/venue-qr` | Organization Admin / Super Admin | Return a PNG data URL and public organization-service URL. |

## Queues, appointments, and check-in

| Method and path | Access | Notes |
|---|---|---|
| `POST /queues/:serviceId/join` | Customer | Join an active live service; a customer may only have one active daily token per service. |
| `GET /queues/:serviceId?date=YYYY-MM-DD` | Authenticated | View the service queue. Staff/admin results include customer names; customer results do not. |
| `GET /queues/customer/tokens?page=&limit=` | Customer | List the caller's tokens with live position and estimated wait. |
| `PATCH /queues/tokens/:id` | Staff / Organization Admin / Super Admin | `action`: `call`, `recall`, `start`, `complete`, `skip`, `no_show`, or `cancel`. |
| `POST /queues/:serviceId/simulate` | Organization Admin / Super Admin | Create 1–20 demo tokens from available customer accounts and advance the queue state. |
| `GET /appointments/availability?serviceId=&date=YYYY-MM-DD` | Public | Return appointment slots with remaining capacity. |
| `POST /appointments/book` | Customer | Body: `{ serviceId, date, startTime, endTime }`; capacity reservation is atomic. |
| `GET /appointments/mine?page=&limit=` | Customer | List the caller's appointments. |
| `GET /appointments/organization?date=&status=&page=&limit=` | Staff / Organization Admin / Super Admin | List appointments within the caller's organization/branch; super admins can pass `organization`. |
| `PATCH /appointments/:id` | Owner or authorized staff | `action`: `cancel`, `reschedule`, `check_in`, `complete`, or `no_show`. Rescheduling also needs `date`, `startTime`, and `endTime`. |
| `POST /checkins/scan` | Staff / Organization Admin / Super Admin | Body: `{ "code": "SMARTQ|QUEUE|<id>" }` or `SMARTQ|APPOINTMENT|<id>`. |

Queue and appointment changes broadcast scoped Socket.IO events. Authenticated sockets may subscribe to authorized service rooms; each connection also receives the user's own `notification:new` events.

## Notifications and reports

| Method and path | Access | Notes |
|---|---|---|
| `GET /notifications/mine?page=&limit=` | Authenticated | List notifications, unread count, and pagination metadata. |
| `PATCH /notifications/:id/read` | Notification owner | Mark a notification read. |
| `GET /reports/organization` | Organization Admin / Staff | Existing organization summary report. |
| `GET /reports/super-admin` | Super Admin | Existing platform summary report. |
| `GET /reports/organization/analytics?from=&to=` | Organization Admin / Staff | Aggregation analytics for the caller's organization. Dates use `YYYY-MM-DD`; defaults to the past 30 days. |
| `GET /reports/organization/analytics.csv?from=&to=` | Organization Admin / Staff | CSV export for the same date-filtered analytics. |
| `GET /reports/super-admin/analytics?from=&to=` | Super Admin | Platform analytics, including organization status and weekly growth. |
| `GET /reports/super-admin/analytics.csv?from=&to=` | Super Admin | Platform analytics CSV export. |
| `GET /reports/audit?from=&to=&action=&entityType=&organization=&page=&limit=` | Super Admin | Filtered audit events with pagination. |

Analytics use MongoDB aggregation operators including `$match`, `$group`, `$lookup`, `$project`, `$sort`, and `$dateTrunc`. They report completed tokens per day, peak hours, average wait and service time, no-show rate, busiest services, queue/appointment volume, staff performance, and organization growth.

## Operational limits and errors

- Authentication and API requests have express-rate-limit protection; OTP routes have an additional limit.
- List endpoints return the existing `data` array and add a `pagination` object without changing the existing payload shape.
- Invalid input returns HTTP 400; role failures return 403; missing resources return 404; capacity/duplicate conflicts return 409.
- Provider errors are returned through the common API error middleware. Do not configure production secrets in client-side environment variables.
