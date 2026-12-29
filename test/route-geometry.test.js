import assert from 'node:assert/strict';
import test from 'node:test';
import { createOriginColors, displayCoordinates, routeArc } from '../src/routeGeometry.js';
import { destination } from './fixtures/routes.js';

test('origin colors remain stable and distinct as origins are added or removed', () => {
  const colorFor = createOriginColors();
  const sea = colorFor('SEA');
  const mem = colorFor('MEM');
  colorFor('LHR');
  assert.equal(colorFor('SEA'), sea);
  assert.equal(colorFor('MEM'), mem);
  const colors = Array.from({ length: 20 }, (_, index) => colorFor(`TEST${index}`));
  assert.equal(new Set([sea, mem, ...colors]).size, 22);
});

test('curves connect airport markers and Pacific routes use a nearby world copy', () => {
  const positions = displayCoordinates([destination('SEA', 47, -122), destination('NRT', 35, 140)]);
  const from = positions.get('SEA');
  const to = positions.get('NRT');
  assert.ok(Math.abs(from[1] - to[1]) < 180);
  const points = routeArc(from, to);
  assert.deepEqual(points[0], from);
  assert.deepEqual(points.at(-1), to);
  assert.ok(points[20][0] > (from[0] + to[0]) / 2);
  assert.ok(points.flat().every(Number.isFinite));
  assert.equal(displayCoordinates([]).size, 0);
});

test('fractional longitudes keep every US airport in the same world copy', () => {
  const airports = [
    destination('SEA', 47.447943, -122.310276), destination('MEM', 35.043845, -89.97634),
    destination('DFW', 32.9, -97.04), destination('ATL', 33.64, -84.42),
  ];
  const longitudes = [...displayCoordinates(airports).values()].map(([, lon]) => lon);
  assert.ok(Math.max(...longitudes) - Math.min(...longitudes) < 40);
});