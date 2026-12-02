# Employee guide — Aristo Route

Aristo Route shows your bus, your seat, your stop and the live position of the vehicle while your
trip is running. The app works in English and বাংলা; switch language from the header or your
profile.

> **Privacy in one line:** only the **bus** location is shared, only during an active trip.
> Passenger locations are never collected.

## 1. Sign in

1. Open the company app URL in a browser (Chrome/Safari on Android or iPhone).
2. Enter your **Employee ID** and password. No email is needed.
3. On first sign-in you must choose a new password (at least 8 characters).
4. If you forgot your password, ask your transport admin to reset it. They will give you a
   temporary password; change it after signing in.

You can install the app from the browser menu (“Add to Home screen”) for quicker access. The app
still needs a connection for live bus positions.

## 2. Home screen

- **Your next trip** shows the route, vehicle, seat, pickup stop and planned pickup time.
- **Today** lists today's trips. Tap **Track live** to open the map.
- If you have no upcoming trip, the app says so. If you expect a seat, contact the transport admin
  — allocation is managed by them, not by the app.
- **Call driver** uses the number on the driver's profile. It may be hidden by admin settings.

## 3. Live tracking

Open the trip to see:

- the route line, numbered stops and **your stop** highlighted;
- the bus marker with its current heading and last update time;
- **ETA to your stop**, with a confidence label (High / Medium / Low);
- **Planned** and **Live** times side by side, remaining distance and the next stop.

Notes:

- The live ETA is an estimate based on the latest GPS fix, cached road geometry and observed speed.
  It is not a guarantee; traffic, weather and stops can change it.
- **Low confidence** means the GPS is weak, the bus is off-route, or the route uses straight-line
  geometry. Treat the planned time as the safer guide.
- **Signal lost** means the driver's phone has not sent a position recently (screen locked, no
  network or weak GPS). The app shows the last known position and time.
- **The driver paused sharing** means live updates are temporarily stopped; the trip is not
  cancelled.
- When the trip completes or is cancelled, live tracking closes. The app never shows another
  route's bus.

Live data refreshes while the map is visible. If the realtime connection fails, the app falls back
to polling automatically; a short delay is normal. Closing the screen stops the connection to save
data and battery.

## 4. My route and profile

- **My route** shows your standing schedule, all stops in order and your pickup stop, plus the
  route map and planned departure times. Your seat is assigned by the transport admin.
- **Profile** lets you update your phone number and preferred language, change your password and
  read the privacy notice.
- Phone numbers are visible to the driver/admin only as configured. Do not put another person's
  number in your profile.

## 5. Offline and poor connectivity

- If you are offline, the app shows an offline page or the last known position with a clear label.
- Previously visited pages may still open, but live positions need a connection.
- When you are back online, pull to refresh or reopen the trip. The app reconnects and resumes
  updates.
- Live tracking requires the driver's device to be online; if the bus disappears, it is usually the
  driver's connection or screen lock, not your phone.

## 6. Privacy and safety

- The app knows your seat, stop and route because the admin assigned them. It does not track your
  phone.
- Only the vehicle location is stored during a trip. Breadcrumb history is visible only to
  transport admins and is deleted after the retention period.
- When the trip ends, the live location is removed. Realtime access is limited to passengers,
  driver and trackers of that exact trip.
- Never share your password or let someone else use your account. If your phone is lost, ask the
  admin to reset your password and deactivate the session.
- In an emergency, call the driver or the transport office directly. The app is not an emergency
  service.

## 7. Troubleshooting

| Symptom                             | What to check                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| “No upcoming trip”                  | Ask the admin whether you have an active seat allocation for today's schedule. |
| No seat shown                       | Allocation may be missing or the vehicle changed; contact the admin.           |
| Map is blank                        | Connection, tile provider, browser console; try reopening the app.             |
| ETA says Low confidence             | Weak GPS/off-route/straight-line geometry — use the planned time.              |
| “Signal lost”                       | Driver's phone is offline, locked or has weak GPS; wait or call the driver.    |
| “This trip has completed/cancelled” | Live tracking is closed for that trip.                                         |
| Cannot sign in                      | Employee ID format, account active, correct password; ask for a reset.         |
| Language did not change             | Choose the language again from the header/profile; the page reloads.           |

More detail for administrators is in [`admin.md`](admin.md); privacy and security rules are in
[`../SECURITY.md`](../SECURITY.md).
