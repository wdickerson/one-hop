# Airport catalog

Keep [our_airports.csv](../reference/airport-data/our_airports.csv) and the OurAirports [countries.csv](https://ourairports.com/data/countries.csv) and [regions.csv](https://ourairports.com/data/regions.csv) downloads together in the local airport-data directory. Run `npm run generate:airports` to regenerate the catalog. Commit the generated JSON; dev/build never regenerate it. The script does not download anything.

Include only active facilities with a three-letter IATA code and `scheduled_service=yes`, regardless of size. Exclude names containing “seaplane” (case-insensitive) and retain their codes separately so the route map can ignore them even if the provider uses a different name. Build `location` from municipality and the resolved ISO region and country names (e.g. Sacramento, California, USA), omitting missing or duplicate parts. All joins happen during regeneration.

[airport-overrides.js](airport-overrides.js) contains identifier-specific exclusions. Closed/unknown facility types and malformed IATA codes are always excluded. Missing names or invalid coordinates on an otherwise eligible record fail generation. Ambiguous scheduled-service IATA codes fail for manual review.

The source is [OurAirports public-domain data](https://ourairports.com/data/). Output metadata records the input file's modification time, not a verified publication date. Generation reports additions/removals and is deterministic for unchanged input and overrides.

## Metro groups

Download the pinned [airportsdata Multi Airport Cities CSV](https://raw.githubusercontent.com/mborsetti/airportsdata/v20261229/airportsdata/iata_macs.csv) as `reference/airport-data/iata_macs.csv`. Run `node util/generate-metros.js` after generating the airport catalog. It uses only local files, adds EWR to NYC as a One Hop override, ignores airports outside the catalog, and places each city marker at the center of the retained airports.

Commit the [generated frontend data](../src/metroAirportsData.json) with the [airportsdata MIT notice](../public/third-party/airportsdata-LICENSE.txt). Neither the app nor its build fetches or regenerates the CSV.