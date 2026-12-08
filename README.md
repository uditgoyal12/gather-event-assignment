# Gather | Event Management & Registration Platform

Gather lets organizations create and publish event pages, collect free registrations, and manage participant lists. It was built for the Addon Shareware hiring assignment.

[Live app](https://gather-event-assignment.vercel.app) · [Demo event](https://gather-event-assignment.vercel.app/event/studio-north-makers-meetup)

### Demo video

[Watch the 3:14 Gather walkthrough on YouTube](https://youtu.be/ZBluiv9vP-s). It covers organizer sign-up, event creation, the landing page and registration form builders, ticket categories, publishing, visitor registration, participant management, and CSV export.

## Run locally

You need Node.js 22 or newer, npm, and access to a **dedicated** MongoDB instance. Gather reads `GATHER_MONGODB_URI` and always selects the database `gather_assignment`. The default URI points to a dedicated local port, `27028`. Use a separate MongoDB data directory or a separate Atlas project and database user. Keep its connection string and credentials in this project's own `.env`.

The [environment template](.env.example) lists the database, application, session, admin and email settings.

If you have the MongoDB Community Server binary on your PATH, run this in a separate PowerShell terminal from the project directory:

```powershell
New-Item -ItemType Directory -Force instance/mongo | Out-Null
mongod --bind_ip 127.0.0.1 --port 27028 --dbpath instance/mongo
```

Then run:

```powershell
Copy-Item .env.example .env
npm ci
npm run seed
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The dev command watches API and front-end changes. Refresh the browser to see changes. For a production build, run `npm run build` then `npm start`.

| Demo organizer | Value |
| --- | --- |
| Email | `organizer@example.test` |
| Password | `GatherDemo123!` |
| Seeded public event | `/event/studio-north-makers-meetup` |

`npm run seed` is optional and safe to repeat without changing the existing demo event. The seeded event uses dates relative to the first seed. Create a new event or edit the seeded event's dates for later demos.

### Email and hosting

By default, registration confirmations are written to `instance/outbox/<registration-id>.txt`. To send email, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM` in `.env`. Use a sandbox SMTP account for demos. Port 465 uses implicit TLS. Other ports require STARTTLS.

For Vercel, import the repository and set the dedicated `GATHER_MONGODB_URI` and a unique `SESSION_SECRET` of at least 32 characters in Production. Vercel supplies the production domain, or set `APP_ORIGIN` to an explicit HTTPS URL. The frontend build is served from `dist` and the Express API is served by a Node.js function. New uploads are stored in the dedicated MongoDB database. Add SMTP settings for email on the hosted app.

For other Node hosts, set `NODE_ENV=production`, `APP_ORIGIN`, and `BIND_HOST=0.0.0.0` in addition to the database URI and session secret.

### Platform admin

Use these **local-only test credentials** with a dedicated local or disposable database. Stop the local app if it is already running, set the variables in the same PowerShell terminal, and restart it:

```powershell
$env:GATHER_ADMIN_EMAIL = 'review-admin@example.test'
$env:GATHER_ADMIN_PASSWORD_HASH = ('GatherLocalAdmin123!' | node scripts/admin-hash.js).Trim()
npm run dev
```

| Local demo admin | Value |
| --- | --- |
| Login page | [http://localhost:3001/admin](http://localhost:3001/admin) |
| Email | `review-admin@example.test` |
| Password | `GatherLocalAdmin123!` |

Hosted admin access requires a separate private password (12–128 characters). Configure its email and hash as deployment environment variables and share the login with authorized reviewers privately.

Admin sessions use a separate cookie. The dashboard shows organizations, events, and the total number of registrations. Admins can deactivate or reactivate organizations, and take down or restore an event. The public API enforces moderation, and platform administrators do not need organizer credentials.

## Stack

- **React + React Router** render separate organizer and public screens. The editor and live event reuse the same landing component.
- **Node.js + Express** serve the JSON API, React build, and uploaded images from one origin.
- **MongoDB + Mongoose** store organization and event documents. Embedding each event's configuration and registrations allows capacity checks and writes to use one atomic document update on standalone MongoDB.
- **Nodemailer** sends confirmations through an SMTP provider. The outbox supports local demos.
- **PDFKit + node-qrcode** generate downloadable tickets and QR images on the server using the same receipt link shown after booking.
- **esbuild-wasm** bundles React and CSS without platform-specific native build modules.

## Architecture

| File or folder | Responsibility |
| --- | --- |
| `src/editor.jsx` | Four-step event editor, landing sections, dynamic questions, ticket categories |
| `src/public.jsx` | Shared landing preview and public page, participant form and receipt |
| `src/organizer.jsx` | Organization dashboard, per-event management, participant search and filters |
| `server/organizations.js`, `server/auth.js` | Signup, login, password hashing, signed session and organization identity |
| `server/events.js` | Owner-scoped queries, publishing, registration and CSV export |
| `server/validation.js`, `shared/rules.js` | Server input validation and shared registration rules |
| `server/models.js` | Mongoose schemas and indexes |
| `server/email.js` | SMTP delivery and the local outbox |

### Data model

```text
Organization
  _id, unique email, name, phone, logo, description, passwordHash, disabled
    1 -> many Event documents via Event.owner

Event
  _id, indexed owner, unique slug, status, closed, moderated, version (__v)
  details, dates, media, appearance, sections[], fields[]
  tickets[]: id, name, capacity, sold
  registrations[]: id, receipt token, ticketId, name, email, phone,
                   answers[{label, value}], createdAt
  limit, opens, closes, registered

Event.registrations[].ticketId -> Event.tickets[].id within the same event

Media
  _id (image filename), contentType, contents (binary), timestamps
  Referenced by organization logos, event banners/logos and section images
```

The public slug stays stable when organizers rename an event. A ticket ID stays stable when its name or capacity changes. Registration answers store the original field label with the value so a later form edit preserves older answers. Receipts use a separate random token in the URL.

Platform admin identity is configured through environment variables and uses a separate signed session cookie.

### Key flows to explain in the interview

1. **Sign in.** `hashPassword` uses scrypt and a random salt. Login sets an HTTP-only, signed session cookie. `requireOrganization` verifies its signature and expiration, and `ownerFilter` scopes event access to that organization on the server.
2. **Build and publish.** The editor keeps four steps in one React state object and validates the final payload in Express. Publishing changes event status while the public endpoint selects published events only. Preview renders the same `LandingPage` component before the event is public.
3. **Register.** The API validates the current form, window, ticket and remaining capacity. It compares the version it read before writing. The single atomic update appends the registration, increments the count, updates the ticket, and advances the version. A conflicting request reads the updated event and checks availability again. Email delivery happens after the confirmed write.
4. **Manage.** The owner views participant details, filters by date or ticket, and exports the same filtered rows to CSV. CSV cells that could be interpreted as spreadsheet formulas are prefixed with an apostrophe.

## Completed

- Organization signup, login, logout, and server-side ownership checks.
- Dashboard counts, upcoming and past events, and recent registrations.
- Event details, banner and logo uploads, and a four-step editor.
- Two landing templates, custom sections and images, drag-and-drop section ordering with keyboard-accessible movement buttons, accent color, heading typography, and preview.
- All nine core dynamic field types, required flags, choice options, client and server validation.
- Free ticket categories, per-category and event limits, opening and closing dates, and remaining seat counts.
- Publish, unpublish, manually close and reopen registration, cancel, and delete eligible events.
- Registration receipts, downloadable PDFs with QR codes that open the receipt, email via SMTP or local sandbox outbox, and participant management with CSV.
- Platform admin overview, organization activation and deactivation, and event takedown and restoration.
- Responsive layouts, progress feedback, empty states, and error messages.

## Skipped features

- Registration time-series charts, promotional video links and participant file-upload questions.
- QR attendance check-in. The QR code opens the receipt.

## Known issues and limits

- Hosted confirmation delivery requires an SMTP provider configured in the deployment. Email delivery failure leaves the confirmed booking available through its receipt. Automatic retries are outside the current scope.
- Events support at most 500 registrations, 12 ticket categories, 14 sections and 14 custom questions. These limits bound the size of embedded event documents. Higher-volume events would use a separate registrations collection and transactional inventory updates.
- Removing a media reference leaves the uploaded media document in MongoDB.

## Assumptions

- The organizer enters times in IST. MongoDB stores dates as UTC instants, and the UI displays IST. Registration closes at the configured end time.
- Full name and email are always collected. Phone is optional, and organizations can add a required phone question. Each email can reserve one ticket per event.
- All tickets are free.
- Publishing and registration closure are independent. Cancellation removes public access and retains participant records and receipts. Events with participants can be cancelled. Events with zero participants can be deleted.
- Event edits apply immediately if the page is already published. Image uploads accept JPEG, PNG and WebP up to 3 MB.
- The date filter uses IST calendar dates. CSV timestamps use UTC.

## Verification

```powershell
npm run build
npm test
# Optional integration test, using the dedicated local MongoDB instance
$env:GATHER_TEST_MONGODB_URI = 'mongodb://127.0.0.1:27028'
npm test
```

The integration test creates and removes its own randomly named local database. It checks owner boundaries, draft visibility, publication, two requests competing for the last seat, receipt access, dynamic answers and CSV export.

To run the same test against Gather's dedicated Atlas database configured in `.env`, use:

```powershell
$env:GATHER_TEST_CONFIGURED_DATABASE = '1'
npm test
Remove-Item Env:GATHER_TEST_CONFIGURED_DATABASE
```

This mode uses unique test accounts and removes only the accounts and events created by that run. It uses the local outbox for test confirmations.

See [DEMO.md](DEMO.md) for a four-minute walkthrough you can record for submission and rehearse for the interview.
