import { AERODATABOX_URL, createRouteLookup, RouteError } from './routes.js';
import { findAirport } from '../src/airports.js';

const routeCacheControl = 'public, max-age=0, s-maxage=604800, stale-if-error=0';

function response(statusCode, body, cacheControl = 'no-store') {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheControl },
    body: JSON.stringify(body),
  };
}

function normalizeAirport(data, code) {
  const lat = data?.location?.lat;
  const lon = data?.location?.lon;
  if (data?.iata !== code || typeof data.fullName !== 'string' || !data.fullName.trim()
    || !Number.isFinite(lat) || Math.abs(lat) > 90
    || !Number.isFinite(lon) || Math.abs(lon) > 180) {
    throw new Error('Invalid airport response');
  }
  return {
    code,
    name: data.fullName,
    city: typeof data.municipalityName === 'string' ? data.municipalityName : '',
    coordinates: [lat, lon],
  };
}

// Shared by the local server and a future API Gateway / Lambda deployment.
// CloudFront caches successful route responses; Lambda checks two samples on a miss.
export function createHandler({
  apiKey = process.env.ADB_API_KEY, fetchImpl = fetch, timeoutMs = 8000,
  routeTimeoutMs = 90000, requestIntervalMs = 250, now = () => new Date(),
} = {}) {
  const lookupRoutes = createRouteLookup({ apiKey, fetchImpl, timeoutMs, routeTimeoutMs, requestIntervalMs, now });
  return async (event) => {
    const path = event.rawPath ?? event.path ?? '';
    const routeMatch = /^\/api\/routes\/([^/]+)$/.exec(path);
    if (routeMatch) {
      const method = event.requestContext?.http?.method ?? event.httpMethod;
      if (method !== 'GET') {
        const result = response(405, { error: 'Use GET for route lookup.' });
        result.headers.Allow = 'GET';
        return result;
      }
      const code = routeMatch[1].toUpperCase();
      const query = new URLSearchParams(event.rawQueryString ?? event.queryStringParameters ?? {});
      if (!/^[A-Z]{3}$/.test(code) || !findAirport(code)) return response(400, { error: 'Select a supported airport.' });
      if (query.getAll('month').length !== 1 || !/^(?:[1-9]|1[0-2])$/.test(query.get('month') ?? '')
        || [...query.keys()].some((key) => key !== 'month')) {
        return response(400, { error: 'Provide one month (1–12), without a year.' });
      }
      if (!apiKey) return response(503, { error: 'Flight lookup is not configured.' });
      try {
        return response(200, await lookupRoutes(code, Number(query.get('month')), event.signal), routeCacheControl);
      } catch (error) {
        return response(error instanceof RouteError ? error.statusCode : 502, {
          error: error instanceof RouteError ? error.message : 'Flight lookup failed. Click the airport to try again.',
        });
      }
    }
    const match = /^\/api\/airports\/([^/]+)$/.exec(path);
    if (!match) return response(404, { error: 'Not found.' });
    const method = event.requestContext?.http?.method ?? event.httpMethod;
    if (method !== 'GET') {
      const result = response(405, { error: 'Use GET for airport lookup.' });
      result.headers.Allow = 'GET';
      return result;
    }
    const code = match[1].toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return response(400, { error: 'Enter a three-letter airport code.' });
    if (!apiKey) return response(503, { error: 'Airport lookup is not configured.' });

    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const upstream = await fetchImpl(`${AERODATABOX_URL}/airports/iata/${code}`, {
        headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
        signal,
        redirect: 'error',
      });
      if (upstream.status === 204 || upstream.status === 404) {
        await upstream.body?.cancel();
        return response(200, { airport: null });
      }
      if (!upstream.ok) {
        await upstream.body?.cancel();
        // Never pass provider bodies, headers, or credentials back to the browser.
        if (upstream.status === 429) return response(503, { error: 'Airport lookup limit reached. Try again later.' });
        if (upstream.status === 401 || upstream.status === 403) {
          return response(503, { error: 'Airport lookup is unavailable. Check the server API key and subscription.' });
        }
        return response(502, { error: 'Airport service is unavailable. Try again.' });
      }
      return response(200, { airport: normalizeAirport(await upstream.json(), code) });
    } catch {
      return response(signal.aborted ? 504 : 502, {
        error: signal.aborted ? 'Airport lookup timed out. Try again.' : 'Airport lookup failed. Try again.',
      });
    }
  };
}

export const handler = createHandler();