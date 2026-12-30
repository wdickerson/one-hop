import { setTimeout as delay } from 'node:timers/promises';
import { findAirport, isSeaplaneDestination } from '../src/airports.js';
import { findAirportByMunicipality } from './municipalityLookup.js';
import { scheduledPassengerAirlines } from './passengerAirlines.js';
import { resolveTravelMonth } from './travelMonth.js';

export const AERODATABOX_URL = 'https://api.aerodatabox.com';

export class RouteError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function destinationAirport(data, code) {
  const known = findAirport(code);
  const lat = data.location?.lat;
  const lon = data.location?.lon;
  const coordinates = Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180
    ? [lat, lon] : known?.coordinates;
  if (!coordinates) return null;
  return {
    code, coordinates,
    name: typeof data.name === 'string' ? data.name : known?.name ?? code,
    city: typeof data.municipalityName === 'string' ? data.municipalityName : known?.city ?? '',
  };
}

function normalizeOperators(operators) {
  const unique = new Map();
  for (const operator of operators) {
    const name = typeof operator?.name === 'string' ? operator.name.trim() : '';
    const iata = typeof operator?.iata === 'string' ? operator.iata.trim().toUpperCase() : '';
    const icao = typeof operator?.icao === 'string' ? operator.icao.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{2}$/.test(iata)) continue;
    const validIcao = /^[A-Z]{3}$/.test(icao) ? icao : '';
    const previous = unique.get(iata);
    const icaoCode = validIcao || previous?.icao;
    unique.set(iata, {
      name: (name && name !== iata ? name : previous?.name) || iata,
      iata,
      ...(icaoCode ? { icao: icaoCode } : {}),
    });
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function createRouteLookup({ apiKey, fetchImpl, now, timeoutMs, routeTimeoutMs, requestIntervalMs }) {
  // Shared across route requests handled by this process. This limits request
  // starts, not responses, and stores no route data. No retries or caching.
  let nextRequestAt = 0;
  async function fetchRouteSummary(path, signal) {
    signal.throwIfAborted();
    const wait = Math.max(0, nextRequestAt - Date.now());
    nextRequestAt = Date.now() + wait + requestIntervalMs;
    if (wait) await delay(wait, undefined, { signal });
    signal.throwIfAborted();
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
    let result;
    try {
      result = await fetchImpl(`${AERODATABOX_URL}${path}`, {
        headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
        redirect: 'error', signal: requestSignal,
      });
      if (result.status === 204) return [];
      if (!result.ok) {
        await result.body?.cancel();
        if (result.status === 429) throw new RouteError(503, 'Flight service limit reached. Try again later.');
        if (result.status === 401 || result.status === 403) {
          throw new RouteError(503, 'Flight service unavailable. Check the server API key and subscription.');
        }
        throw new RouteError(502, 'Flight service could not provide the requested route summary.');
      }
      const body = await result.json();
      if (!Array.isArray(body?.routes)) {
        throw new RouteError(502, 'Flight service returned an invalid route summary.');
      }
      return body.routes;
    } catch (error) {
      if (requestSignal.aborted) throw new RouteError(504, 'Flight lookup timed out. Click the airport to try again.');
      if (error instanceof RouteError) throw error;
      throw new RouteError(502, 'Flight lookup failed. Click the airport to try again.');
    }
  }

  return async (code, month, clientSignal) => {
    const window = resolveTravelMonth(month, now());
    const signal = AbortSignal.any([AbortSignal.timeout(routeTimeoutMs), ...(clientSignal ? [clientSignal] : [])]);
    const originCoordinates = findAirport(code)?.coordinates;
    const destinations = new Map();
    const explicitCodes = new Set();
    const unmappedDestinations = [];
    try {
      // Exactly one provider request. Empty/partial results must not trigger a
      // month scan, airport metadata lookup, retry, or another sample date.
      const routes = await fetchRouteSummary(`/airports/iata/${code}/stats/routes/daily/${window.dateLocal}`, signal);
      signal.throwIfAborted();
      for (const route of routes) {
        if (!Number.isFinite(route?.averageDailyFlights) || route.averageDailyFlights < 0) {
          throw new RouteError(502, 'Flight service returned an invalid route summary.');
        }
        if (route.averageDailyFlights === 0) continue;
        // Frequency is reported for the whole route, not for each operator.
        // At low frequencies only allowlisted operators provide evidence of service.
        const eligibleOperators = normalizeOperators(Array.isArray(route.operators) ? route.operators : [])
          .filter(({ iata }) => route.averageDailyFlights > 0.4 || scheduledPassengerAirlines.has(iata));
        if (!eligibleOperators.length) continue;
        const airport = route.destination;
        const iata = typeof airport?.iata === 'string' ? airport.iata.trim().toUpperCase() : '';
        if (isSeaplaneDestination(iata, airport?.name)) continue;
        const validIata = /^[A-Z]{3}$/.test(iata);
        const destination = validIata ? destinationAirport(airport, iata)
          : findAirportByMunicipality(airport?.name, originCoordinates);
        if (!destination) {
          unmappedDestinations.push({
            iata: iata || null,
            icao: typeof airport?.icao === 'string' ? airport.icao : null,
            name: typeof airport?.name === 'string' ? airport.name : null,
            reason: validIata ? 'No usable coordinates in the response or catalog' : 'Missing or invalid IATA code',
          });
          continue;
        }
        if (destination.code === code) continue;
        const previous = destinations.get(destination.code);
        const operators = normalizeOperators([
          ...(previous?.operators ?? []),
          ...eligibleOperators,
        ]);
        // A provider-coded destination takes precedence over inferred metadata.
        const { code: destinationCode, coordinates, name, city } = !validIata && explicitCodes.has(destination.code)
          ? previous : destination;
        if (validIata) explicitCodes.add(destinationCode);
        destinations.set(destinationCode, { code: destinationCode, coordinates, name, city, operators });
      }
    } catch (error) {
      if (clientSignal?.aborted) throw new RouteError(499, 'Request cancelled.');
      if (signal.aborted) throw new RouteError(504, 'Flight lookup timed out. Click the airport to try again.');
      throw error;
    }
    return {
      origin: code, month, window, unmappedRoutes: unmappedDestinations.length, unmappedDestinations,
      destinations: [...destinations.values()].sort((a, b) => a.code.localeCompare(b.code)),
    };
  };
}