import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { createHandler } from '../server/handler.js';
import { airportMiddleware } from '../server/local.js';
import { findAirport } from '../src/airports.js';
import { routeSummary } from './fixtures/routes.js';

const event = (code = 'SEA', query = 'month=3') => ({ rawPath: `/api/routes/${code}`, rawQueryString: query, requestContext: { http: { method: 'GET' } } });
const handlerWith = (fetchImpl, extra = {}) => createHandler({
  apiKey: 'test-secret', fetchImpl, requestIntervalMs: 0, now: () => new Date('2026-12-29T12:00:00Z'), ...extra,
});

test('intersects inferred destinations and drops routes unique to either sample', async (t) => {
  const fetchImpl = t.mock.fn(async (url) => Response.json({ routes: url.endsWith('/2027-03-15') ? [
    routeSummary('', { destination: { name: 'rOaNoKe', location: { lat: 0, lon: 0 } } }),
    routeSummary('', { destination: { name: 'Memphis' } }),
    routeSummary('ORF', { destination: { iata: 'ORF', name: 'Provider airport', location: { lat: 30, lon: -70 } } }),
    routeSummary('LKE', { destination: { iata: 'LKE', name: 'Lake Union', location: { lat: 47, lon: -122 } } }),
    routeSummary('', { destination: { name: 'Seattle SEAPLANE' } }),
  ] : [
    routeSummary('ROA', { destination: { iata: 'ROA' } }),
    routeSummary('', { destination: { name: 'Norfolk' } }),
    routeSummary('PDX'),
    routeSummary('LKE'),
  ] }));
  const response = await handlerWith(fetchImpl)(event());
  assert.equal(response.statusCode, 200);
  const data = JSON.parse(response.body);
  assert.deepEqual(data.destinations.map(({ code }) => code), ['ORF', 'ROA']);
  assert.deepEqual(data.destinations[1].coordinates, findAirport('ROA').coordinates);
  assert.equal(data.destinations[1].name, findAirport('ROA').name);
  assert.deepEqual(data.destinations[0].coordinates, [30, -70]);
  assert.equal(data.destinations[0].name, 'Provider airport');
  assert.equal(data.unmappedRoutes, 0);
  assert.equal(fetchImpl.mock.calls.length, 2);
});

test('future lookups sample 14 days earlier, deduplicate operators, and allow edge caching', async (t) => {
  const fetchImpl = t.mock.fn(async (url, options) => {
    assert.equal(options.headers['X-Api-Key'], 'test-secret');
    assert.equal(options.redirect, 'error');
    if (url.endsWith('/2027-03-01')) return Response.json({ routes: [
      routeSummary('LHR', { operators: [{ name: 'Another airline', iata: 'A1' }] }),
      routeSummary('ROA'),
    ] });
    assert.equal(url, 'https://api.aerodatabox.com/airports/iata/SEA/stats/routes/daily/2027-03-15');
    return Response.json({ routes: [
      routeSummary('LHR'), routeSummary('LHR', { operators: [
        { name: 'Test airline', iata: ' zz ' }, null,
      ] }),
      routeSummary('ROA', { destination: { iata: 'ROA' } }),
      routeSummary('XNA', { averageDailyFlights: 0 }), routeSummary('SEA'),
      routeSummary('ZZZ', { destination: { iata: 'ZZZ' } }),
      routeSummary('', { destination: { icao: 'KTST', name: 'Test Airfield' } }),
    ] });
  });
  const handler = handlerWith(fetchImpl);
  const response = await handler(event());
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Cache-Control'], 'public, max-age=0, s-maxage=604800, stale-if-error=0');
  const data = JSON.parse(response.body);
  assert.deepEqual(data.destinations.map(({ code }) => code), ['LHR', 'ROA']);
  assert.deepEqual(data.destinations[0].operators, [
    { name: 'Another airline', iata: 'A1' }, { name: 'Test airline', iata: 'ZZ' },
  ]);
  assert.equal(data.unmappedRoutes, 2);
  assert.deepEqual(data.unmappedDestinations, [
    { iata: 'ZZZ', icao: null, name: null, reason: 'No usable coordinates in the response or catalog' },
    { iata: null, icao: 'KTST', name: 'Test Airfield', reason: 'Missing or invalid IATA code' },
  ]);
  assert.ok(data.destinations.find(({ code }) => code === 'ROA').coordinates.every(Number.isFinite));
  assert.equal(data.window.year, 2027);
  assert.equal(data.window.dateLocal, '2027-03-15');
  assert.equal(data.window.fromDate, '2027-03-08');
  assert.equal(data.window.toDate, '2027-03-14');
  assert.deepEqual(data.sampleDates, ['2027-03-15', '2027-03-01']);
  assert.deepEqual(fetchImpl.mock.calls.map(({ arguments: [url] }) => url), data.sampleDates.map(
    (date) => `https://api.aerodatabox.com/airports/iata/SEA/stats/routes/daily/${date}`,
  ));
  assert.ok(!response.body.includes('test-secret'));
  await handler(event());
  assert.equal(fetchImpl.mock.calls.length, 4);
});

test('historical lookups sample 14 days later; an empty comparison produces cacheable empty results', async (t) => {
  for (const status of [200, 204]) {
    const fetchImpl = t.mock.fn(async (url) => {
      if (url.endsWith('/2026-08-15')) return Response.json({ routes: [
        routeSummary('FCO', { operators: [{ name: 'ITA Airways', iata: 'AZ' }], averageDailyFlights: 1 / 7 }),
      ] });
      assert.equal(url, 'https://api.aerodatabox.com/airports/iata/MEM/stats/routes/daily/2026-08-29');
      return status === 204 ? new Response(null, { status }) : Response.json({ routes: [] });
    });
    const response = await handlerWith(fetchImpl)(event('MEM', 'month=8'));
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['Cache-Control'], 'public, max-age=0, s-maxage=604800, stale-if-error=0');
    const data = JSON.parse(response.body);
    assert.equal(data.window.dateLocal, '2026-08-15');
    assert.equal(data.window.period, 'historical');
    assert.deepEqual(data.sampleDates, ['2026-08-15', '2026-08-29']);
    assert.deepEqual(data.destinations, []);
    assert.deepEqual(fetchImpl.mock.calls.map(({ arguments: [url] }) => url.split('/').at(-1)), data.sampleDates);
  }
});

test('passenger route filtering requires IATA and exempts only allowlisted operators from the strict threshold', async (t) => {
  const netJets = { name: 'NetJets Aviation', iata: '1I', icao: 'EJA' };
  const airline = { name: 'Alaska Airlines', iata: ' as ' };
  const regional = { name: 'Cape Air', iata: '9K' };
  const weekly = 1 / 7;
  const fetchImpl = t.mock.fn(async () => Response.json({ routes: [
    routeSummary('ATL', { operators: [{ name: 'ICAO only', icao: 'EJA' }] }),
    routeSummary('SFO', { operators: [{ name: 'Invalid IATA', iata: 'ABC' }] }),
    routeSummary('EWR', { operators: null }),
    routeSummary('PHX', { operators: [netJets], averageDailyFlights: weekly }),
    routeSummary('LAX', { operators: [netJets], averageDailyFlights: 0.4 }),
    routeSummary('DEN', { operators: [netJets], averageDailyFlights: 0.401 }),
    routeSummary('SMF', { operators: [netJets, airline], averageDailyFlights: weekly }),
    routeSummary('SMF', { operators: [netJets], averageDailyFlights: weekly }),
    routeSummary('BOS', { operators: [regional], averageDailyFlights: 0.4 }),
    routeSummary('ORD', { operators: [airline], averageDailyFlights: 0 }),
    routeSummary('ZZZ', { operators: [], destination: { iata: 'ZZZ' } }),
  ] }));
  const response = await handlerWith(fetchImpl)(event());
  assert.equal(response.statusCode, 200);
  const { destinations, unmappedRoutes } = JSON.parse(response.body);
  assert.deepEqual(destinations.map(({ code, operators }) => [code, operators.map(({ iata }) => iata)]), [
    ['BOS', ['9K']], ['DEN', ['1I']], ['SMF', ['AS']],
  ]);
  assert.equal(unmappedRoutes, 0);
  assert.equal(fetchImpl.mock.calls.length, 2);
});

test('rejects missing/multiple/invalid months, years, invalid airports and wrong methods before API access', async (t) => {
  const fetchImpl = t.mock.fn();
  const handler = handlerWith(fetchImpl);
  for (const query of ['', 'month=0', 'month=13', 'month=3&year=2027', 'month=3&month=4', 'month=3&airport=MEM', 'month=3.5']) {
    assert.equal((await handler(event('SEA', query))).statusCode, 400);
  }
  for (const code of ['SEA,MEM', 'S3A', 'NYC']) assert.equal((await handler(event(code))).statusCode, 400);
  assert.equal((await handler({ ...event(), requestContext: { http: { method: 'POST' } } })).statusCode, 405);
  assert.equal((await handlerWith(fetchImpl, { apiKey: '' })(event())).statusCode, 503);
  assert.equal(fetchImpl.mock.calls.length, 0);
});

test('provider failures and malformed summaries never retry or leak credentials', async (t) => {
  for (const status of [401, 403, 404, 429, 500]) {
    const fetchImpl = t.mock.fn(async () => new Response('test-secret', { status }));
    const response = await handlerWith(fetchImpl)(event());
    assert.equal(response.statusCode, [404, 500].includes(status) ? 502 : 503);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.ok(!response.body.includes('test-secret'));
    assert.equal(JSON.parse(response.body).destinations, undefined);
    assert.equal(fetchImpl.mock.calls.length, 2);
  }
  for (const body of [{ departures: [] }, { routes: null }, { routes: {} }, { routes: [null] }, { routes: [routeSummary('LHR', { averageDailyFlights: -1 })] }]) {
    const fetchImpl = t.mock.fn(async () => Response.json(body));
    assert.equal((await handlerWith(fetchImpl)(event())).statusCode, 502);
    assert.equal(fetchImpl.mock.calls.length, 2);
  }
  const networkFailure = t.mock.fn(async () => { throw new Error('test-secret'); });
  const failure = await handlerWith(networkFailure)(event());
  assert.equal(failure.statusCode, 502);
  assert.ok(!failure.body.includes('test-secret'));
  assert.equal(networkFailure.mock.calls.length, 2);
});

test('a successful first week is not cached or shown when the other week fails', async (t) => {
  const fetchImpl = t.mock.fn(async (url) => url.endsWith('/2027-03-15')
    ? Response.json({ routes: [routeSummary('LHR')] }) : new Response(null, { status: 503 }));
  const response = await handlerWith(fetchImpl)(event());
  assert.equal(response.statusCode, 502);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.equal(JSON.parse(response.body).destinations, undefined);
  assert.equal(fetchImpl.mock.calls.length, 2);
});

test('cancellation prevents follow-up calls, including before an upstream request starts', async (t) => {
  const controller = new AbortController();
  const fetchImpl = t.mock.fn(async () => { controller.abort(); return Response.json({ routes: [] }); });
  const cancelled = await handlerWith(fetchImpl)({ ...event(), signal: controller.signal });
  assert.equal(cancelled.statusCode, 499);
  assert.equal(fetchImpl.mock.calls.length, 1);
  const alreadyCancelled = await handlerWith(fetchImpl)({ ...event(), signal: controller.signal });
  assert.equal(alreadyCancelled.statusCode, 499);
  assert.equal(fetchImpl.mock.calls.length, 1);
});

test('local HTTP adapter forwards the month query and supplies a cancellation signal', async (t) => {
  let received;
  const middleware = airportMiddleware(async (input) => {
    received = input;
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: '{}' };
  });
  const server = createServer((req, res) => middleware(req, res, () => res.end()));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const result = await fetch(`http://127.0.0.1:${server.address().port}/api/routes/SEA?month=3`);
  await result.text();
  assert.equal(received.rawQueryString, 'month=3');
  assert.equal(received.rawPath, '/api/routes/SEA');
  assert.ok(received.signal instanceof AbortSignal);
});