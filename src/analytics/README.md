# Ekza Space Pulse

Open [/admin](https://space.ekza.io/admin) on the hosted site. A separate
entry point loads the login form without the game, wallet or usage tracker.
The key is held in page memory. It never belongs in a client environment
variable, a URL or source control. The selected language survives a reload.
Changing language or reloading signs the dashboard out.

## Data flow

The hosted client sends an allowlisted world code, interface language,
broad device class, active flag, increasing sequence and elapsed active
milliseconds. A random 128-bit code identifies one session in memory only.
No chat, invitation, raw route, referrer path, wallet, player ID or account
is in the event. The server aggregates events in memory. Only hourly totals
survive restarts. Ordinary infrastructure logs are separate from this report.

The standalone Academy, guest servers and local builds never send events.
On the hosted client, the checkbox under [/legal/privacy](/legal/privacy)
disables tracking across tabs on that origin. Do Not Track and Global
Privacy Control also disable it. Blocked storage disables tracking.

The session begins on page load. A world change counts an entry and a
transition without starting a session. A hidden tab pauses immediately.
Foreground time pauses after two minutes without interaction. Heartbeats
run every 20 seconds. An open tab is removed from live totals after 50
seconds of silence. After 30 minutes away, a server restart, a reload or
a full day, another session begins. A session is not a unique person.
Unsent time may be lost if the browser or network shuts down.

Hourly totals retain the current hour and the previous 719 hours in UTC.
Longer charts group the selected bins into consecutive 24-hour intervals.
Session length, language, device, and reaching a world are attributed to
the session start. Active time is attributed to the world and hour of use.
A direct visit counts towards reaching a world. Catalogs and Portal Hall
alone do not. Touchscreen and VR counts are estimates, not device IDs.
The dashboard includes a CSV export of the selected window's world totals.

## Reading Pulse

- **[Funnel and returns](https://space.ekza.io/admin#journey)** counts visible
  homepage documents, explicit departures, first Space samples, ready scenes
  and sessions with at least 60 seconds of foreground time. The 2D and tour
  counts overlap. A handoff uses a random fragment removed before routing.
  An in-memory join lasts at most 30 minutes. Steps can arrive out of order.
  Each step counts once in the opening hour. A recent drop may still convert.
  Broken connections, opt-outs, server restarts and blocked scripts can also
  look like exits. Launch time covers navigation to the first playable mark
  including direct visits, capped at five minutes. Slow means over ten seconds.
- Browser days use a pair of UTC day numbers in local storage on Space.
  Active Space tabs send one of first, back, d1 or d7 on a new day. No dates
  or persistent visitor code leave the device. D1 and D7 divide the number
  active exactly one or seven days after first observation by the matching
  first observations. Cohort rows use the full retained history independently
  of the traffic filter. Both days must have 24 observed hourly bins. Missing
  and immature observations stay blank. A previously active browser starts
  as new on rollout. Storage resets, simultaneous tabs, clock skew and lost
  requests limit precision. Do not equate browser days with unique people.
- **[Worlds and friends](https://space.ekza.io/admin#activity)** separates current
  database counts from changes observed since deployment. An arrival includes
  the owner and reconnects. An accepted invitation does not establish that a
  match started. No identities or invitation codes enter these counters.
- **[GPU and responses](https://space.ekza.io/admin#compute)** separates device
  utilization from Education slots and queue depth. Set
  `EKZA_HALL_GPU_INDEX=0` on just one authorized Guide worker with
  `nvidia-smi` to sample all work on that card every five seconds. Stale
  samples are labeled after 20 seconds. A missing reading is unknown.
  Successful public Guide replies and successful lessons have separate
  server-side latency histograms including queue time. Percentiles show the
  upper bound of a bin. No message content is read by Pulse.

The landing page sends only a temporary page code and an allowed step via
`/api/pulse/landing`. Its privacy setting is local to that origin. The Kids
hub and course routes pause the Space tracker. Server operational aggregates
such as successful writes and GPU readings are independent of browser settings.

## Deployment and verification

Enable the Rust server's optional pulse worker before deploying the client.
Follow the server README for the key file and storage requirements. Space uses
two API rewrites. Deploy the Space handoff reader before the homepage. Vercel forwards the production page's POST
to the visit route and the dashboard's Bearer header to the report route.
The former page-view endpoint returns 204 for cached clients and discards
their old request body.

Run `npm test`, `npm run ts:check` and `npm run build`. Test with a separate
server data directory. Verify that a missing or invalid read key returns
401, a valid key returns a private, non-cacheable response, background
time stops and changing rooms keeps the original session. Never send
invented traffic to the production collector.
