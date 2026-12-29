
A single-page web app that shows shared direct-flight airports from a user's selection of airports. Plan a trip with friends around the world where everyone can fly direct.

## Overview

The app is mostly a map view. There is an input where a user can select a number of airports by their airport code. They also must select a date. They click submit, and the map updates to show the common direct flights.

We will build this app iteratively together, taking small steps.

The app will ultimately be hosted at https://onehop.littleapp.io, but we will work on cloud deployment after building a local prototype

## Version 1

Show the map, using Leaflet and free tile provider. (Ie, https://tile.openstreetmap.org/{z}/{x}/{y}.png).

Choose 15 airports and make some dummy data about their connections. You can research to make it realistic. Make sure to use SEA, MEM, LGA, DCA, ROA, and XNA in the dummy data. We will be incorporating an airline data API in a later version to get real data. For now, keep the data you need in a JSON file or a js object, but keep in mind that the data model will change substantially later.

Add an input bar: "Select two or more airports". When a user types in a valid three-character code, the airport pops up for them to select. The selected airports appear as pills in the input bar. The selected Airports are highlighted on the map once they are selected.

Add a date selector.

Stop there for now. Do not yet show shared direct destinations, and do not offer a "search" button.

## Version 2

Integrate with the AeroDataBox API. The API should:

1. It accepts a three letter code and returns whether or not this is a valid airport code (required for the User's airport selection step)
2. It accepts an airport code and a date and returns all direct flights departing from that airport on that date.

For now, stop at airport selection. We will implement the shared direct flight display in a later version.

Implement a backend (which will later be a lambda on AWS), so that the browser never needs to know the AeroDataBox api key (which is in the .env file). Later, the backend will include some caching, but not yet.

## Version 3

Improve Airport code validation so that it doesn't require an API call.

Airport codes which plausibly have passenger service should be accepted. Others should be rejected by the frontend.

Use airport-data in the reference folder. Make a script that will run one-off to convert this into necessary JSON to be bundled with the frontend.

## Version 4

Change the date selector to be a month selector. My API only gives me schedules 180 days in the future and 180 days in the past, so year should not be selectable. Depending on the month the user selects, we will either look at historical data (up to 180 days in the past) or future date (up to 180 days in the future).

Do not implement the API call to get the routes yet.

## Version 5

Imlement the direct-flight lookups.

When a user clicks an airport, make the call to the backend to determine it's direct flights. Update the map to show all of the direct flights available.

If the user adds another airports, make the call to the backend for that airport. the frontend is responsible for processing the two (or more) responses and updating the map to only show common direct flights shared by the selected airports.

Have the month dropdown default to 3 months in the future on page load, so the month can never be unselected. 

There will not be a search button. Clicking the airport is the only thing that triggers the call to the backend. The call to the backend will only ever include one airport and one month (not year). The backend is responsible for figuring out the year to use to adhere to the 180 day past/future limit.

There should be nice looing arches between the origins and destination airports. Each origin airport gets its own color.

We will implement caching in a future version. The cache should be keyed on airport and month, and last 7 days. But we will implement this later.

## Version 6

Switch the direct-flight lookup to GET /airports/iata/{airport}/stats/routes/daily/{dateLocal}.

The backend should pick a single date in the month selected by the user. Choose the year and day so that the date is less than 180 days in the future or less than 180 days in the past.

Make just one AeroDataBox API call for that airport and date. Do not scan the month or make additional calls to fill in missing results.

This endpoint returns routes from the seven days before the chosen date. That is close enough for now; we do not need to find every route operating during the month.

Keep the frontend behavior the same: show the common destinations and colored arches for the selected airports.

## Version 7

Make the route arches much thinner, so they don't block the map so much.

When the user clicks one of the common destinations, open a tooltip popup that shows the operators from each origin airport. Keep the styling simple/light/minimal, so the tooltip doesn't have to be huge

An origina airport might also be a destination airport. To accomodate this, make the origin airport label much simpler (no color-filled outline) if it is not a valid destination. Make color-filled with a little check if it is a valid destination airport. (Ie, SEA/SMF/FLL. SEA is both an origin and a destination, while SMF and FLL are only origins).

## Version 8

Sometimes private charters sneak in and make an airport seem like it has destinations that aren't actually for purchase. To reduce this:

1) Require "iata" in the operators field to consider the destination valid (ie             "operators": [
                {
                    "name": "NetJets Aviation",
                    "iata": "1I",
                    "icao": "EJA"
                }
            ])

2) Require averageDailyFlights to be greater than .4 *if the operator is not in an allow-list*. You will need to make the operator allowlist. The allowlist should be relatively comprehensive. This will try to exclude small charters, while not excluding once-weekly flights on commercial airlines.

## Version 9

Changing the month dropdown should automatically fire off all necessary backend calls automatically without the user needing to click each airport.

## Version 10

A CloudFormation template is included in the infrastructure directory to deploy this app to https://onehop.littleapp.io

A push to github triggers codepipeline to deploy the frontend and/or backend as needed.
