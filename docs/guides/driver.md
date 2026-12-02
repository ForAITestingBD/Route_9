# Driver & tracker guide — Aristo Route

This guide is for drivers and trackers who share the **vehicle** location during a trip. The screen
language follows the app's language switcher (English or বাংলা).

> **Key rule:** only the vehicle's location is shared, and only while the trip is active. Your
> personal location is not tracked. Sharing stops when you tap **End trip** or when an admin
> cancels the trip.

## 1. Before you start

- Use a smartphone with location services enabled and a reliable data connection.
- Open the app over **HTTPS** (the company URL). Geolocation does not work over plain HTTP.
- Sign in with your **Employee ID** and password. Change the temporary password on first sign-in.
- Keep the phone charged. Location uses battery.
- Make sure you are assigned as the driver (or granted as tracker) for today's trip. If no trip
  appears, contact the transport admin.

## 2. Start a trip

1. Open **Driver dashboard**. Today's trips are listed with route, vehicle and planned departure.
2. Tap the trip to open it.
3. Read the consent screen: the phone sends the vehicle location only while the trip is active;
   passengers on this trip can see it; breadcrumb history is admin-only and expires.
4. Tap **I understand and agree** once. Consent is remembered for your account.
5. Tap **Start trip** and confirm. The status changes to **On the way** and the **Sharing location**
   banner appears.

If you see **“Location permission was denied”**, enable location for the site in the browser
settings, then reload. If you see **“Location sharing requires HTTPS”**, contact the admin — the
site is not on a secure origin.

## 3. During the trip

- Keep this screen open. The app requests a screen wake lock, but phones may still pause GPS when
  the screen locks. Background GPS is **not guaranteed** by a web app.
- The header shows **Sharing vehicle location**, GPS accuracy and the last sent time.
- **Weak GPS** means the app is waiting for an accurate fix; move to open sky if possible.
- **Offline — points are queued** means there is no connection. Up to 500 points are stored on the
  phone and sent in order when you are back online. Do not close the browser while points are
  queued.
- Mark stops **Arrived** / **Departed** as you go. Use **Skip stop** only when the stop is genuinely
  not served; passengers see the updated progress.
- Open the **passenger manifest** to see who is expected, their seat and pickup stop. Mark
  **Boarded** / **No show** if the admin asked you to track boarding. Call buttons use the number on
  the profile and are hidden if the admin disabled phone visibility.
- **Pause** stops location sharing without ending the trip (for example, a long breakdown). The
  passenger screen shows that sharing is paused. Tap **Resume** as soon as you move again.
- Do not sign out, switch accounts or hand the phone to a passenger while sharing.

## 4. End a trip

1. Tap **End trip** and confirm.
2. Sharing stops immediately and the live location is removed.
3. The trip becomes **Completed**; it appears in **Trip history**.
4. Stop the vehicle safely before using the phone. Never operate the app while driving.

If an admin cancels the trip, sharing stops and the screen says the trip was cancelled by an admin.

## 5. Tracker role

A tracker is a second employee granted permission for a specific trip (for example, when the driver's
phone is unavailable). The flow is the same: open the assigned trip, accept consent, start, and keep
the screen open. The tracker shares the **vehicle** location, not their own.

Admins can revoke a tracker at any time; after revocation the app rejects further location reports
and asks you to leave the trip.

## 6. What passengers and admins see

| Viewer                      | Can see                                                                    |
| --------------------------- | -------------------------------------------------------------------------- |
| Passengers of this trip     | Vehicle position, route, next stop, ETA, your name and (if enabled) phone. |
| Driver/tracker of this trip | The same live view plus the manifest and stop controls.                    |
| In-scope transport admins   | Live position and breadcrumb history for monitoring.                       |
| Anyone else                 | Nothing. Cross-route access is denied by the database.                     |

## 7. Troubleshooting

| Symptom                                    | What to do                                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| No trips today                             | Check assignment/date with the admin; make sure you are signed in with the driver/tracker account. |
| Start button does nothing                  | Consent not accepted, trip already started/cancelled, or no permission. Read the message.          |
| Location not updating                      | HTTPS, location permission, GPS signal, screen on, data connection, trip still **On the way**.     |
| “Offline — points are queued”              | Restore data; keep the app open until the queue count returns to zero.                             |
| Map shows the wrong place                  | Wait for a better fix; check GPS accuracy. Do not spoof location.                                  |
| Phone battery draining                     | Expected with GPS; keep it charged, reduce screen brightness, end the trip when done.              |
| “You do not have permission for this trip” | The trip was reassigned or your tracker grant was revoked. Contact the admin.                      |

Never share your password, screenshots of the manifest, or passenger phone numbers. Report lost or
compromised phones to the transport admin immediately.
