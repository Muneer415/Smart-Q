# SmartQ Milestone 1 - Planning

## Problem statement
Physical waiting lines and disconnected booking processes create uncertainty for customers and inefficient workload management for service organizations. SmartQ provides one digital workflow for queue joining, appointment booking, staff operations, organization approval, real-time notifications, and reporting.

## Objectives
- Replace physical waiting lines with remote digital queue tokens.
- Support role-specific workflows for customers, staff, organization administrators, and super administrators.
- Provide secure phone-aware registration, JWT authentication, authorization, and organization isolation.
- Enable live queue updates and QR check-in.
- Provide appointment capacity controls, cancellation, rescheduling, and reporting.
- Deliver a responsive, demonstrable full-stack implementation.

## Proposed solution
Use a React/Vite client and Express/MongoDB API. Mongoose models represent organizations and their branches/departments, services, queue tokens, appointments, users, notifications, and audit logs. Socket.IO broadcasts queue changes. QR payloads are generated for queue tokens and appointments.

## Functional requirements
- Customer phone/email registration and login.
- Organization discovery and registration with approval workflow.
- Branch, department, service, staff, and role management.
- Live queue joining, duplicate prevention, calling, recall, start, completion, skip, no-show, and cancellation.
- Appointment availability, capacity enforcement, booking, rescheduling, cancellation, QR check-in, completion, and no-show.
- Role dashboards, notifications, reports, and audit records.

## Non-functional requirements
- Responsive web UI.
- Password hashing and JWT-protected APIs.
- Role authorization and organization-scoped data.
- Helmet, CORS, request size limits, authentication rate limiting, and secure error responses.
- Indexed MongoDB queries and atomic queue-token numbering where MongoDB supports the application workload.
- Configurable SMTP/SMS adapters are available; production use requires valid provider credentials and delivery-domain setup.

## Roles and permissions
- Customer: browse, join queues, book appointments, track statuses, cancel/reschedule, and receive QR codes.
- Staff: view queues, call, recall, start, complete, skip, and mark no-shows.
- Organization Admin: register/manage organization data, branches, departments, and services, and view reports.
- Super Admin: approve/reject/suspend organizations and monitor platform statistics and audit activity.

## Scope
Included: password and optional phone/email OTP authentication, seeded roles, organization approval, live queue operations, appointment booking/cancellation/rescheduling, QR payloads and check-in, real-time Socket.IO updates, role-specific client routes, in-app notifications and reminders, aggregation analytics, audit logs, and demo reports.

Optional provider integrations: Twilio SMS and SMTP/Ethereal email are configured through environment variables. Production hosting, payment processing, image uploads, and fine-grained custom staff permissions remain outside the current demo scope.

The demo seed is repeatable and supplies three approved providers (clinic, bank, salon), four staff accounts, twenty customers, both service booking modes, and approximately 30 days of historical queue and appointment records. Existing user passwords and unrelated records are preserved.

## Architecture
`React/Vite` -> `Axios/Socket.IO` -> `Express REST API` -> `Mongoose` -> `MongoDB`

Supporting backend modules: `config`, `models`, `controllers`, `routes`, `middleware`, `sockets`, `utils`, `services`, and `jobs`. A socket server runs beside Express over the same HTTP server.

## Recommended folder structure
```text
client/src/
  components/
  context/
  layouts/
  pages/
  services/
server/
  config/
  controllers/
  middleware/
  models/
  routes/
  services/
  sockets/
  utils/
```

## MongoDB collection design
- `users`: identity, password hash, role, organization, branch, and activity state.
- `organizations`: approval state, owner, and embedded branches/departments.
- `services`: organization/branch/department, booking mode, capacity, operating schedule, and slots.
- `queuetokens`: daily token number, customer, status timeline, and QR payload.
- `appointments`: date/time slot, customer, status, and QR payload.
- `slotcapacities`: atomic reservation count for each service/date/time slot.
- `dailyqueuesequences`: atomic daily token-number sequence per service.
- `notifications`: per-user queue/appointment/system messages.
- `qrcheckins`: staff actor, organization/branch, scanned queue token or appointment, and scan time.
- `auditlogs`: actor, organization, action, and entity metadata.

Queue token numbers and appointment capacity use dedicated atomic counter documents so concurrent requests cannot allocate duplicates or overbook configured slots.

## Three-week roadmap
### Week 1
- Confirm requirements and role permissions.
- Create SRS, architecture, UI flows, MongoDB schemas, and API contract.
- Complete authentication and organization foundations.

### Week 2
- Implement branch, department, service, queue, appointment, QR, and notification modules.
- Build role dashboards and API integration.
- Add Socket.IO updates and reporting aggregation.

### Week 3
- Completed: test queue and appointment edge cases, role permissions, responsive UI, repeatable historical seed data, README, API documentation, and testing notes.
- Before submission: capture genuine screenshots from the running demo and add them under `docs/screenshots/`.
