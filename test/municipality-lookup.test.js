import assert from 'node:assert/strict';
import test from 'node:test';
import { createMunicipalityLookup } from '../server/municipalityLookup.js';

test('municipality lookup is exact, case-insensitive, and picks the closest airport to the origin', () => {
  const find = createMunicipalityLookup([
    { code: 'ZZZ', city: 'Zulu', coordinates: [0, 0] },
    { code: 'FAR', city: 'São Teste', coordinates: [10, 120] },
    { code: 'NRA', city: 'são teste', coordinates: [10, -179] },
    { code: 'AAA', city: 'Alpha', coordinates: [0, 0] },
    { code: 'MID', city: 'São Teste', coordinates: [10, 172] },
  ]);
  assert.equal(find('SÃO TESTE', [10, 179])?.code, 'NRA');
  assert.equal(find('São Teste', [10, 121])?.code, 'FAR');
  assert.equal(find('alpha', [10, 179])?.code, 'AAA');
  assert.equal(find('Zulu', [10, 179])?.code, 'ZZZ');
  assert.equal(find('Sao Teste', [10, 179]), undefined);
  assert.equal(find('São Teste Airport', [10, 179]), undefined);
  assert.equal(find(undefined, [10, 179]), undefined);
});