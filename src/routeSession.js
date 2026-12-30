import { fetchRoutes } from './routesApi.js';
import { isSeaplaneDestination } from './airports.js';
import { metroForAirport } from './metroAirports.js';
import { months } from './travelMonth.js';

export function commonDestinations(results, origins = []) {
  if (!results.length) return [];
  const originCodes = origins.length ? origins.map(({ code }) => code) : results.map(({ origin }) => origin);
  const routesByOrigin = new Map(results.map(({ origin, destinations }) => [
    origin, new Map(destinations.filter(({ code, name }) => !isSeaplaneDestination(code, name))
      .map((airport) => [airport.code, airport])),
  ]));
  if (routesByOrigin.size !== originCodes.length || originCodes.some((code) => !routesByOrigin.has(code))) return [];
  const candidates = new Map([...routesByOrigin.values()].flatMap((routes) => [...routes]));
  // Staying at an origin needs no self-flight, but every other origin must reach it.
  // Prefer the selected origin's metadata so its marker does not move or duplicate.
  if (originCodes.length > 1) for (const airport of origins) candidates.set(airport.code, airport);
  const groups = new Map();
  for (const airport of candidates.values()) {
    if (isSeaplaneDestination(airport.code, airport.name)) continue;
    if (originCodes.length === 1 && airport.code === originCodes[0]) continue;
    const metro = originCodes.length > 1 ? metroForAirport(airport.code) : undefined;
    const key = metro ? `city:${metro.code}` : `airport:${airport.code}`;
    if (!groups.has(key)) groups.set(key, { metro, airports: [] });
    groups.get(key).airports.push(airport);
  }

  return [...groups.values()].flatMap(({ metro, airports }) => {
    const perOrigin = originCodes.map((origin) => airports.flatMap((airport) => {
      const isLocal = origin === airport.code;
      const route = routesByOrigin.get(origin).get(airport.code);
      if (!isLocal && !route) return [];
      const connection = { origin, isLocal, operators: isLocal ? [] : route.operators ?? [] };
      if (metro) connection.arrival = { code: airport.code, name: (isLocal ? airport : route).name, coordinates: airport.coordinates };
      return [connection];
    }));
    if (perOrigin.some((connections) => !connections.length)) return [];
    const connections = perOrigin.flat();
    // Two airports in the same city aren't evidence of nonstop service by themselves.
    if (connections.every(({ isLocal }) => isLocal)) return [];
    const { code, name, city, coordinates } = metro ?? airports[0];
    return [metro ? { kind: 'city', code, name, coordinates, connections } : { code, name, city, coordinates, connections }];
  });
}

// Responses exist only for the current selected origins/month. Removal, month
// changes, and explicit reloads discard them; this is UI state, not a route cache.
export function createRouteSession({ month, load = fetchRoutes, onUpdate }) {
  const entries = new Map();

  function snapshot() {
    const items = [...entries.values()];
    const origins = items.map(({ airport }) => airport);
    const loading = items.filter(({ state }) => state === 'loading');
    const errors = items.filter(({ state }) => state === 'error');
    const idle = items.filter(({ state }) => state === 'idle');
    const ready = items.length > 0 && items.every(({ state }) => state === 'ready');
    const results = ready ? items.map(({ result }) => result) : [];
    const destinations = commonDestinations(results, origins);
    let message = '';
    if (errors.length) message = 'Load failed';
    else if (loading.length) message = `Loading ${loading.map(({ airport }) => airport.code).join(', ')} routes…`;
    else if (idle.length) message = `Click ${idle.map(({ airport }) => airport.code).join(', ')} to load ${months[month - 1]} routes.`;
    else if (ready) {
      message = `${destinations.length} ${origins.length > 1 ? 'common ' : ''}nonstop destination${destinations.length === 1 ? '' : 's'}`;
    }
    return {
      origins, destinations, message, month, ready, busy: loading.length > 0,
      canRetry: errors.length > 0,
      errorDetails: errors.map(({ airport, error }) => `${airport.code}: ${error}`).join(' '),
      states: Object.fromEntries(items.map(({ airport, state }) => [airport.code, state])),
    };
  }
  const emit = () => onUpdate(snapshot());

  function setAirports(airports) {
    const codes = new Set(airports.map(({ code }) => code));
    for (const [code, entry] of entries) {
      if (!codes.has(code)) { entry.controller?.abort(); entries.delete(code); }
    }
    for (const airport of airports) {
      if (!entries.has(airport.code)) entries.set(airport.code, { airport, state: 'idle' });
    }
    emit();
  }

  function changeMonth(nextMonth) {
    if (month === nextMonth) return;
    month = nextMonth;
    for (const entry of entries.values()) {
      entry.controller?.abort();
      entry.controller = null;
      entry.result = null;
      entry.state = 'idle';
    }
    if (!entries.size) return emit();
    return Promise.all([...entries.keys()].map(activate));
  }

  async function activate(code) {
    const entry = entries.get(code);
    if (!entry) return;
    entry.controller?.abort();
    const controller = new AbortController();
    entry.controller = controller;
    entry.result = null;
    entry.error = '';
    entry.state = 'loading';
    const requestedMonth = month;
    const current = () => entries.get(code) === entry && entry.controller === controller
      && month === requestedMonth && !controller.signal.aborted;
    emit();
    try {
      const result = await load(code, requestedMonth, { signal: controller.signal });
      if (!current()) return;
      if (result.unmappedRoutes > 0) {
        console.warn('Some routes could not be mapped.', {
          origin: code, date: result.window.dateLocal,
          count: result.unmappedRoutes, destinations: result.unmappedDestinations ?? [],
        });
      }
      // Edge entries are keyed by origin and month, so their inferred years can differ.
      entry.result = result;
      entry.state = 'ready';
    } catch (error) {
      if (!current()) return;
      entry.state = 'error';
      entry.error = error instanceof Error ? error.message : 'Route lookup failed.';
    } finally {
      if (current()) { entry.controller = null; emit(); }
    }
  }

  function retryFailed() {
    const failed = [...entries].filter(([, entry]) => entry.state === 'error');
    return Promise.all(failed.map(([code]) => activate(code)));
  }

  return { setAirports, changeMonth, activate, retryFailed, snapshot };
}