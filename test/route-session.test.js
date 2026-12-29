import assert from 'node:assert/strict';
import test from 'node:test';
import { commonDestinations, createRouteSession } from '../src/routeSession.js';
import { fetchRoutes } from '../src/routesApi.js';
import { destination, routeResult } from './fixtures/routes.js';

const sea = destination('SEA');
const mem = destination('MEM');
const lhr = destination('LHR');

test('an origin qualifies only if every other origin can reach it, with operator lists kept separate', () => {
  const origins = [sea, destination('SMF'), destination('FLL')];
  const results = [routeResult('SEA', ['DFW', 'SMF']), routeResult('SMF', ['SEA', 'DFW']), routeResult('FLL', ['SEA', 'DFW'])];
  results[1].destinations[0].operators = [{ name: 'Alaska Airlines' }];
  results[2].destinations[0].operators = [{ name: 'Delta Air Lines' }];
  const shared = commonDestinations(results, origins);
  assert.deepEqual(shared.map(({ code }) => code), ['DFW', 'SEA']);
  assert.deepEqual(shared[1].connections, [
    { origin: 'SEA', isLocal: true, operators: [] },
    { origin: 'SMF', isLocal: false, operators: [{ name: 'Alaska Airlines' }] },
    { origin: 'FLL', isLocal: false, operators: [{ name: 'Delta Air Lines' }] },
  ]);
  assert.deepEqual(commonDestinations([routeResult('SEA', ['SEA'])], [sea]), []);
  assert.deepEqual(commonDestinations(results.slice(0, 2), origins), []);
});

test('one origin shows all routes; additions intersect only complete results; removal never fetches', async (t) => {
  const routes = { SEA: ['BOS', 'DFW', 'ORD'], MEM: ['DFW', 'ATL'], LHR: ['DFW', 'ORD'] };
  const load = t.mock.fn(async (code, month) => routeResult(code, routes[code], month));
  const session = createRouteSession({ month: 3, load, onUpdate() {} });
  session.setAirports([sea]);
  assert.equal(load.mock.calls.length, 0);
  await session.activate('SEA');
  assert.equal(session.snapshot().destinations.length, 3);
  assert.match(session.snapshot().message, /7-day sample/);
  assert.doesNotMatch(session.snapshot().message, /only/);
  session.setAirports([sea, mem]);
  assert.equal(session.snapshot().destinations.length, 0);
  await session.activate('MEM');
  assert.deepEqual(session.snapshot().destinations.map(({ code }) => code), ['DFW']);
  session.setAirports([sea, mem, lhr]);
  await session.activate('LHR');
  assert.deepEqual(session.snapshot().destinations.map(({ code }) => code), ['DFW']);
  session.setAirports([sea, lhr]);
  assert.deepEqual(session.snapshot().destinations.map(({ code }) => code), ['DFW', 'ORD']);
  assert.equal(load.mock.calls.length, 3);
  session.setAirports([sea]);
  session.setAirports([sea, lhr]);
  assert.equal(session.snapshot().destinations.length, 0);
  await session.activate('LHR');
  await session.activate('SEA');
  assert.equal(load.mock.calls.length, 5);
});

test('month changes reload every selected origin once and wait for new shared results', async () => {
  const pending = [];
  const session = createRouteSession({
    month: 3, onUpdate() {},
    load: (code, month) => month === 3 ? Promise.resolve(routeResult(code, ['DFW']))
      : new Promise((resolve) => pending.push({ code, month, resolve })),
  });
  session.setAirports([sea, mem]);
  await session.activate('SEA');
  await session.activate('MEM');
  assert.equal(session.snapshot().destinations[0].code, 'DFW');

  const reload = session.changeMonth(4);
  session.changeMonth(4);
  assert.deepEqual(pending.map(({ code, month }) => [code, month]), [['SEA', 4], ['MEM', 4]]);
  assert.deepEqual(session.snapshot().destinations, []);
  pending[1].resolve(routeResult('MEM', ['ORD', 'ATL'], 4));
  await Promise.resolve();
  assert.deepEqual(session.snapshot().destinations, []);
  pending[0].resolve(routeResult('SEA', ['ORD', 'BOS'], 4));
  await reload;
  assert.deepEqual(session.snapshot().destinations.map(({ code }) => code), ['ORD']);

  session.setAirports([]);
  await session.changeMonth(5);
  assert.equal(pending.length, 2);
});

test('month changes, removals, and re-clicks abort requests and discard late responses', async () => {
  const pending = [];
  const session = createRouteSession({
    month: 3, onUpdate() {},
    load: (code, month, { signal }) => new Promise((resolve) => pending.push({ code, month, signal, resolve })),
  });
  session.setAirports([sea]);
  const old = session.activate('SEA');
  const latest = session.changeMonth(4);
  assert.equal(pending.length, 2);
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve(routeResult('SEA', ['ORD'], 4)); await latest;
  pending[0].resolve(routeResult('SEA', ['BOS'], 3)); await old;
  assert.deepEqual(session.snapshot().destinations.map(({ code }) => code), ['ORD']);
  const removed = session.activate('SEA');
  session.setAirports([]);
  assert.equal(pending[2].signal.aborted, true);
  session.setAirports([sea]);
  const replacement = session.activate('SEA');
  pending[2].resolve(routeResult('SEA', ['BOS'], 4)); await removed;
  assert.equal(session.snapshot().destinations.length, 0);
  const reloaded = session.activate('SEA');
  assert.equal(pending[3].signal.aborted, true);
  pending[4].resolve(routeResult('SEA', ['DFW'], 4)); await reloaded;
  pending[3].resolve(routeResult('SEA', ['ATL'], 4)); await replacement;
  assert.deepEqual(session.snapshot().destinations.map(({ code }) => code), ['DFW']);
});

test('failed origins and differing inferred years are not treated as a successful partial intersection', async () => {
  let failing = true;
  const session = createRouteSession({
    month: 3, onUpdate() {},
    load: async (code) => {
      if (code === 'MEM' && failing) throw new Error('Quota exhausted.');
      const result = routeResult(code, ['DFW']);
      if (code === 'MEM') result.window.year = 2026;
      return result;
    },
  });
  session.setAirports([sea]); await session.activate('SEA');
  session.setAirports([sea, mem]); await session.activate('MEM');
  assert.equal(session.snapshot().destinations.length, 0);
  assert.match(session.snapshot().message, /Quota exhausted/);
  failing = false;
  await session.activate('MEM');
  assert.equal(session.snapshot().states.SEA, 'idle');
  assert.equal(session.snapshot().destinations.length, 0);
  assert.match(session.snapshot().message, /Click SEA/);
});

test('browser API request contains exactly one airport and month, never a year or API key', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/routes/SEA?month=3');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers, undefined);
    assert.equal(options.body, undefined);
    return Response.json(routeResult('SEA', ['LHR']));
  });
  const result = await fetchRoutes('SEA', 3);
  assert.equal(result.destinations[0].code, 'LHR');
  assert.equal(mock.mock.calls.length, 1);
});