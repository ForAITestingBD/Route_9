# Admin guide — Aristo Route

This guide covers the transport admin and super admin screens. Menus and buttons appear in English
or Bangla depending on the language switcher; this guide uses the English labels.

> **Scope:** a `transport_admin` sees only offices and routes in their assigned scope. A
> `super_admin` sees everything and is the only role that can change settings or create other
> admins. If a page is empty, check your office scope before assuming there is no data.

## 1. Signing in

1. Open the app URL and choose **English** or **বাংলা**.
2. Enter your **Employee ID** and password. The system maps the ID to an internal email; you do not
   need an email address.
3. On first sign-in you are forced to choose a new password (at least 8 characters).
4. Forgot your password? Another admin can generate a new temporary password from
   **Employees → Reset password**. Temporary passwords are shown once — share them privately and
   never post them in chat groups or email threads.

If you see **“This account is inactive”**, ask a super admin to activate your profile.

## 2. Setup order

Do the setup in this order; later screens depend on earlier data.

1. **Offices** — add branches/factories/depots and set coordinates.
2. **Vehicles** — capacity, blocked seats, optional layout JSON.
3. **Employees** — create accounts one by one or import a CSV.
4. **Routes** — stops in order, then calculate road geometry.
5. **Schedules** — weekdays, departure time, default vehicle/driver/tracker.
6. **Seat allocation** — standing seats per schedule.
7. **Trips** — generate dated trips, then monitor and operate them.

### Offices

- **Head Office** is seeded as `HO` / “Aristo Tower”. Its coordinates are intentionally empty
  (`TODO(APL)`); set them before relying on maps or geofences.
- Fields: name (English/Bangla), code, type (head office, branch, factory, depot, other), address,
  latitude/longitude and geofence radius.
- Deactivate offices instead of deleting them once they are referenced by routes or profiles.

### Vehicles

- Record the registration number, label, type (bus/microbus/car) and **capacity**.
- **Blocked seats** are comma-separated seat numbers that cannot be allocated (driver, crew,
  broken). They must be within capacity.
- **Seat plan** opens the drag-and-drop builder. Drag seats into place (or tap a seat and then a
  position on touch screens), resize rows/columns, move the aisle, renumber or reset to the default
  2+2 layout. Saving assigns the plan to that vehicle; seat allocation uses it immediately.
- Changing the vehicle **capacity** clears its saved seat plan (a plan must have exactly one seat
  per capacity), so rebuild the plan after a capacity change.
- Vehicles without a saved plan keep the original responsive 4/6-column seat grid.

### Employees

- **Add employee** creates the auth account and profile in one step. The Employee ID is permanent;
  changing the login email domain later breaks existing logins.
- Set the role: `employee`, `driver`, `tracker`, `transport_admin` or `super_admin`. Only a super
  admin can create admins.
- Use **Deactivate** when someone leaves; historical trips and audit rows are preserved.
- **Reset password** generates a new temporary password and forces a change at next sign-in. The
  password is displayed once and never written to logs.

#### CSV import

1. Open **Employees → Import CSV**.
2. Use the columns `employee_code, full_name, full_name_bn, phone, department, designation,
office_code, role`.
3. Select the file and choose **Preview** (dry run). Rows are validated individually; errors are
   shown per row.
4. Choose **Import employees** only after reviewing the preview. Existing employee codes are
   updated, never duplicated.
5. Download the **one-time credentials CSV** immediately. Passwords cannot be retrieved later.

Limits: CSV only (export `.xlsx` to CSV first), 500 rows per file, and `.` / `,` decimal handling is
not relevant here. Empty files and malformed headers are rejected.

### Routes and stops

- Create the route with code, English/Bangla name, direction (`to_office` / `from_office`),
  destination office and a colour.
- Add stops with sequence, latitude/longitude, “minutes after departure”, and dwell seconds.
  The pickup stop must belong to the route; the database enforces this.
- **Recalculate road geometry** calls the configured routing provider and caches distance,
  duration and per-leg data. If routing fails, straight-line geometry is stored and ETAs are marked
  low-confidence.
- **Clone as reverse route** creates the opposite-direction route with reversed stops; review the
  stop names and offsets afterwards.
- **Publish** makes the route available for schedules; **Archive** hides it without deleting
  history.

### Schedules and holidays

- A schedule is a recurring weekday service: route, label, ISO weekdays (Mon=1 … Sun=7), departure
  time, default vehicle, driver, optional tracker, and validity dates.
- Default working days are Saturday–Thursday with Friday off; change them in **Settings** if APL
  decides otherwise.
- Add **Holidays** so trip generation skips those dates.
- Deactivating a schedule stops future generation but keeps existing trips.

### Seat allocation

- Seats are **standing allocations per schedule**, not per individual trip. When trips are
  generated, the current allocation is copied into the trip.
- Choose a schedule, then click a seat on the seat map (or use the assign form) and pick an
  employee and pickup stop.
- The seat map uses the vehicle's **seat plan** when one is saved: each seat keeps its row,
  column and aisle position, exactly as built in **Vehicles → Seat plan**. Vehicles without a
  plan keep the original responsive 4/6-column grid.
- Build a plan by dragging seats into position (on touch screens, tap a seat and then tap a
  position). **Apply grid** re-flows seats in reading order, leaves extra grid positions empty and
  automatically adds rows when the chosen columns cannot fit every seat. Seats can also be
  renumbered or reset to the default 2+2 layout.
- The database enforces: seat ≤ vehicle capacity, seat not blocked, no duplicate active seat on the
  same schedule, one active assignment per employee per direction/date range, and pickup stop on
  the route.
- Changes apply to **future generated trips**; they do not rewrite trips that already exist.
- The **unassigned** list shows active employees without a standing seat.

## 3. Running the day

### Generate trips

Open **Trips → Generate trips**, choose a from/to date and generate. Generation is idempotent,
skips non-working days and holidays, uses Asia/Dhaka dates, and snapshots passengers and trackers.
The scheduled `pg_cron` job (when available) generates the next few days automatically; the manual
button is the fallback.

### Trip actions

On a trip detail page you can:

- **Change vehicle or driver** — the app checks capacity and blocked seats; conflicts must be
  resolved first.
- **Grant/revoke tracker** — lets a second employee share the vehicle location for that trip.
- **Cancel trip** — requires a reason; passengers are notified in-app.
- **View the manifest** — passengers, seats, pickup stops and boarding status.

Drivers start, pause, resume and end trips from their own screen. Admins can also operate an
in-scope trip if support is needed. Ending a trip stops sharing immediately and deletes the live
state.

### Live map

**Live map** lists active trips in your scope and refreshes every 10 seconds. Select a trip to see
the last position, speed, heading, age of the fix and the route. “GPS lost” means no fix has
arrived recently; check whether the driver's screen is locked or the phone is offline.

## 4. Reports and audit

- **Reports** — trip history, seat utilisation and on-time summary for a date range and optional
  route. **Export CSV** downloads the current view.
- **Audit log** — read-only record of changes to admin-managed data (who, what, when). Scoping
  follows the same office rules; unknown entity types are denied by default.
- **Settings** — delay threshold, traffic factor, breadcrumb retention, GPS-lost threshold, stale
  trip close time, manifest phone visibility and working days. Only a super admin can save changes.

## 5. Privacy and data rules

- You can see live data only for trips in your office scope. Cross-route access is denied by RLS,
  not just by the menu.
- Only the **vehicle** location is stored. Passenger locations are never collected.
- Breadcrumb history is admin-only and deleted after the retention period (default 30 days).
- When a trip ends, the live row is removed and clients unsubscribe.
- Do not export passenger phone numbers or coordinates to personal devices or unapproved cloud
  storage. Reports contain operational data; handle them accordingly.
- Never ask an employee to share their password. Reset it instead.

## 6. Troubleshooting

| Symptom                           | What to check                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| Route geometry is a straight line | Routing provider env/URL, network access, then **Recalculate**.                            |
| Seat assign fails                 | Capacity, blocked seats, duplicate seat, employee already allocated, pickup stop on route. |
| No trips for a date               | Working day/holiday, schedule validity, active schedule, generation range.                 |
| Driver cannot start               | Correct driver/tracker assignment, trip date/status, consent accepted, HTTPS.              |
| Map is blank                      | Tile URL/attribution, CSP, browser console, network.                                       |
| Passenger sees “signal lost”      | Driver screen locked/backgrounded, poor GPS, phone offline, trip paused.                   |
| Login fails for a new employee    | Employee ID format, `EMPLOYEE_LOGIN_EMAIL_DOMAIN`, account active, password reset.         |
| Everyone is logged out / errors   | Supabase project paused or keys rotated; check `/api/health` and Operations.               |

More operational detail: [`../OPERATIONS.md`](../OPERATIONS.md). Security model:
[`../SECURITY.md`](../SECURITY.md).
