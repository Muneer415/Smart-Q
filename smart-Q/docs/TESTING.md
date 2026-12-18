# Testing SmartQ

## Prerequisites

- Node.js 20.19 or newer.
- MongoDB 5.0 or newer reachable through `MONGO_URI`; analytics use `$dateTrunc`.
- Dependencies installed with `npm install` in both `client` and `server`.

## Commands

```powershell
cd D:\smart-Q\client
npm run build
npm run lint

cd D:\smart-Q\server
npm test
```

Server tests read `server/.env` when present. If `MONGO_URI` is unset, tests use `mongodb://127.0.0.1:27017/smartq` as a connection source, then connect to a unique database named `smartq_test_<pid>_<timestamp>`. Teardown drops only that temporary test database.

## Current integration coverage

- JWT-authenticated Socket.IO subscriptions and organization/branch isolation.
- Password-based registration and login remain backward compatible.
- Public registration cannot grant staff or super-admin roles.
- Staff provisioning and activation/deactivation are organization-scoped.
- Daily queue token ordering and uniqueness, duplicate prevention, one active call, QR check-in, and crowd-simulation role protection.
- Appointment capacity enforcement under concurrent requests, cancellation capacity release, and QR check-in.
- Notification privacy and read state.
- OTP phone registration, phone login, email login, one-time codes, demo-code behavior, and role-protected analytics.
- Date-filtered aggregation response shape, invalid date rejection, super-admin platform metrics, and CSV response content.

## Demo checklist

1. Copy `server/.env.example` to `server/.env`; set a long `JWT_SECRET` and a valid `MONGO_URI`.
2. Run `npm run seed` in `server`. It is repeatable and preserves existing passwords and unrelated records.
3. Start the server and client using the commands in [README.md](../README.md).
4. Sign in from the login page's one-click demo panel.
5. Test customer queue joining and live token updates; test staff call/start/complete; check a QR using the camera or manual scanner.
6. Book an appointment, inspect its remaining slot capacity, and test cancel/reschedule.
7. Open organization/super-admin analytics and export CSV. Seed data spans approximately 30 prior days.
8. For production OTP, configure Twilio and SMTP/Ethereal values in `server/.env`; never use development demo OTPs in production.

## Known environment considerations

- Integration tests require MongoDB and an available loopback connection.
- Browser camera scanning requires HTTPS or localhost and explicit camera permission.
- Email/SMS delivery requires provider credentials. Development demo codes are deliberately visible for classroom presentation.
- Appointment scheduling currently interprets date/time values in the configured `APP_TIMEZONE`; a per-organization timezone selector is outside the current model.
