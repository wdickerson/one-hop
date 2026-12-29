# One Hop

An app that finds shared direct destinations from multiple originating airports.

## Local dev

Node.js 20.12+: `npm ci`, set server-only `ADB_API_KEY` in [.env](.env), then `npm run dev`.

`npm test` (mocked; no API calls) · `npm run build`

Refresh the bundled airport catalog only when needed: `npm run generate:airports`. See [util/README.md](util/README.md).

Select an airport to load routes. Click its input pill to reload; × removes it. Click a map destination to see operators by origin. Checked map labels are origins that are also destinations. Changing the month automatically reloads routes for all selected airports.

`GET /api/routes/:code?month=1..12` makes one AeroDataBox route-statistics call. The server prefers the 15th of the selected month, adjusting the year/day to stay strictly within ±180 days (including the preceding week). No retries or caching. Static deployment also needs the backend.

Results sample one week. Routes need an operator with a valid IATA code; unlisted operators also need a route average above 0.4 flights/day. The [passenger airline allowlist](server/passengerAirlines.js) keeps low-frequency scheduled routes. This filter does not verify ticket availability.
