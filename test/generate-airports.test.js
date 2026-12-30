import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAirportCatalog as convertCatalog } from '../util/generate-airports.js';

const geography = {
  countriesCsv: 'code,name\nUS,United States\nBR,Brazil\nSG,Singapore\n',
  regionsCsv: 'code,name\nUS-CA,California\nBR-SP,São Paulo\nSG-U-A,Unassigned\n',
};
const buildAirportCatalog = (input, overrides) => convertCatalog(input, { ...geography, overrides });
const header = ['ident', 'type', 'name', 'latitude_deg', 'longitude_deg', 'municipality', 'iso_country', 'iso_region', 'scheduled_service', 'iata_code'];
const row = (ident, code, values = {}) => ({
  ident, iata_code: code, type: 'small_airport', name: 'Test airport',
  latitude_deg: '47.123456789', longitude_deg: '-122.3', municipality: 'Test city',
  iso_country: 'US', iso_region: 'US-CA', scheduled_service: 'yes', ...values,
});
const csv = (rows) => '\uFEFF' + [header, ...rows.map((record) => header.map((key) => record[key]))]
  .map((values) => values.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');

test('only scheduled airports qualify, regardless of size or legacy overrides', () => {
  const source = csv([
    row('SMALL', 'AAA'),
    row('WATER', 'BBB', { type: 'seaplane_base' }),
    row('SEAPLANE', 'SPB', { name: 'Harbor SeaPlane Base' }),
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
  const { airports, excludedSeaplaneCodes } = buildAirportCatalog(source, { include: { ALLOW: 'Known charter service', CLOSED: 'Must not revive closures' }, exclude: { DENY: 'Known non-passenger use' } });
  assert.deepEqual(airports.map(({ code }) => code), ['AAA', 'BBB', 'CCC']);
  assert.deepEqual(excludedSeaplaneCodes, ['SPB']);
  assert.deepEqual(airports[0].coordinates, [47.123457, -122.3]);
});

test('locations resolve geography, shorten USA, and skip duplicate or unassigned components', () => {
  const result = buildAirportCatalog(csv([
    row('KSMF', 'SMF', { municipality: 'Sacramento' }),
    row('SBSP', 'CGH', { municipality: 'São Paulo', iso_country: 'BR', iso_region: 'BR-SP' }),
    row('WSSS', 'SIN', { municipality: '', iso_country: 'SG', iso_region: 'SG-U-A' }),
    row('UNKNOWN', 'ZZZ', { iso_country: 'XX', iso_region: 'XX-AA' }),
  ]));
  assert.deepEqual(result.airports.map(({ location }) => location), [
    'São Paulo, Brazil', 'Singapore', 'Sacramento, California, USA', 'Test city',
  ]);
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