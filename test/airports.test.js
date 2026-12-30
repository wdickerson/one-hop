import assert from 'node:assert/strict';
import test from 'node:test';
import { airports, findAirport } from '../src/airports.js';

test('bundled catalog covers required, international and small scheduled airports, but not fallback airports', () => {
  assert.ok(airports.length > 4000);
  for (const code of ['SEA', 'MEM', 'LGA', 'DCA', 'ROA', 'XNA', 'LHR', 'DOV']) {
    assert.equal(findAirport(code)?.code, code);
  }
  for (const code of ['AAB', 'RND', 'EDW', 'VBG', 'NYC', 'QQQ', 'BIU', 'LKE']) {
    assert.equal(findAirport(code), undefined, code);
  }
});

test('lookup matches full airport codes without regard to case', () => {
  assert.equal(findAirport(' sea ')?.city, 'Seattle');
  assert.equal(findAirport('SMF')?.location, 'Sacramento, California, USA');
  assert.equal(findAirport('SE'), undefined);
  assert.equal(findAirport('ZZZ'), undefined);
});

test('generated records have unique sorted IATA codes, names, and usable map coordinates', () => {
  const codes = airports.map(({ code }) => code);
  assert.equal(new Set(codes).size, airports.length);
  assert.deepEqual(codes, [...codes].sort());
  for (const { code, name, city, location, coordinates } of airports) {
    assert.match(code, /^[A-Z]{3}$/);
    assert.ok(name.trim());
    assert.doesNotMatch(name, /seaplane/i);
    assert.equal(typeof city, 'string');
    assert.ok(location.trim());
    assert.equal(coordinates.length, 2);
    assert.ok(Number.isFinite(coordinates[0]) && Math.abs(coordinates[0]) <= 90);
    assert.ok(Number.isFinite(coordinates[1]) && Math.abs(coordinates[1]) <= 180);
  }
});