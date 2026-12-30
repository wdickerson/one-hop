const dayMs = 86_400_000;
const isoDate = (time) => new Date(time).toISOString().slice(0, 10);

// Resolve one query date using the server's UTC calendar date. Prefer the 15th,
// clamped to the supported range. Keep the preceding week within range too.
export function resolveTravelMonth(month, now = new Date()) {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isFinite(now.getTime())) {
    throw new RangeError('Expected a month from 1 to 12 and a valid current date.');
  }
  const year = now.getUTCFullYear();
  const today = Date.UTC(year, now.getUTCMonth(), now.getUTCDate());
  const candidates = [year - 1, year, year + 1].map((candidateYear) => ({
    year: candidateYear,
    // Strictly less than 180 calendar days, including the seven sampled days.
    start: Math.max(Date.UTC(candidateYear, month - 1, 1), today - 172 * dayMs),
    end: Math.min(Date.UTC(candidateYear, month, 0), today + 179 * dayMs),
  })).filter(({ start, end }) => start <= end);
  // Where both years overlap the window, prefer more covered days, then future.
  candidates.sort((a, b) => (b.end - b.start) - (a.end - a.start) || b.start - a.start);
  const choice = candidates[0];
  const date = Math.max(choice.start, Math.min(choice.end, Date.UTC(choice.year, month - 1, 15)));
  const start = date - 7 * dayMs;
  const end = date - dayMs;
  return {
    month, year: choice.year,
    dateLocal: isoDate(date), fromDate: isoDate(start), toDate: isoDate(end),
    period: end < today ? 'historical' : start > today ? 'future' : 'current',
  };
}

export function pairedSampleDate(dateLocal, now = new Date()) {
  const anchor = Date.parse(dateLocal);
  const today = Date.parse(isoDate(now.getTime()));
  // If the anchor is today, choose an earlier week rather than a future one.
  return isoDate(anchor + (anchor >= today ? -14 : 14) * dayMs);
}