# Puffy Admin Auth Microservice (`admin-service`)

A standalone, zero-dependency Node.js microservice that protects and serves the **Puffy Admin Console** HTML/CSS/JS preview before connecting to Oracle Database.

## How Direct URL Protection Works

- Protected views (`views/login.jsp` and `views/portal.jsp`) live **outside** `public/` and **outside** `pla-frontend/`, so they can never be opened directly as static files.
- Typing `/portal`, `/admin`, `/dashboard`, `/console`, or `/views/portal.jsp` without an active server-side session cookie (`puffy_admin_sid`, `HttpOnly; SameSite=Strict`) immediately returns a `302` redirect to `/login?reason=restricted` (`Cache-Control: no-store`).
- Passwords are verified with salted `scrypt` hashes and `crypto.timingSafeEqual`, with per-IP rate limiting (5 attempts / 60s).
- Protected API routes (`/api/admin/*`) return `401` unless authenticated via cookie or `Bearer` service token.

## Running the Service

```bash
npm run admin
```

Or run `cd admin-service && node server.js`, or double-click `start-admin.bat`.

- **Login URL:** `http://127.0.0.1:4200/login`
- **Protected Portal URL:** `http://127.0.0.1:4200/portal`
- **Health Check:** `http://127.0.0.1:4200/health`

## Default Preview Admin Credentials

- **Email / Username:** `admin@puffy.local` (or `admin`)
- **Password:** `Puffy#Admin26`

Override via environment variables: `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `ADMIN_PORT`, `ADMIN_SESSION_TTL_MIN`.

## Next Step (Oracle DB Connection)

Replace the in-memory helpers in `admin-service/demo-data.js` and `ADMIN_DIRECTORY` in `config.js` with queries against the `c##puffy_admin` schema documented in `draft.txt`.
