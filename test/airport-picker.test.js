import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { initAirportPicker } from '../src/airportPicker.js';
import { findAirport } from '../src/airports.js';
import { initMonthPicker } from '../src/travelMonth.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function setup(t, lookup) {
  const window = new Window();
  const root = window.document;
  root.documentElement.innerHTML = html;
  const fetchMock = t.mock.method(globalThis, 'fetch', () => { throw new Error('Airport selection must not use the network.'); });
  const onSelectionChange = t.mock.fn();
  const onAirportActivate = t.mock.fn();
  initAirportPicker({ root, lookup, onSelectionChange, onAirportActivate });
  initMonthPicker(root.querySelector('#travel-month'));
  t.after(() => window.close());
  t.after(() => assert.equal(fetchMock.mock.calls.length, 0));
  const input = root.querySelector('#airport-code');
  const status = root.querySelector('#airport-status');
  input.focus();
  return {
    root, input, status, onSelectionChange, onAirportActivate, window,
    type(value) { input.value = value; input.dispatchEvent(new window.Event('input')); },
    key(key) { input.dispatchEvent(new window.KeyboardEvent('keydown', { key })); },
  };
}

test('lookup is immediate and offline; airport changes preserve the selected month', (t) => {
  const lookup = t.mock.fn(findAirport);
  const ui = setup(t, lookup);
  ui.type('l'); ui.type('lh');
  assert.equal(lookup.mock.calls.length, 0);
  ui.type('lhr');
  assert.equal(ui.onAirportActivate.mock.calls.length, 0);
  assert.equal(lookup.mock.calls.length, 1);
  assert.equal(lookup.mock.calls[0].arguments[0], 'LHR');
  assert.equal(ui.input.getAttribute('aria-expanded'), 'true');
  assert.equal(ui.input.hasAttribute('aria-busy'), false);
  ui.key('Enter');
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
  assert.equal(ui.input.value, '');
  assert.deepEqual(ui.onSelectionChange.mock.calls[0].arguments[0], [findAirport('LHR')]);
  ui.type('LHR');
  assert.match(ui.status.textContent, /already selected/);
  assert.equal(lookup.mock.calls.length, 1);
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
  ui.type('');
  const month = ui.root.querySelector('#travel-month');
  month.value = '2';
  ui.root.querySelector('.airport-activate').click();
  assert.equal(ui.onAirportActivate.mock.calls.length, 2);
  ui.root.querySelector('.airport-remove').click();
  assert.equal(ui.onAirportActivate.mock.calls.length, 2);
  assert.deepEqual(ui.onSelectionChange.mock.calls.at(-1).arguments[0], []);
  assert.equal(month.value, '2');
});

test('Escape, arrow keys, blur, and text composition manage the local suggestion', (t) => {
  const ui = setup(t);
  ui.type('SEA');
  ui.type('LHR');
  assert.match(ui.root.querySelector('#airport-options').textContent, /LHR/);
  ui.key('Escape');
  assert.equal(ui.input.getAttribute('aria-expanded'), 'false');
  ui.key('ArrowDown');
  assert.equal(ui.input.getAttribute('aria-expanded'), 'true');
  ui.root.querySelector('#travel-month').focus();
  assert.equal(ui.root.querySelector('#airport-options').hidden, true);
  assert.equal(ui.root.activeElement.id, 'travel-month');
  ui.input.focus();
  ui.input.value = 'SEA';
  ui.input.dispatchEvent(new ui.window.InputEvent('input', { isComposing: true }));
  assert.equal(ui.input.getAttribute('aria-expanded'), 'false');
  ui.input.dispatchEvent(new ui.window.CompositionEvent('compositionend'));
  assert.match(ui.root.querySelector('#airport-options').textContent, /SEA/);
});

test('unknown and non-passenger codes are rejected locally; selection works by click', (t) => {
  const ui = setup(t);
  for (const code of ['QQQ', 'AAB', 'RND', 'NYC']) {
    ui.type(code);
    assert.equal(ui.status.textContent, `Airport not supported: ${code}.`);
    assert.equal(ui.root.querySelector('#airport-options').hidden, true);
    ui.key('Enter');
    assert.equal(ui.onSelectionChange.mock.calls.length, 0);
  }
  ui.type('S3A');
  assert.equal(ui.status.textContent, 'Enter a three-letter airport code.');
  ui.type('LHR');
  ui.root.querySelector('[role="option"]').click();
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
  assert.deepEqual(ui.onSelectionChange.mock.calls.at(-1).arguments[0], [findAirport('LHR')]);
});