import assert from 'node:assert/strict';
import test from 'node:test';
import { createHandler } from '../server/handler.js';
import { airport, sea } from './fixtures/airports.js';

const event = (code = 'SEA', method = 'GET') => ({
  rawPath: `/api/airports/${code}`, requestContext: { http: { method } },
});

test('direct gateway, server-only key, normalized payload, and no live caching', async (t) => {
  const fetchImpl = t.mock.fn(async (url, options) => {
    assert.equal(url, 'https://api.aerodatabox.com/airports/iata/SEA');
    assert.equal(options.headers['X-Api-Key'], 'test-secret');
    assert.equal(options.redirect, 'error');
    return Response.json(sea);
  });
  const handler = createHandler({ apiKey: 'test-secret', fetchImpl });
  for (let count = 0; count < 2; count++) {
    const result = await handler(event('sea'));
    assert.equal(result.statusCode, 200);
    assert.equal(result.headers['Cache-Control'], 'no-store');
    assert.deepEqual(JSON.parse(result.body), { airport: airport(sea) });
    assert.ok(!result.body.includes('test-secret'));
  }
  assert.equal(fetchImpl.mock.calls.length, 2);
});

test('bad routes, malformed codes, wrong methods and missing key never call upstream', async (t) => {
  const fetchImpl = t.mock.fn();
  const handler = createHandler({ apiKey: 'test-secret', fetchImpl });
  assert.equal((await handler(event('SE'))).statusCode, 400);
  assert.equal((await handler(event('S3A'))).statusCode, 400);
  assert.equal((await handler(event('%2F..'))).statusCode, 400);
  assert.equal((await handler(event('SEA', 'POST'))).statusCode, 405);
  assert.equal((await handler({ rawPath: '/api/flights' })).statusCode, 404);
  assert.equal((await createHandler({ apiKey: '', fetchImpl })(event())).statusCode, 503);
  assert.equal(fetchImpl.mock.calls.length, 0);
});

test('missing airport differs from provider errors and malformed data', async () => {
  for (const status of [204, 404, 401, 403, 429, 500]) {
    const handler = createHandler({
      apiKey: 'test-secret', fetchImpl: async () => new Response(status === 204 ? null : 'private provider detail', { status }),
    });
    const result = await handler(event());
    assert.equal(result.statusCode, [204, 404].includes(status) ? 200 : status === 500 ? 502 : 503);
    if ([204, 404].includes(status)) assert.deepEqual(JSON.parse(result.body), { airport: null });
    else assert.ok(!result.body.includes('private provider detail'));
  }
  for (const bad of [null, { ...sea, iata: 'XXX' }, { ...sea, location: { lat: 999, lon: 0 } }]) {
    const result = await createHandler({ apiKey: 'test-secret', fetchImpl: async () => Response.json(bad) })(event());
    assert.equal(result.statusCode, 502);
  }
  const failure = await createHandler({ apiKey: 'test-secret', fetchImpl: async () => { throw new Error('test-secret'); } })(event());
  assert.equal(failure.statusCode, 502);
  assert.ok(!failure.body.includes('test-secret'));
});