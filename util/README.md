# Airport catalog

Run `npm run generate:airports` explicitly after replacing [our_airports.csv](../reference/airport-data/our_airports.csv). Commit the generated JSON; dev/build never regenerate it. No downloads or API calls.

Include active facilities with a three-letter IATA code and either scheduled airline service or medium/large airport type. This deliberately admits some seasonal/charter/general-aviation airports; it does not guarantee passenger service on a given date. Small airports, seaplane bases, and heliports require scheduled service or an explicit inclusion.

[airport-overrides.js](airport-overrides.js) contains identifier-specific exceptions. Closed/unknown facility types and malformed IATA codes are always excluded. Missing names or invalid coordinates on an otherwise eligible record fail generation. Duplicate IATA codes prefer scheduled service; ambiguous ties fail for manual review. Names/city codes are never treated as airport codes.

The source is [OurAirports public-domain data](https://ourairports.com/data/). Output metadata records the input file's modification time, not a verified publication date. Generation reports additions/removals and is deterministic for unchanged input and overrides.