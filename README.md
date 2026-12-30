# One Hop

An app that finds shared direct destinations from multiple originating airports.

## Local dev

Node.js 20.12+: `npm ci`, set server-only `ADB_API_KEY` in [.env](.env), then `npm run dev`.

`npm test` (mocked; no API calls) · `npm run build`

Refresh the bundled airport catalog only when needed: `npm run generate:airports`. See [util/README.md](util/README.md).

Type at least three characters of an airport code, airport name, or city to search the local catalog. Select a result to load routes. Click anywhere on an airport pill to remove it. If a lookup fails, use **Retry** to reload only failed airports. Click a map destination to see operators by origin. Checked map labels are origins that are also destinations. Changing the month reloads routes for all selected airports.

`GET /api/routes/:code?month=1..12` makes two AeroDataBox route-statistics calls on a cache miss. The server keeps the representative date in the selected month and samples a second week 14 days earlier if the date is today or in the future, or 14 days later if it is in the past. CloudFront still caches successful results for seven days by airport and month; local development bypasses that cache.

Only destinations that survive filtering in both sample weeks are shown. Each sample needs an operator with a valid IATA code; unlisted operators also need a route average above 0.4 flights/day. The [passenger airline allowlist](server/passengerAirlines.js) keeps low-frequency scheduled routes. This filter does not verify ticket availability.

If a destination lacks a usable IATA code, the server matches its name against catalog municipalities and chooses the matching airport nearest the origin. This is an inference, not a confirmed airport code. Seaplane airports are excluded.

When comparing multiple origins, airports serving the same metro area count as one destination. The popup lists actual arrival airports and airlines; lines end at the airports. Metro mappings are bundled with the frontend (see [util/README.md](util/README.md)).
