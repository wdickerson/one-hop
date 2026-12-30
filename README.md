# One Hop

An app that finds shared direct destinations from multiple originating airports.

## Local dev

Node.js 20.12+: `npm ci`, set server-only `ADB_API_KEY` in [.env](.env), then `npm run dev`.

`npm test` (mocked; no API calls) · `npm run build`

Refresh the bundled airport catalog only when needed: `npm run generate:airports`. See [util/README.md](util/README.md).

Type at least three characters of an airport code, airport name, or city to search the local catalog. Select a result to load routes. Click its input pill to reload; × removes it. Click a map destination to see operators by origin. Checked map labels are origins that are also destinations. Changing the month reloads routes for all selected airports.

`GET /api/routes/:code?month=1..12` makes one AeroDataBox route-statistics call on a cache miss. The server prefers the 15th of the selected month, adjusting the year/day to stay strictly within ±180 days (including the preceding week). In AWS, CloudFront caches successful results for seven days by airport and month. Local development bypasses that cache.

Results sample one week. Routes need an operator with a valid IATA code; unlisted operators also need a route average above 0.4 flights/day. The [passenger airline allowlist](server/passengerAirlines.js) keeps low-frequency scheduled routes. This filter does not verify ticket availability.

If a destination lacks a usable IATA code, the server matches its name against catalog municipalities and chooses the matching airport nearest the origin. This is an inference, not a confirmed airport code. Seaplane airports are excluded.
