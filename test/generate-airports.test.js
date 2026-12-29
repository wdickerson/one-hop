import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAirportCatalog } from '../util/generate-airports.js';

const header = ['ident', 'type', 'name', 'latitude_deg', 'longitude_deg', 'municipality', 'scheduled_service', 'iata_code'];
const row = (ident, code, values = {}) => ({
  ident, iata_code: code, type: 'small_airport', name: 'Test airport',
  latitude_deg: '47.123456789', longitude_deg: '-122.3', municipality: 'Test city',
  scheduled_service: 'yes', ...values,
});
const csv = (rows) => '\uFEFF' + [header, ...rows.map((record) => header.map((key) => record[key]))]
  .map((values) => values.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');

test('permissive filter handles scheduled small facilities, fallback airports, closures, and overrides', () => {
  const source = csv([
    row('SMALL', 'AAA'),
    row('WATER', 'BBB', { type: 'seaplane_base' }),
    row('HELI', 'CCC', { type: 'heliport' }),
    row('MEDIUM', 'DDD', { type: 'medium_airport', scheduled_service: 'no' }),
    row('LARGE', 'EEE', { type: 'large_airport', scheduled_service: 'no', name: 'Shared Air Force Base' }),
    row('ALLOW', 'FFF', { scheduled_service: 'no' }),
    row('DENY', 'GGG'),
    row('CLOSED', 'HHH', { type: 'closed' }),
    row('OLD', 'III', { type: 'closed_airport' }),
    row('PRIVATE', 'JJJ', { scheduled_service: 'no' }),
    row('NO_CODE', ''),
    row('BAD_CODE', 'AB12'),
    row('CITY', 'KKK', { type: 'city' }),
    row('BALLOON', 'LLL', { type: 'balloonport' }),
  ]);
  const { airports } = buildAirportCatalog(source, { include: { ALLOW: 'Known charter service', CLOSED: 'Must not revive closures' }, exclude: { DENY: 'Known non-passenger use' } });
  assert.deepEqual(airports.map(({ code }) => code), ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF']);
  assert.deepEqual(airports[0].coordinates, [47.123457, -122.3]);
});

test('CSV quotes, embedded commas/newlines and Unicode are preserved; output is deterministic', () => {
  const records = [row('ONE', 'bbb', { name: 'Aéroport "Nord", Terminal\nEst', municipality: 'São Paulo' }), row('TWO', 'AAA')];
  const result = buildAirportCatalog(csv(records));
  assert.equal(result.airports[1].name, records[0].name);
  assert.equal(result.airports[1].city, 'São Paulo');
  assert.deepEqual(result, buildAirportCatalog(csv([...records].reverse())));
});

test('duplicate codes prefer scheduled service and ambiguous duplicates require manual resolution', () => {
  const records = [
    row('FALLBACK', 'AAA', { type: 'medium_airport', scheduled_service: 'no' }),
    row('OTHER_FALLBACK', 'AAA', { type: 'large_airport', scheduled_service: 'no' }),
    row('SCHEDULED', 'AAA', { name: 'Scheduled airport' }),
  ];
  const result = buildAirportCatalog(csv(records));
  assert.equal(result.airports.length, 1);
  assert.equal(result.airports[0].name, 'Scheduled airport');
  assert.equal(result.summary.duplicatesResolved, 2);
  assert.deepEqual(result, buildAirportCatalog(csv([...records].reverse())));
  assert.throws(() => buildAirportCatalog(csv([row('ONE', 'AAA'), row('TWO', 'AAA')])), /Ambiguous IATA code/);
});

test('bad schema, empty output, and invalid eligible coordinates cannot silently replace the catalog', () => {
  assert.throws(() => buildAirportCatalog('code,name\nSEA,Seattle'), /Missing CSV column/);
  assert.throws(() => buildAirportCatalog(csv([])), /empty/);
  assert.throws(() => buildAirportCatalog(csv([row('CLOSED', 'AAA', { type: 'closed' })])), /no airports/);
  for (const latitude_deg of ['', 'NaN', '91']) {
    assert.throws(() => buildAirportCatalog(csv([row('BAD', 'AAA', { latitude_deg })])), /Invalid airport/);
  }
});