import { setTimeout as delay } from 'node:timers/promises';
import { findAirport, isSeaplaneDestination } from '../src/airports.js';
import { findAirportByMunicipality } from './municipalityLookup.js';
import { scheduledPassengerAirlines } from './passengerAirlines.js';
import { pairedSampleDate, resolveTravelMonth } from './travelMonth.js';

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

function normalizeSample(routes, origin, originCoordinates) {
  const destinations = new Map();
  const unmappedDestinations = [];
  for (const route of routes) {
    if (!Number.isFinite(route?.averageDailyFlights) || route.averageDailyFlights < 0) {
      throw new RouteError(502, 'Flight service returned an invalid route summary.');
    }
    if (route.averageDailyFlights === 0) continue;
    // Frequency is reported for the whole route, not for each operator.
    const eligibleOperators = normalizeOperators(Array.isArray(route.operators) ? route.operators : [])
      .filter(({ iata }) => route.averageDailyFlights > 0.4 || scheduledPassengerAirlines.has(iata));
    if (!eligibleOperators.length) continue;
    const airport = route.destination;
    const iata = typeof airport?.iata === 'string' ? airport.iata.trim().toUpperCase() : '';
    if (isSeaplaneDestination(iata, airport?.name)) continue;
    const explicit = /^[A-Z]{3}$/.test(iata);
    const destination = explicit ? destinationAirport(airport, iata)
      : findAirportByMunicipality(airport?.name, originCoordinates);
    if (!destination) {
      unmappedDestinations.push({
        iata: iata || null,
        icao: typeof airport?.icao === 'string' ? airport.icao : null,
        name: typeof airport?.name === 'string' ? airport.name : null,
        reason: explicit ? 'No usable coordinates in the response or catalog' : 'Missing or invalid IATA code',
      });
      continue;
    }
    if (destination.code === origin) continue;
    const previous = destinations.get(destination.code);
    destinations.set(destination.code, {
      airport: !explicit && previous?.explicit ? previous.airport : destination,
      explicit: explicit || (previous?.explicit ?? false),
      operators: normalizeOperators([...(previous?.operators ?? []), ...eligibleOperators]),
    });
  }
  return { destinations, unmappedDestinations };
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
    const today = now();
    const window = resolveTravelMonth(month, today);
    const sampleDates = [window.dateLocal, pairedSampleDate(window.dateLocal, today)];
    const signal = AbortSignal.any([AbortSignal.timeout(routeTimeoutMs), ...(clientSignal ? [clientSignal] : [])]);
    const pair = new AbortController();
    const pairSignal = AbortSignal.any([signal, pair.signal]);
    const originCoordinates = findAirport(code)?.coordinates;
    try {
      // Both weeks are required. Share the existing request throttle and deadline.
      const [primary, comparison] = await Promise.all(sampleDates.map(async (date) => {
        const routes = await fetchRouteSummary(`/airports/iata/${code}/stats/routes/daily/${date}`, pairSignal);
        return normalizeSample(routes, code, originCoordinates);
      }));
      signal.throwIfAborted();
      const destinations = [];
      for (const [destinationCode, first] of primary.destinations) {
        const second = comparison.destinations.get(destinationCode);
        if (!second) continue;
        const { code, coordinates, name, city } = (first.explicit || !second.explicit ? first : second).airport;
        destinations.push({ code, coordinates, name, city, operators: normalizeOperators([...first.operators, ...second.operators]) });
      }
      const unmappedDestinations = [...primary.unmappedDestinations, ...comparison.unmappedDestinations];
      return {
        origin: code, month, window, sampleDates, unmappedRoutes: unmappedDestinations.length, unmappedDestinations,
        destinations: destinations.sort((a, b) => a.code.localeCompare(b.code)),
      };
    } catch (error) {
      if (clientSignal?.aborted) throw new RouteError(499, 'Request cancelled.');
      if (signal.aborted) throw new RouteError(504, 'Flight lookup timed out. Click the airport to try again.');
      throw error;
    } finally {
      pair.abort();
    }
  };
}