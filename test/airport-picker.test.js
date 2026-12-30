import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { initAirportPicker } from '../src/airportPicker.js';
import { findAirport } from '../src/airports.js';
import { searchAirports } from '../src/airportSearch.js';
import { initMonthPicker } from '../src/travelMonth.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function setup(t, search) {
  const window = new Window();
  const root = window.document;
  root.documentElement.innerHTML = html;
  const fetchMock = t.mock.method(globalThis, 'fetch', () => { throw new Error('Airport selection must not use the network.'); });
  const onSelectionChange = t.mock.fn();
  const onAirportActivate = t.mock.fn();
  initAirportPicker({ root, search, onSelectionChange, onAirportActivate });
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

test('search starts at three characters and stays offline; airport changes preserve the selected month', (t) => {
  const search = t.mock.fn(searchAirports);
  const ui = setup(t, search);
  ui.type('l'); ui.type('lh');
  assert.equal(search.mock.calls.length, 0);
  ui.type('lhr');
  assert.equal(ui.onAirportActivate.mock.calls.length, 0);
  assert.equal(search.mock.calls.length, 1);
  assert.equal(search.mock.calls[0].arguments[0], 'lhr');
  assert.equal(ui.input.getAttribute('aria-expanded'), 'true');
  assert.equal(ui.input.hasAttribute('aria-busy'), false);
  ui.key('Enter');
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
  assert.equal(ui.input.value, '');
  assert.deepEqual(ui.onSelectionChange.mock.calls[0].arguments[0], [findAirport('LHR')]);
  ui.type('LHR');
  assert.match(ui.status.textContent, /already selected/);
  assert.equal(search.mock.calls.length, 1);
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
  ui.type('');
  const month = ui.root.querySelector('#travel-month');
  month.value = '2';
  const pillButtons = ui.root.querySelectorAll('#airport-pills button');
  assert.equal(pillButtons.length, 1);
  assert.equal(pillButtons[0].textContent, 'LHR×');
  pillButtons[0].click();
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
  assert.deepEqual(ui.onSelectionChange.mock.calls.at(-1).arguments[0], []);
  assert.equal(month.value, '2');
});

test('Escape, arrow keys, and blur manage the local suggestion', (t) => {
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
});

test('mobile composition updates suggestions on the third and later characters without Space', (t) => {
  const search = t.mock.fn(searchAirports);
  const ui = setup(t, search);
  ui.input.dispatchEvent(new ui.window.CompositionEvent('compositionstart'));
  for (const value of ['L', 'Lo', 'Lon', 'Lond']) {
    ui.input.value = value;
    ui.input.dispatchEvent(new ui.window.InputEvent('input', { isComposing: true, inputType: 'insertCompositionText' }));
    assert.equal(ui.input.getAttribute('aria-expanded'), value.length >= 3 ? 'true' : 'false');
  }
  assert.deepEqual(search.mock.calls.map(({ arguments: [query] }) => query), ['Lon', 'Lond']);
  const imeEnter = new ui.window.KeyboardEvent('keydown', { key: 'Enter', isComposing: true, cancelable: true });
  ui.input.dispatchEvent(imeEnter);
  assert.equal(imeEnter.defaultPrevented, false);
  assert.equal(ui.onAirportActivate.mock.calls.length, 0);
  ui.input.dispatchEvent(new ui.window.CompositionEvent('compositionend'));
  ui.key('Enter');
  assert.equal(ui.onAirportActivate.mock.calls.length, 1);
});

test('no matches do not trigger lookup; clicking the second result selects that airport', (t) => {
  const ui = setup(t, (query) => query === 'lon' ? ['LHR', 'LGW'].map(findAirport) : []);
  ui.type('qqqqqq');
  assert.equal(ui.status.textContent, 'No matching airports.');
  assert.equal(ui.root.querySelector('#airport-options').hidden, true);
  ui.key('Enter');
  assert.equal(ui.onAirportActivate.mock.calls.length, 0);
  ui.type('lon');
  assert.equal(ui.input.getAttribute('aria-activedescendant'), 'airport-match-LHR');
  ui.root.querySelector('#airport-match-LGW').click();
  assert.deepEqual(ui.onAirportActivate.mock.calls[0].arguments, [findAirport('LGW')]);
});

test('arrow keys navigate search results and Enter selects the active airport', (t) => {
  const ui = setup(t, () => ['LHR', 'LGW'].map(findAirport));
  ui.type('London');
  ui.key('ArrowDown');
  assert.equal(ui.input.getAttribute('aria-activedescendant'), 'airport-match-LGW');
  assert.equal(ui.root.querySelector('#airport-match-LHR').getAttribute('aria-selected'), 'false');
  ui.key('ArrowUp');
  assert.equal(ui.input.getAttribute('aria-activedescendant'), 'airport-match-LHR');
  ui.key('ArrowDown');
  ui.key('Enter');
  assert.deepEqual(ui.onSelectionChange.mock.calls.at(-1).arguments[0], [findAirport('LGW')]);
});

test('selected airports are excluded from city suggestions', (t) => {
  const ui = setup(t);
  ui.type('LHR');
  ui.key('Enter');
  ui.type('London');
  assert.equal(ui.root.querySelector('#airport-match-LHR'), null);
  assert.ok(ui.root.querySelectorAll('[role="option"]').length > 0);
  ui.type('SMF');
  assert.match(ui.root.querySelector('#airport-match-SMF').textContent, /Sacramento, California, USA/);
});