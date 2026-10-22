# How to set up TuitionBondhu

A beginner-friendly guide. It covers Windows with PowerShell first, because that
is the most common environment for a first run, and then Linux and macOS.

You do **not** need Docker, a paid service, an API key or a credit card.

---

## 1. What you need

| Software | Version | How to check |
| --- | --- | --- |
| Node.js | 20.11 or newer (22 recommended) | `node --version` |
| npm | 10 or newer (it comes with Node.js) | `npm --version` |
| Git | any recent version | `git --version` |

If Node.js is not installed, download the **LTS** installer from
<https://nodejs.org/> and run it. On Windows, tick "Add to PATH" during the
installation.

The application ships with a PostgreSQL server, so there is nothing else to
install. If you would rather use your own PostgreSQL, skip section 4 and point
`DATABASE_URL` at your server.

---

## 2. Get the source code

```bash
git clone <your-repository-url> tuitionbondhu
cd tuitionbondhu
```

If you received the source as a zip file, unpack it and change into the
`tuitionbondhu` folder.

---

## 3. Install the dependencies

### Windows (PowerShell)

```powershell
cd tuitionbondhu
npm install
```

### Linux and macOS

```bash
cd tuitionbondhu
npm install
```

> **npm 11 and newer** ask before running a package's install scripts. If the
> database helper cannot start later, approve the scripts once:
>
> ```powershell
> npm install-scripts approve embedded-postgres @embedded-postgres/windows-x64
> npm install
> ```
>
> On Linux and macOS the package is named `@embedded-postgres/linux-x64` or
> `@embedded-postgres/darwin-x64`. npm 10 and older run the scripts without
> asking.

---

## 4. Create the configuration file

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

Open `.env` in any text editor and change at least these two values:

```dotenv
SESSION_SECRET=a-long-random-value-of-at-least-32-characters
TOKEN_PEPPER=another-long-random-value-of-at-least-16-characters
```

Generate them with Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Everything else in `.env.example` works as it is for local development.

---

## 5. Start the database

Generate the Prisma client before the first migration or seed:

```powershell
npm run db:generate
```

```powershell
npm run db:start
```

You should see:

```text
[postgres] ready: postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu?schema=public
```

On Node 20-22 the command normally remains attached. On Node 24 it may return
after PostgreSQL has started in the background; that is expected. Always verify
readiness before continuing:

```powershell
npm run db:status
```

If the status check reports that PostgreSQL is ready, continue with migrations
even if `db:start` itself returned a non-zero exit code after starting the
server.

To stop it, press `Ctrl+C` in the database window, or run `npm run db:stop`
from another terminal.

> The database data lives in `tuitionbondhu/.local/postgres`. Deleting that
> folder removes the local data completely.

---

## 6. Create the database tables

```powershell
npm run db:migrate
```

You should see the migration being applied:

```text
Applying migration `20260101000000_init`
```

---

## 7. Load the demonstration data (optional but recommended)

```powershell
npm run db:seed
```

This loads three demonstration agencies, tutors, guardians, tuition circulars,
applications, placements, media fees and notifications. It is safe to run more
than once: the seed updates the same records instead of creating duplicates.

The seed refuses to run unless `ALLOW_DEMO_SEED=true` is in `.env`, so it can
never create demonstration accounts in a production deployment.

Sign in with any of the accounts in the [README](./README.md#demo-accounts).
The password for all of them is `DemoPass123!`.

---

## 8. Start the application

You need two terminals.

**Terminal 1 — the API:**

```powershell
npm run dev:api
```

You should see `TuitionBondhu API is listening` on port 4000.

**Terminal 2 — the web application:**

```powershell
npm run dev:web
```

Open <http://localhost:5173> in your browser.

| Page | Address |
| --- | --- |
| Home | <http://localhost:5173> |
| First demonstration agency | <http://localhost:5173/agency/shonno-tuition> |
| Sign in | <http://localhost:5173/login> |
| Agency workspace | <http://localhost:5173/workspace/agency> |

> **First run on Windows:** PowerShell may ask for permission to run the
> script. Choose "Yes" for scripts that are running from the local
> `node_modules` folder, or use
> `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` for the current
> window.

---

## 9. Everything in one command

If you just want to see it working:

```powershell
npm run setup
npm run dev:api
```

in a second terminal:

```powershell
npm run dev:web
```

---

## 10. Run the tests

```powershell
npm test              # API and web tests
npm run test:e2e      # end-to-end tests in a real browser
```

API and browser tests use `NODE_ENV=test` and the isolated
`tuitionbondhu_test` database. Never point these commands at production.

The first end-to-end run needs the browser:

```powershell
npm run test:e2e:install
```

The API tests and the end-to-end tests start the local PostgreSQL themselves
when it is not running, and they use a separate `tuitionbondhu_test` database.

---

## 11. Production build

```powershell
npm run build
npm start
```

The built API serves the built web application from port 4000, so
<http://localhost:4000> is the whole product. Put a reverse proxy with a TLS
certificate in front of it for a real deployment — see
[`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## 12. With Docker instead

```powershell
Copy-Item .env.example .env
```

Set `SESSION_SECRET`, `TOKEN_PEPPER` and `POSTGRES_PASSWORD` in `.env`, then:

```powershell
docker compose up -d --build
docker compose exec app npx prisma migrate deploy --schema prisma/schema.prisma
```

The database has a named volume, so the data survives a restart. The web
application is served from <http://localhost:4000>.

---

## Troubleshooting

### `EADDRINUSE: port 4000 is already in use`

Another copy of the API is running. Stop it, or change `PORT` in `.env`.

```powershell
Get-NetTCPConnection -LocalPort 4000 -State Listen
```

### `Can't reach database server at 127.0.0.1:55432`

The local PostgreSQL is not running.

```powershell
npm run db:start
npm run db:status
```

If the port is in use by an older copy, stop it with `npm run db:stop` and
start it again.

### `npm run db:start` fails with a missing binary

The install scripts for the bundled database did not run.

```powershell
npm install-scripts approve embedded-postgres @embedded-postgres/windows-x64
npm install
```

### The page loads but the interface is empty

The web application is talking to a stale build. Stop it with `Ctrl+C` and
start it again.

### `P1001: Can't reach database server` after a Windows restart

The local database does not survive a machine restart. Run `npm run db:start`
again, then `npm run db:migrate`.

### A password reset link does not arrive by email

No mail provider is configured in a local installation, so the link is printed
on the sign-in page instead. The same applies to the email verification link
after registration.

### `The prisma.config.ts file overrides the deprecated package.json#prisma property`

A warning from Prisma 6. It is safe: the project uses `prisma.config.ts`.
Remove the `prisma` block from `package.json` to silence it.

### The Bangla text looks like boxes

The bundled webfont did not load. Check that
`apps/web/public/fonts/NotoSansBengali-bengali.woff2` exists and that the
browser can reach `/fonts/fonts.css`.

---

## Where things live

| Path | Contents |
| --- | --- |
| `.env` | Your configuration. Never commit it. |
| `.local/postgres` | The local database files. |
| `storage/` | Uploaded logos and photos. |
| `apps/api/dist` | The built API. |
| `apps/web/dist` | The built web application. |
| `prisma/migrations` | The committed database migrations. |
