# Deployment

TuitionBondhu is a small application: one API process that also serves the web
application, and one PostgreSQL database. Any machine that can run Node.js and
reach a PostgreSQL server can run it.

Nothing in this document needs a paid service. Free tiers of common hosts work,
but no host is recommended here and no free tier is guaranteed to stay free.

---

## 1. The shape of a deployment

```text
                      ┌──────────────────────────┐
   Browser ──HTTPS──► │ Reverse proxy (TLS)      │
                      │  nginx / Caddy / Traefik │
                      └────────────┬─────────────┘
                                   │ HTTP, port 4000
                      ┌────────────▼─────────────┐
                      │ TuitionBondhu            │
                      │  ├─ Express API          │
                      │  └─ Static web app       │
                      └────────────┬─────────────┘
                                   │
                      ┌────────────▼─────────────┐
                      │ PostgreSQL 16            │
                      │  (its own host or volume)│
                      └──────────────────────────┘
```

The API serves the built web application from `apps/web/dist` when
`NODE_ENV=production`, so a single container is enough.

---

## 2. With Docker Compose

```bash
git clone <your-repository-url> tuitionbondhu
cd tuitionbondhu
cp .env.example .env
```

Set at least these in `.env`:

```dotenv
POSTGRES_PASSWORD=<a long random password>
SESSION_SECRET=<at least 32 random characters>
TOKEN_PEPPER=<at least 16 random characters, different from the session secret>
APP_URL=https://tuition.example.com
CORS_ORIGINS=https://tuition.example.com
COOKIE_SECURE=true
TRUST_PROXY=true
EMAIL_PROVIDER=smtp
```

Generate the secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Then:

```bash
docker compose up -d --build
docker compose exec app npx prisma migrate deploy --schema prisma/schema.prisma
```

The stack is up. Check it:

```bash
curl http://localhost:4000/api/v1/health
```

| Service | What it is | Volume |
| --- | --- | --- |
| `db` | PostgreSQL 16 | `db-data` |
| `app` | The application | `storage-data` (uploaded files) |

Both volumes are named, so the data survives `docker compose down` and a
machine restart.

### Loading the demonstration data

```bash
docker compose exec -e ALLOW_DEMO_SEED=true app npx tsx prisma/seed.ts
```

Only ever do this on a demonstration or training installation. The seed
creates accounts with a published password.

### Removing the demonstration data

```bash
docker compose exec -e ALLOW_DEMO_SEED=true app npx tsx prisma/seed.ts --purge
```

The purge removes every seeded record and leaves the schema in place. It
refuses to run unless `ALLOW_DEMO_SEED=true`, so it can never happen by
accident.

---

## 3. Without Docker

```bash
npm ci
npm run build
```

Point `DATABASE_URL` at your PostgreSQL server and run the migrations:

```bash
npx prisma migrate deploy --schema prisma/schema.prisma
```

Start it with a process manager. A `systemd` unit:

```ini
[Unit]
Description=TuitionBondhu
After=network.target postgresql.service

[Service]
Type=simple
User=tuitionbondhu
WorkingDirectory=/opt/tuitionbondhu
EnvironmentFile=/opt/tuitionbondhu/.env
ExecStart=/usr/bin/node apps/api/dist/server.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now tuitionbondhu
```

The same unit works for a `pm2` process instead:

```bash
pm2 start apps/api/dist/server.js --name tuitionbondhu
pm2 save
```

---

## 4. A reverse proxy with TLS

Caddy is the shortest configuration that gives a valid certificate:

```caddy
tuition.example.com {
    reverse_proxy 127.0.0.1:4000
}
```

nginx:

```nginx
server {
    listen 443 ssl http2;
    server_name tuition.example.com;

    ssl_certificate     /etc/letsencrypt/live/tuition.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tuition.example.com/privkey.pem;

    client_max_body_size 8m;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name tuition.example.com;
    return 301 https://$host$request_uri;
}
```

With a proxy in front, set:

```dotenv
TRUST_PROXY=true
COOKIE_SECURE=true
```

`TRUST_PROXY=true` makes the application read the client address from
`X-Forwarded-For`, which the rate limiter needs. Only turn it on when a proxy
you control sets that header, otherwise a client can spoof its address.

### HTTPS, and what happens without it

Two settings depend on the scheme, and both fail quietly, so they are worth
knowing:

| Setting | What a browser does | Consequence |
| --- | --- | --- |
| `COOKIE_SECURE=true` | A cookie marked `Secure` is only stored for a trustworthy origin: `https://`, or `http://localhost` and `http://127.0.0.1` | Reached over plain HTTP on any other host, the browser **discards the session cookie**. The sign in appears to work and the next request is signed out again |
| `APP_URL` starting with `https://` | The content security policy keeps `upgrade-insecure-requests` | The browser rewrites every `http://` subresource to `https://` |

The application uses `APP_URL` to decide whether to send
`upgrade-insecure-requests`. When `APP_URL` is an `http://` address the
directive is left out, because sending it over plain HTTP makes the browser
rewrite the application scripts to `https://`, the application never loads and
the operator sees a blank page with no message in the log.

So, for a **local evaluation over plain HTTP on a LAN address**:

```dotenv
COOKIE_SECURE=false
APP_URL=http://192.168.0.106:4000
```

and for a **real deployment**, put it behind the TLS proxy above and keep
`COOKIE_SECURE=true` with an `https://` `APP_URL`. The application logs the
cookie policy at start-up so the setting is visible in the log.

---

## 5. Custom domains for an agency portal

The application can map a domain to a tenant.

1. Point the domain at the server.
2. Set the domain on the tenant, as a platform administrator:

   ```bash
   curl -b cookies.txt -X PATCH http://localhost:4000/api/v1/platform/tenants/<tenantId> \
     -H 'content-type: application/json' \
     -H "x-csrf-token: $CSRF" \
     -d '{"customDomain":"tuition.example-agency.com"}'
   ```

3. Add the domain to the reverse proxy and issue a certificate for it.
4. Set `CUSTOM_DOMAINS_ENABLED=true` and `PUBLIC_BASE_DOMAIN=tuition.example.com`
   in `.env`, and restart the application.

Until step 4 the domain mapping is stored but not used, so a half finished
setup cannot send a visitor to the wrong agency. The `domainVerifiedAt` column
records when the domain was confirmed.

---

## 6. Environment reference

| Variable | Default | Required in production | Meaning |
| --- | --- | --- | --- |
| `NODE_ENV` | `development` | yes | `production` enables the strict start-up checks |
| `PORT` | `4000` | no | The port the API listens on |
| `APP_URL` | `http://localhost:4000` | yes | The public address, used in the emails |
| `WEB_URL` | `http://localhost:5173` | no | The address of the web application during development |
| `CORS_ORIGINS` | the local origins | yes | The comma separated list of allowed browser origins |
| `DATABASE_URL` | — | yes | The PostgreSQL connection string |
| `DATABASE_CONNECTION_LIMIT` | `10` | no | How many database connections this process may open at the same time. See the connection budget below |
| `SESSION_SECRET` | — | yes | At least 32 characters |
| `TOKEN_PEPPER` | — | yes | At least 16 characters, different from the session secret |
| `SESSION_TTL_HOURS` | `168` | no | How long a session lasts |
| `COOKIE_SECURE` | `false` | yes (`true`) | Only send the cookie over HTTPS |
| `COOKIE_DOMAIN` | empty | no | The cookie domain, when the portal is on a subdomain |
| `TRUST_PROXY` | `false` | depends | Read the client address from `X-Forwarded-For` |
| `RATE_LIMIT_WINDOW_MS` | `60000` | no | The rate limit window |
| `RATE_LIMIT_MAX` | `300` | no | The requests per window per address |
| `AUTH_RATE_LIMIT_MAX` | `10` | no | The authentication attempts per window per address and address |
| `EMAIL_PROVIDER` | `log` | no, but `smtp` is expected | `log` or `smtp` |
| `EMAIL_FROM` | `no-reply@tuitionbondhu.local` | yes | The sender address |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | — | with `smtp` | The mail server |
| `STORAGE_DIR` | `storage` | no | Where uploaded files are written |
| `MAX_UPLOAD_MB` | `4` | no | The upload size limit |
| `CUSTOM_DOMAINS_ENABLED` | `false` | no | Use the `Host` header to find the tenant |
| `PUBLIC_BASE_DOMAIN` | `localhost:4000` | with custom domains | The host that is not a tenant domain |
| `LOG_LEVEL` | `info` | no | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |
| `ALLOW_DEMO_SEED` | `false` | must be `false` | Allows the demonstration seed |

The application validates all of them at start-up and exits with a clear
message when something is missing. In production it refuses to start with the
example secrets, with `COOKIE_SECURE=false`, with `EMAIL_PROVIDER=log` or with
`ALLOW_DEMO_SEED=true`.

---

## 7. Database backup and restore

### The connection budget

PostgreSQL refuses new connections once `max_connections` is reached, and the
error is `FATAL: sorry, too many clients already`. Two settings decide
whether that can happen:

| Setting | Where | Meaning |
| --- | --- | --- |
| `max_connections` | the PostgreSQL server | The total number of connections the server accepts |
| `DATABASE_CONNECTION_LIMIT` | the application | The number of connections one API process opens |

Prisma's own default for the pool is `cores * 2 + 1`, so a 16 core machine
would open 33 connections on its own. The application therefore sets the pool
explicitly and caps it at 10 by default.

Keep the sum of every process below the server's limit:

```text
max_connections  >=  (API instances x DATABASE_CONNECTION_LIMIT)
                 +   migrations, backups and operator sessions
```

The Compose file starts PostgreSQL with `max_connections=200`, which leaves
room for twenty API instances. If you run the API and the test suite against
the same database, raise the limit or lower `DATABASE_CONNECTION_LIMIT`.

Check the current usage with:

```sql
SELECT count(*), state FROM pg_stat_activity GROUP BY state;
SELECT show('max_connections');
```

### Backup

`pg_dump` produces a consistent snapshot:

```bash
docker compose exec db pg_dump -U tuitionbondhu -Fc tuitionbondhu > tuitionbondhu-$(date +%F).dump
```

Or, from a machine with the PostgreSQL client tools:

```bash
PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h db -U tuitionbondhu -Fc tuitionbondhu > backup.dump
```

Keep the backups off the server and test a restore regularly. A backup you
have never restored is a hope, not a plan.

### Restore

```bash
docker compose exec -T db psql -U tuitionbondhu -c "DROP DATABASE IF EXISTS tuitionbondhu;" \
  -c "CREATE DATABASE tuitionbondhu OWNER tuitionbondhu;"
docker compose exec -T db pg_restore -U tuitionbondhu -d tuitionbondhu --clean --if-exists < tuitionbondhu-2026-01-01.dump
```

Then run the migrations, in case the backup was taken before the last release:

```bash
docker compose exec app npx prisma migrate deploy --schema prisma/schema.prisma
```

### Uploaded files

The uploaded files live in the `storage` volume. Back it up separately:

```bash
docker run --rm -v tuitionbondhu_storage-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/tuitionbondhu-storage-$(date +%F).tar.gz -C /data .
```

---

## 8. Upgrading

```bash
git pull
npm ci
npm run build
docker compose up -d --build
docker compose exec app npx prisma migrate deploy --schema prisma/schema.prisma
```

The migration step is the important one: `migrate deploy` only applies the
migrations that have not been applied yet, and it never drops anything. Back
the database up before an upgrade.

---

## 9. Monitoring and troubleshooting

### Measured capacity

A load test was run against a local production instance on this machine
(8 logical processors, 16 GB of memory, PostgreSQL 17.5 on the same host).
The mix was 5% health checks, 25% public circular lists, 25% agency lists,
10% analytics, 10% application lists, 5% fee lists and 20% writes.

| Concurrency | Requests | Throughput | p50 | p95 | p99 | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| 20 | 2 000 | 460 req/s | 43 ms | 81 ms | 118 ms | 0 |
| 30 (sustained) | 12 000 | 442 req/s | 71 ms | 127 ms | 152 ms | 0 |
| 50 | 3 000 | 488 req/s | 109 ms | 181 ms | 218 ms | 0 |
| 100 | 3 000 | 499 req/s | 218 ms | 360 ms | 395 ms | 0 |

The throughput plateaus at roughly 490 requests a second while the latency
grows with the concurrency, which is the signature of a shared bottleneck: the
single Node.js process and the ten connection database pool. The peak resident
set was 300 MB.

A single instance therefore serves a small agency comfortably and a busy one
with room to spare. To go beyond it, run more instances behind the load
balancer; the application is stateless apart from the session rows, which live
in the database.

**The rate limiter is the real ceiling per address.** The general limiter
allows 300 requests a minute for each client address, which is five a second.
Behind a reverse proxy every visitor has their own address, so this is not a
problem for a public site. It **is** a problem for an installation where many
users share one address, for example a school whose students are all on one
wifi behind a single public address: they would share one budget of five
requests a second. Raise `RATE_LIMIT_MAX` for that case.

### Health

```bash
curl http://localhost:4000/api/v1/health
```

A platform administrator can also read `/api/v1/platform/health`, which adds
the record counts and the runtime information.

### Logs

```bash
docker compose logs -f app
```

The logs are structured JSON. The sensitive values are redacted, so a log
never contains a session cookie, a token, a password, a phone number or an
email address.

Set `LOG_LEVEL=debug` while you are diagnosing something, and put it back
afterwards.

### Common problems

| Symptom | Cause | Fix |
| --- | --- | --- |
| Every sign-in fails with 401 | The session cookie is not reaching the browser | Check `COOKIE_SECURE`, `COOKIE_DOMAIN` and the proxy headers |
| The rate limiter blocks every request | `TRUST_PROXY` is off behind a proxy, so every request appears to come from the proxy | Set `TRUST_PROXY=true` |
| The application will not start | The environment is incomplete or unsafe | Read the message; it names the exact variable |
| `P1001: Can't reach database server` | The database is unreachable | Check the connection string, the firewall and the database container |
| The interface loads but no data appears | The web application is not built, or the API base URL is wrong | Rebuild with `npm run build` and check `APP_URL` |
| The email is never delivered | No SMTP provider is configured, or the provider refused it | Check the `SMTP_*` settings and the `NotificationDelivery` records |

---

## 10. A note on hosting

The application is small: a Node.js process and a PostgreSQL database. It runs
comfortably on a 1 GB virtual machine with a handful of agencies.

Common free or cheap options exist — a small virtual machine, a platform with a
free PostgreSQL plan, or a free container tier. They are options, not
recommendations, and their free tiers change. Check the current limits before
you rely on one, and keep the backup plan in section 7 in place regardless.

For a larger installation, put the API behind more than one instance with a
load balancer. The application is stateless apart from the session rows, which
live in the database, so several instances can serve the same traffic. Set
`TRUST_PROXY=true` so the rate limiter sees the real client address.
