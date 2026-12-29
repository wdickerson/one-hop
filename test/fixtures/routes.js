export const destination = (code, lat = 40, lon = -90) => ({
  code, name: `${code} test airport`, city: 'Test city', coordinates: [lat, lon], operators: [],
});

export function routeResult(origin, codes, month = 3) {
  return {
    origin, month, destinations: codes.map((code) => destination(code)), unmappedRoutes: 0,
    window: { year: 2027, month, dateLocal: `2027-${String(month).padStart(2, '0')}-15`, fromDate: `2027-${String(month).padStart(2, '0')}-08`, toDate: `2027-${String(month).padStart(2, '0')}-14`, period: 'future' },
  };
}

export function routeSummary(code, extra = {}) {
  return {
    destination: { iata: code, name: `${code} test airport`, location: { lat: 40, lon: -90 } },
    averageDailyFlights: 1.5,
    operators: [{ name: 'Test airline', iata: 'ZZ' }],
    ...extra,
  };
}