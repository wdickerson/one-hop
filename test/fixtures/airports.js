// Synthetic provider-shaped data for offline tests; no API calls needed.
export const sea = {
  iata: 'SEA', icao: 'KSEA', fullName: 'Seattle test airport', municipalityName: 'Seattle',
  location: { lat: 47.45, lon: -122.31 }, urls: { webSite: 'https://example.com' },
};
export const lhr = {
  iata: 'LHR', icao: 'EGLL', fullName: 'London test airport', municipalityName: 'London',
  location: { lat: 51.47, lon: -0.46 },
};

export const airport = (data) => ({
  code: data.iata, city: data.municipalityName, name: data.fullName,
  coordinates: [data.location.lat, data.location.lon],
});