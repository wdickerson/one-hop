import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { initMonthPicker } from '../src/travelMonth.js';
import { pairedSampleDate, resolveTravelMonth } from '../server/travelMonth.js';

test('months resolve across year-end to one representative query date and the preceding week', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  assert.deepEqual(resolveTravelMonth(1, now), {
    month: 1, year: 2027, dateLocal: '2027-01-15', fromDate: '2027-01-08', toDate: '2027-01-14', period: 'future',
  });
  assert.deepEqual(resolveTravelMonth(7, now), {
    month: 7, year: 2026, dateLocal: '2026-07-15', fromDate: '2026-07-08', toDate: '2026-07-14', period: 'historical',
  });
  assert.equal(resolveTravelMonth(6, now).dateLocal, '2027-06-15');
  assert.equal(resolveTravelMonth(12, now).period, 'historical');
  assert.equal(resolveTravelMonth(12, new Date('2026-12-10T12:00:00Z')).period, 'current');
  assert.equal(resolveTravelMonth(12, new Date(2027, 0, 2)).year, 2026);
});

test('a boundary month clamps the representative day without querying exactly 180 days away', () => {
  const now = new Date('2026-03-15T12:00:00Z');
  const sample = resolveTravelMonth(9, now);
  assert.equal(sample.dateLocal, '2026-09-10');
  assert.equal(sample.fromDate, '2026-09-03');
  assert.equal(sample.toDate, '2026-09-09');
  assert.equal(Date.parse(sample.dateLocal) - Date.UTC(2026, 2, 15), 179 * 86_400_000);
});

test('paired dates shift 14 days toward the present across month and year boundaries', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  assert.equal(pairedSampleDate('2027-01-02', now), '2026-12-19');
  assert.equal(pairedSampleDate('2026-12-20', now), '2027-01-03');
  assert.equal(pairedSampleDate('2026-12-29', now), '2026-12-15');
});

test('every month gets a query date strictly within 180 days, through leap years and DST transitions', () => {
  const dayMs = 86_400_000;
  for (const year of [2024, 2026]) {
    for (let day = 0; day < (year === 2024 ? 366 : 365); day++) {
      const now = new Date(year, 0, 1 + day, 12);
      const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      for (let month = 1; month <= 12; month++) {
        const window = resolveTravelMonth(month, now);
        const queryDate = Date.parse(window.dateLocal);
        const start = Date.parse(window.fromDate);
        const end = Date.parse(window.toDate);
        assert.ok(Math.abs(queryDate - today) < 180 * dayMs);
        assert.ok(start > today - 180 * dayMs && end < today + 180 * dayMs);
        assert.equal(new Date(queryDate).getUTCMonth() + 1, month);
        assert.equal(new Date(queryDate).getUTCFullYear(), window.year);
        assert.equal(queryDate - start, 7 * dayMs);
        assert.equal(queryDate - end, dayMs);
        const paired = Date.parse(pairedSampleDate(window.dateLocal, now));
        assert.equal(Math.abs(paired - queryDate), 14 * dayMs);
        assert.ok(paired - 7 * dayMs > today - 180 * dayMs && paired < today + 180 * dayMs);
      }
    }
  }
});

test('picker defaults three months ahead, cannot be empty, and returns only a month number', (t) => {
  const window = new Window();
  t.after(() => window.close());
  const fetchMock = t.mock.method(globalThis, 'fetch', () => { throw new Error('No route calls yet.'); });
  const select = window.document.createElement('select');
  const getSelection = initMonthPicker(select, { now: () => new Date(2026, 11, 31) });
  assert.equal(getSelection(), 3);
  assert.equal(select.options.length, 12);
  assert.equal(select.options[0].textContent, 'January');
  assert.equal(select.options[11].textContent, 'December');
  for (const option of select.options) assert.doesNotMatch(option.textContent, /\d/);
  select.value = '1';
  select.dispatchEvent(new window.Event('change'));
  assert.equal(getSelection(), 1);
  select.value = '';
  select.dispatchEvent(new window.Event('change'));
  assert.equal(getSelection(), 1);
  assert.equal(select.value, '1');
  const monthEnd = initMonthPicker(select, { now: () => new Date(2027, 0, 31) });
  assert.equal(monthEnd(), 4);
  assert.equal(fetchMock.mock.calls.length, 0);
});