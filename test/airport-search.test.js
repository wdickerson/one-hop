import assert from 'node:assert/strict';
import test from 'node:test';
import { searchAirports } from '../src/airportSearch.js';

test('local search ranks exact codes first and matches airport names and cities', () => {
  assert.deepEqual(searchAirports('be'), []);
  assert.equal(searchAirports(' sea ')[0]?.code, 'SEA');
  assert.ok(searchAirports('heathrow').some(({ code }) => code === 'LHR'));
  assert.ok(searchAirports('Roanoke').some(({ code }) => code === 'ROA'));
  assert.ok(searchAirports('sao paulo').some(({ code }) => ['CGH', 'GRU'].includes(code)));
  assert.ok(searchAirports('new york laguardia').some(({ code }) => code === 'LGA'));
  assert.equal(searchAirports('international').length, 8);
});