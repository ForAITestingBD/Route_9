# Operations

## 1. Hosting (recommended: company server)

Requirements: Linux host, Docker + Compose, a domain (e.g. `route.apl.example`), ports 80/443.

```bash
cp .env.example .env        # fill Supabase URL + publishable/secret keys
docker compose up -d --build
```

Caddy obtains HTTPS automatically. **Geolocation requires HTTPS**; do not run the pilot over plain
HTTP or a random IP. Supabase region: choose the closest to Dhaka (Singapore/Mumbai).

Vercel Hobby is **not** permitted for commercial use. Options: company server (default), Vercel Pro,
or a supported Cloudflare adapter.

## 2. Environment

See `.env.example`. New Supabase projects use publishable/secret keys
(`sb_publishable_…`, `sb_secret_…`). Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` /
`SUPABASE_SERVICE_ROLE_KEY` are accepted as fallbacks.

Required:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy anon key)
- `SUPABASE_SECRET_KEY` (server only; or legacy service-role key)
- `EMPLOYEE_LOGIN_EMAIL_DOMAIN` (must be stable — changing it breaks logins)
- `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION`

Optional: `OSRM_BASE_URL` (self-hosted in production), `TRACKING_TRANSPORT`, `APP_TIMEZONE`.

## 3. Database setup

```bash
supabase link --project-ref <ref>
supabase db push                 # apply migrations (review first!)
psql "$DATABASE_URL" -f supabase/seed.sql   # production-safe seed: HO + settings
pnpm db:types                    # regenerate types/database.ts
supabase test db                 # pgTAP RLS suite
```

`seed.demo.sql` is **fake demo data** and must never run in production.

### First super admin

1. Create the auth user in Dashboard → Authentication (email
   `<code>@<EMPLOYEE_LOGIN_EMAIL_DOMAIN>`), or use a one-off SQL/service-role script.
2. Insert the profile:

```sql
insert into public.profiles (id, employee_code, full_name, role, home_office_id, must_change_password)
select u.id, 'ADMIN001', 'APL Transport Admin', 'super_admin',
       (select id from public.offices where code = 'HO'), true
from auth.users u where u.email = 'admin001@your.domain';
```

3. Sign in with employee code `ADMIN001`, then change the password.

## 4. Keep-alive (Free projects pause after ~7 days idle)

`.github/workflows/keepalive.yml` runs every 2 days and calls `/api/health` (which pings Supabase
Auth health) plus a lightweight REST query. Add repository secrets:

- `KEEPALIVE_URL` — e.g. `https://route.example.com/api/health`
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (optional direct ping)

Alternatively use a cron on the company server:

```bash
*/30 6 * * * curl -fsS https://route.example.com/api/health >/dev/null
```

## 5. Backups

Free plan has **no automatic backups**. `.github/workflows/backup.yml` runs nightly:

```bash
pg_dump "$SUPABASE_DB_URL" --no-owner --no-privileges --format=custom \
  --file "backup-$(date +%F).dump"
```

Secrets: `SUPABASE_DB_URL` (session pooler/direct connection with SSL), plus storage credentials
(S3/R2) or a private artifact. Encrypt before upload (`age`/`gpg`).

Manual alternative on the server:

```bash
scripts/backup.sh   # requires SUPABASE_DB_URL and BACKUP_DIR
```

### Restore rehearsal (do this before go-live)

1. Create a scratch Supabase project.
2. `pg_restore --clean --no-owner --no-privileges -d "$SCRATCH_DB_URL" backup.dump`
3. Run the RLS tests and a smoke login.
4. Record the date and result in `docs/PROGRESS.md`.

## 6. Monitoring

- `GET /api/health` → `{ ok, supabase, timestamp }` without PII/coordinates.
- Admin dashboard alerts: delayed trips, GPS lost > 2 min, unassigned employees, overcapacity.
- Supabase logs: Realtime quota errors, Auth rate limits, database size.
- Error logs must strip coordinates and tokens.

## 7. Quotas (verify current limits before relying on them)

Supabase Free (late 2026, approximate): 500 MB DB, 5 GB egress, ~200 concurrent Realtime
connections, ~100 messages/s, ~2 M Realtime messages/month, pause after a week idle, no automatic
backups. Message budget:

```
updates/trip  = trip_minutes × 60 / interval_s
messages/trip = updates × listeners
monthly       = trips/month × messages/trip
```

Example: 90 min at 10 s = 540 updates. 30 listeners → 16,200 messages/trip.
5 buses × 2 trips × 22 days = 220 trips → ~3.56 M. Over budget.

Mitigations implemented:
- subscribe only while the tracking screen is visible;
- publish only when moved ≥20 m or ≥15 s (stationary 30 s);
- one channel per trip; unsubscribe on hide/unmount;
- polling fallback (`TRACKING_TRANSPORT=polling`, 12 s);
- admin “all trips” map polls every 10 s;
- dashboard usage hints (`lib/config.ts` estimate helper);
- breadcrumbs 1 row / 30 s and 30-day purge.

Upgrade: Supabase Pro (~$25/mo: daily backups, no pausing, larger quotas) or self-hosted Supabase.

## 8. Maps & routing

- Pilot: public OSM tiles (`tile.openstreetmap.org`), best-effort, attribution shown, referrer
  preserved. Heavy/company use should self-host tiles (PMTiles/vector) or use a free-tier provider.
- Routing: `ROUTING_PROVIDER=osrm`; public demo OSRM only for dev/pilot. Production should run
  self-hosted OSRM with a Bangladesh extract (or another provider behind the adapter).
- Geometry is computed once on route save; “Recalculate” re-runs it. If routing fails, straight
  lines are stored and ETA confidence is low.

## 9. Realtime notes

- Database broadcasts need at least one connected client that day to create the daily partition;
  in normal use the driver connects first. If you test server-side with zero listeners you may see
  `WarnSendingBroadcastMessage`.
- Broadcast messages are retained by Realtime for replay for up to ~3 days. They are not part of
  your database backup.
- Enable **private-only channels** in Realtime settings.
- Authorization is cached at join/token refresh; keep JWT lifetime short. See `SECURITY.md` §5.

## 10. Deployment checklist

- [ ] HTTPS with a real certificate
- [ ] `SUPABASE_SECRET_KEY` set only in server env
- [ ] `seed.sql` run (HO + settings); demo data absent
- [ ] First super admin created and password changed
- [ ] RLS meta-test + full pgTAP suite green on the hosted project
- [ ] Realtime private-only enabled; JWT expiry reviewed
- [ ] Keep-alive workflow active
- [ ] Nightly backup verified; one restore rehearsed
- [ ] Privacy notice + consent approved (EN/BN) — **TODO(APL)**
- [ ] Brand assets/coordinates set — **TODO(APL)**
- [ ] Admin/driver/employee training docs shared
- [ ] Pilot one route for two weeks, then roll out route by route

## 11. Troubleshooting

| Symptom | Check |
|---|---|
| Login fails for everyone | `EMPLOYEE_LOGIN_EMAIL_DOMAIN` matches account emails; Supabase URL/key correct |
| Map blank | Tile URL env, CSP `img-src`, attribution, browser console |
| Driver location not updating | HTTPS, geolocation permission, trip `in_progress`, wake lock, queue count |
| Passenger sees “signal lost” | Driver screen backgrounded/locked; weak GPS; last update >60 s |
| Realtime never connects | Private channel flag mismatch, `setAuth()` before subscribe, RLS policy, quotas |
| RLS test fails only on hosted | Migrations applied in order; `realtime.messages` not altered; policies present |
| Project paused | Supabase dashboard restore; keep-alive workflow logs |
| “must be owner of table messages” | Remove `alter table realtime.messages enable row level security` from migration |
