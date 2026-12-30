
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

## Version 11

Implement a frontend "search" that shows potential airports once the user has typed three letters. Search on airport code, airport name, and city name.

## Version 12

Use the iso-country, iso-region, and municipality to create a readable location property in data/airports.json. Ie, SMF should be Sacramento, California, USA.

Change the script that generates airports.json from our_airports.csv to accomplish this. Do all of this in the pre-processing script; no iso data lookups at runtime.

Use only airports which our_airports.csv as having scheduled service (stricter requirement than before; this should eliminate a lot of airports.)

## Version 13

Keep the airport input and the month input in the same box (no gap between), but add some visiual distinction between them

Add custom styling to the month dropdown, so it matcher the other styling

Put selected airport pills in a row below the input, and make them a little smaller

Instead of: "237 destinations · June 2027 · 7-day sample. Some routes could not be mapped."

Say "237 nonstop destinations" if only one airport is selected. Say "237 common nonstop destinations" if more than one airport selected

Add a "OneHop" logo and an "About" link. The about link opens a pop up that doesn't cover the entire app. It describes the app concisely.

Add a very small and subtle overlay to the bottom center of the map that says "Created by William Dickerson
| littleapp.io" Look at menu.littleapp.io (online) and make it as similar as possible. Use the fontawesome icons for linkedin and github

## Version 14

Move the OneHop logo and "About" link to the top right, so the input area can move up. The OneHop logo and "About" link should be in the same overlay section (no space between)

When airports are selected, they should appear on a row at the bottom of the input area (within the white background). The status and destination count should appear on the far right of this row. The airport pills should scroll horizontally when they reach a certain length.

"Airport or city" placeholder text should say "Select two or more airpots to see common destinations"

"OneHop" next to the logo should disappear below a certain screen width, and the About link should wrap right below the logo at the same time.

## Version 15

Make the input area (no airport selected) and the OneHop logo area the same height. Split the difference between them.

Make the Created By footer overlay a little bigger.

Make the selected airport row and pills a little smaller.

## Version 16

Change the default zoom to be zoomed in one more notch. Change placeholder text to "Select one or more airports..."

Make "About" link smaller when it shifts to the narrow screen view

## Version 17

Cache route lookups in the existing CloudFront distribution. Key the cache on airport code and month only, not the year or sample date. If the calendar shifts while a result is cached, keep using it until it expires.

On a cache hit, return the result without calling API Gateway, Lambda, or AeroDataBox. On a cache miss, use the existing backend lookup, which makes one AeroDataBox call.

Set the CloudFront TTL to seven days (604,800 seconds) for successful responses, including empty results. Do not cache errors or serve expired results.

Do not add DynamoDB or any other cache service.

## Version 18

Improve/simplify the layout:

Remove the OneHop / About section. Instead, include two additions in the footer overlay. So, it should be "[Logo] About OneHop | Created by William Dickerson [Social logos] | littleapp.io". Move the footer overlay to the far bottom left, and move the zoom controls to the far top right. This should minimize rearranging for small screens.

## Version 19

On a narrow screen (under 660px), hide "Created by William Dickerson [social logos] |" from the footer overlay. Instead, only on a narrow screen, add "Created by William Dickerson [social logos]" to the bottom center of the about popup.

## Version 20

Make sure the Footer Overlay doesn't "jump up" when the screen is narrow. There should not need to be anything special at 790 px now.

Make "About OneHop" and "littleapp.io" links use consistent styling, and they shouldn't change for "visited"

Make the zoom controls have styling consistent with the input area, and consistent with the footer overlay (consider color, corner radius, shadow, etc. Footer overlay should stay intentionally more subtle and flatter.

## Version 21

Ensure that search works on mobile as soon as the third (and subsequent) character is entered.

## Version 22

Do not zoom out to full zoom-out when an airport is slected. Zoom out to show more of the destinations, but only zoom out partially, even if not all destinations are immediately shown.

## Version 23

On narrow screens, show only "[Logo] About OneHop" on the footer overlay. Move the "littleapp.io" link next to "Create by..." on narrow screens. Keep the current transition point.

Add a favico (the same OneHop logo) icon using best practices.

## Version 24

Address the issue where AeroDataBox sometimes returns destinations without IATA codes.

On the backend, if a destination does not have an IATA code, infer the airport. Do this by:

Searching for airports which have a municipality name that is an exact match (case insensitive) to the destination name the ADB provides. If there are multiple, take the one closest in proximity to the origin airport, using latitude and longitude of both airports.

To make this efficient, sort airports by their municipality name in the backend once, so the search can be binary. You can do the sort offline with a utility script, if preferred.

The backend will now need to know about the airport list, obviously.

If an airport name contains "seaplane" (case insensitive), exclude it during the pre-processing phase. They do not need to be searchable/clickable.

## Version 25

Improve styling of Selected Airport row on mobile safari. On mobile safari, less than 2 airport pills fit, so scrolling is required almost immediately, while the common destination bar gets way too much room. It seems to be a browser specific thing, because it doesn't happen on desktop safari or mobile chrome. 

On narrow screens, make the input area take up the whole width (leave existing padding), and move the zoom controls to just below it (staying on the right). This will give a little more horizontal room. Put the "X" a little closer to the airport code in the airport pills, so they can be a little narrower.

## Version 26

Remove the functionality that clicking the activated airport pill retries the fetch. Instead, have clicking/tapping any part of the pill remove it. It should be just one button, but visually it should look how it does now (maintain the responsive behavior, too).

If there is an error, replace the destination count with a short error message and rety button.

Do not let the destination count text wrap to a new line (it does now on a narrow mobile phone). Probably remove the max width to accomplish this.

## Version 27

Address cases of one-off flights and diversions appearing in results. (For example, ITA diverted a flight from Rome to Memphis in August; it shows in the results).

To accomplish this, have the backend make two queries to ADB for each airport/month. If in the future, take a date two weeks prior; if in the past, take a date two weeks later. Then, only report destinations that appear in both query results. This should happen after the airport code is inferred for missing codes.

Caching sould remaing the same.

## Version 28

Treat cities with multiple airports as common destinations. For example, if SEA has nonstop flights to JFK and MEM has nonstop flights to LGA, show NYC · New York as one common destination. Include JFK, LGA, and EWR in the New York group.

Use the airportsdata Multi Airport Cities dataset. Generate a small JSON file with a one-off script, using a pinned version of the dataset and an explicit override to add EWR to NYC. Keep the generated data and its license notice with the frontend. Keep city codes distinct from airport codes, since a code like DFW can mean both.

When two or more origins are selected, group destinations by city and count each common city once. Airports outside a city group still match by airport code. When only one origin is selected, keep showing individual airports.

Show one marker for each common city. Its popup should list the actual arrival airports and airlines for each origin, and route lines should still end at the airports where the flights land.

Keep the backend’s two-week check at the individual airport level. Do the city grouping in the frontend after that check. Do not add runtime data lookups, API calls, or caching changes.

## Version 29

Remove the sticky labels of the City groups.

When a City group (like NYC of DFW) is a destination, there is a sticky label. Remove it. Don't treat it any differently than other destinations. As is, at a glance it looks like only those labels are the common destinations.

If multiple airports appear in a tooltip, under the city header, add a line that says "[! icon] Multiple airports shown"
