import { fetchRoutes } from './routesApi.js';
import { isSeaplaneDestination } from './airports.js';
import { months } from './travelMonth.js';

export function commonDestinations(results, origins = []) {
  if (!results.length) return [];
  const originCodes = origins.length ? origins.map(({ code }) => code) : results.map(({ origin }) => origin);
  const routesByOrigin = new Map(results.map(({ origin, destinations }) => [
    origin, new Map(destinations.map((airport) => [airport.code, airport])),
  ]));
  if (routesByOrigin.size !== originCodes.length || originCodes.some((code) => !routesByOrigin.has(code))) return [];
  const candidates = new Map(results.flatMap(({ destinations }) => destinations.map((airport) => [airport.code, airport])));
  // Staying at an origin needs no self-flight, but every other origin must reach it.
  // Prefer the selected origin's metadata so its marker does not move or duplicate.
  if (originCodes.length > 1) for (const airport of origins) candidates.set(airport.code, airport);
  const common = [];
  for (const airport of candidates.values()) {
    // CloudFront may still serve responses created before the catalog filter shipped.
    if (isSeaplaneDestination(airport.code, airport.name)) continue;
    if (originCodes.length === 1 && airport.code === originCodes[0]) continue;
    if (!originCodes.every((code) => code === airport.code || routesByOrigin.get(code).has(airport.code))) continue;
    const { code, name, city, coordinates } = airport;
    common.push({
      code, name, city, coordinates,
      connections: originCodes.map((origin) => ({
        origin, isLocal: origin === code,
        operators: origin === code ? [] : routesByOrigin.get(origin).get(code).operators ?? [],
      })),
    });
  }
  return common;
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
    if (errors.length) message = errors.map(({ airport, error }) => `${airport.code}: ${error}`).join(' ');
    else if (loading.length) message = `Loading ${loading.map(({ airport }) => airport.code).join(', ')} routes…`;
    else if (idle.length) message = `Click ${idle.map(({ airport }) => airport.code).join(', ')} to load ${months[month - 1]} routes.`;
    else if (ready) {
      message = `${destinations.length} ${origins.length > 1 ? 'common ' : ''}nonstop destination${destinations.length === 1 ? '' : 's'}`;
    }
    return {
      origins, destinations, message, month, busy: loading.length > 0,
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
      entry.error = error instanceof Error ? error.message : 'Route lookup failed. Click the airport to try again.';
    } finally {
      if (current()) { entry.controller = null; emit(); }
    }
  }

  return { setAirports, changeMonth, activate, snapshot };
}