import assert from 'node:assert/strict';
import test from 'node:test';
import { metroForAirport } from '../src/metroAirports.js';
import { buildMetroCatalog } from '../util/generate-metros.js';

test('bundled metro groups include the NYC override and support matching city and airport codes', () => {
  for (const airport of ['JFK', 'LGA', 'EWR']) {
    assert.deepEqual(metroForAirport(airport)?.airportCodes, ['EWR', 'JFK', 'LGA']);
    assert.equal(metroForAirport(airport)?.code, 'NYC');
  }
  assert.equal(metroForAirport('DFW')?.code, 'DFW');
  assert.equal(metroForAirport('SEA'), undefined);
});

test('metro generation filters out unknown airports and centers across the date line', () => {
  const csv = 'City Code,City Name,Airport Code\nZZZ,Test City,AAA\nZZZ,Test City,BBB\nZZZ,Test City,CCC\nSSS,Other City,DDD\n';
  const airports = [
    { code: 'AAA', coordinates: [10, 179] }, { code: 'BBB', coordinates: [12, -179] }, { code: 'DDD', coordinates: [0, 0] },
  ];
  assert.deepEqual(buildMetroCatalog(csv, airports), [
    { code: 'ZZZ', name: 'Test City', airportCodes: ['AAA', 'BBB'], coordinates: [11, -180] },
  ]);
});