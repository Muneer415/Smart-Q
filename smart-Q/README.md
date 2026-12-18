# SmartQ

SmartQ is a MERN queue and appointment platform for clinics, banks, salons, and public-service offices. Customers can join live queues or book time slots, while staff and administrators manage operations and review analytics. Queue changes and unread notifications are delivered in real time with Socket.IO.

## Screenshots

The repository does not include captured screenshots. To keep the project documentation authentic, capture the running demo and save the images in `docs/screenshots/`; use these views to cover the main customer and staff journeys:

| Suggested view | Recommended file |
|---|---|
| Landing page and organization browse filters | `docs/screenshots/landing-and-browse.png` |
| Customer home and live token progress | `docs/screenshots/customer-queue.png` |
| Staff console with now-serving and waiting list | `docs/screenshots/staff-console.png` |
| Analytics charts and super-admin organization actions | `docs/screenshots/analytics-and-admin.png` |

After adding captures, embed them here with relative Markdown image links. Screenshots are intentionally not fabricated or generated from mockups.

## Features

- Role-specific routes and dashboards for Customer, Staff, Organization Admin, and Super Admin.
- Responsive layouts, Inter typography, SmartQ SVG identity, dark/light theme toggle, mobile customer navigation, loading skeletons, empty states, and toast notifications.
- Public organization search and category filters; approved services support live queues or capacity-limited appointments.
- Authenticated queue operations, atomic daily token numbering, QR check-in, Socket.IO queue updates, turn-near notifications, and rolling service-time estimates.
- Appointment availability, booking, cancellation/rescheduling, QR check-in, in-app reminders, and an optional scheduled email reminder.
- QR camera scanner with manual entry fallback; QR token and appointment slips can be downloaded or printed to PDF.
- Service venue QR posters for customer-facing join pages.
- Super-admin approvals and filtered audit logs; organization branch, department, service, and staff management.
- MongoDB aggregation analytics with date filters, CSV exports, charts, wait/service durations, no-show rate, service ranking, staff performance, and platform growth.
- Optional phone/email OTP flows. Development prints a demo OTP in the server console and exposes it in a UI toast. Production SMS/email delivery uses configured provider credentials.
- Idempotent demo seed with three approved providers, four staff, twenty customers, both service modes, and about 30 days of historical data.

## Architecture

```mermaid
flowchart LR
  Customer[Customer / Staff / Admin] --> Client[React 18 + Vite + Tailwind]
  Client -->|REST + JWT| API[Express API]
  Client <-->|Socket.IO| API
  API --> Models[Mongoose models]
  Models --> DB[(MongoDB local or Atlas)]
  API --> Providers[Twilio SMS / SMTP or Ethereal]
  API --> Jobs[node-cron reminders]
```

### Data model

```mermaid
erDiagram
  USER ||--o{ ORGANIZATION : owns
  ORGANIZATION ||--o{ SERVICE : offers
  ORGANIZATION ||--o{ QUEUE_TOKEN : issues
  ORGANIZATION ||--o{ APPOINTMENT : hosts
  SERVICE ||--o{ QUEUE_TOKEN : serves
  SERVICE ||--o{ APPOINTMENT : accepts
  USER ||--o{ QUEUE_TOKEN : joins
  USER ||--o{ APPOINTMENT : books
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_LOG : performs
  USER ||--o{ QR_CHECK_IN : scans
  QUEUE_TOKEN ||--o| QR_CHECK_IN : checks_in
  APPOINTMENT ||--o| QR_CHECK_IN : checks_in
  SERVICE ||--o{ SLOT_CAPACITY : tracks
  SERVICE ||--o{ DAILY_QUEUE_SEQUENCE : numbers

  USER {
    ObjectId _id
    string name
    string email
    string phone
    string role
    ObjectId organization
    ObjectId branch
  }
  ORGANIZATION {
    ObjectId _id
    string name
    string category
    string status
    ObjectId owner
    array branches
    array departments
  }
  SERVICE {
    ObjectId _id
    ObjectId organization
    string bookingMode
    number averageDuration
    array slots
  }
  QUEUE_TOKEN {
    ObjectId _id
    ObjectId service
    ObjectId customer
    ObjectId handledBy
    number tokenNumber
    string date
    string status
  }
  APPOINTMENT {
    ObjectId _id
    ObjectId service
    ObjectId customer
    string date
    string startTime
    string status
  }
  SLOT_CAPACITY {
    ObjectId _id
    ObjectId service
    string date
    string startTime
    number booked
  }
  DAILY_QUEUE_SEQUENCE {
    ObjectId _id
    ObjectId service
    string date
    number value
  }
  NOTIFICATION {
    ObjectId _id
    ObjectId user
    string title
    boolean read
  }
  QR_CHECK_IN {
    ObjectId _id
    ObjectId staff
    ObjectId queueToken
    ObjectId appointment
    date scannedAt
  }
  AUDIT_LOG {
    ObjectId _id
    ObjectId actor
    ObjectId organization
    string action
    object metadata
  }
  OTP_VERIFICATION {
    ObjectId _id
    string destination
    string channel
    string purpose
    date expiresAt
  }
```

## Role flows

| Role | Main workflows |
|---|---|
| Customer | Browse providers, join a live queue, track token position and estimated wait, book/cancel/reschedule appointments, receive notifications, download QR slips. |
| Staff | Counter console, call/start/complete/recall/no-show, view appointments, scan QR codes or enter them manually. |
| Organization Admin | Overview, manage branches/departments/services/staff, download venue QR posters, simulate a queue for the demo, view analytics. |
| Super Admin | Platform metrics, organization approval/rejection/suspension with reason, audit log filters, platform analytics and crowd simulation. |

## API overview

All API routes are prefixed with `/api`. Private endpoints require `Authorization: Bearer <JWT>`.

| Area | Routes |
|---|---|
| Authentication | `POST /auth/register`, `POST /auth/login`, `POST /auth/otp/request`, `POST /auth/otp/verify`, `GET /auth/me` |
| Organizations | `GET /organizations`, `GET /organizations/:id/public`, `POST /organizations/register`, `GET /organizations/admin/all`, `PATCH /organizations/:id/status`, `POST /organizations/:id/branches`, `POST /organizations/:id/departments`, `GET/POST /organizations/:id/staff`, `PATCH /organizations/:id/staff/:staffId` |
| Services | `GET /services`, `POST /services`, `GET /services/:serviceId/venue-qr` |
| Queues | `POST /queues/:serviceId/join`, `GET /queues/:serviceId`, `GET /queues/customer/tokens`, `PATCH /queues/tokens/:id`, `POST /queues/:serviceId/simulate` |
| Appointments | `GET /appointments/availability`, `POST /appointments/book`, `GET /appointments/mine`, `GET /appointments/organization`, `PATCH /appointments/:id` |
| Check-in | `POST /checkins/scan` |
| Notifications | `GET /notifications/mine`, `PATCH /notifications/:id/read` |
| Reports | `GET /reports/organization`, `GET /reports/super-admin`, `GET /reports/organization/analytics`, `GET /reports/organization/analytics.csv`, `GET /reports/super-admin/analytics`, `GET /reports/super-admin/analytics.csv`, `GET /reports/audit` |

See [docs/API_ENDPOINTS.md](./docs/API_ENDPOINTS.md) for access rules, request details, date filters, and response behavior.

## Setup

Requirements: Node.js 20.19+ and MongoDB 5.0+ (MongoDB Atlas is supported). The analytics aggregation uses `$dateTrunc`.

1. Configure MongoDB and the server:

   ```powershell
   cd D:\smart-Q\server
   Copy-Item .env.example .env
   # Set MONGO_URI and replace JWT_SECRET with a long random secret.
   npm install
   npm run seed
   npm run dev
   ```

2. In a second terminal, start the client:

   ```powershell
   cd D:\smart-Q\client
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

3. Open `http://localhost:5173`.

For Atlas, set `MONGO_URI` in `server/.env` to the Atlas connection URI. Set `CLIENT_URL` to the client origin when using a non-default host or port.

## Demo accounts

The login page has a one-click demo panel. The seed prints all demo emails to the server console.

| Role | Email |
|---|---|
| Super Admin | `admin@smartq.local` |
| Organization Admins | `admin@citycare.local`, `admin@meridian.local`, `admin@bloom.local` |
| Staff | `staff@citycare.local`, `staff2@citycare.local`, `staff@meridian.local`, `staff@bloom.local` |
| Customer | `customer@smartq.local` (also `customer01@smartq.local` through `customer19@smartq.local`) |

Newly created demo accounts use `Password123`. The seed intentionally preserves existing user passwords; if an account predates this seed, use its existing password or create a fresh demo database.

## OTP and email configuration

OTP is optional to preserve existing password-based API clients. Set `OTP_REQUIRED=true` to require phone verification during registration. Phone OTP login is available from the login form; email OTP is also available for accounts with configured email delivery.

- Development: without a provider, OTPs are printed to the server console and shown in a demo toast. Do not expose this mode in production.
- SMS production: configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`.
- Email: configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `EMAIL_FROM`; for local previews, set `EMAIL_ETHEREAL=true`.
- Appointment reminders run every five minutes and create in-app notifications. Email delivery is attempted when configured. Appointment times are interpreted in `APP_TIMEZONE` (UTC by default).

## Tests and quality checks

```powershell
cd D:\smart-Q\client
npm run build
npm run lint

cd D:\smart-Q\server
npm test
```

Backend integration tests use a unique temporary MongoDB database and drop only that test database. They cover role authorization, queue numbering/order, concurrent appointment capacity, QR check-in, notification access, OTP flows, and analytics authorization/CSV output. More details are in [docs/TESTING.md](./docs/TESTING.md).
