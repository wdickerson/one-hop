// Keys are OurAirports identifiers, not IATA codes (which can be reassigned).
// Keep exceptions explicit: military names alone must not exclude shared-use airports.
export const airportOverrides = {
  include: {},
  exclude: {
    KEDW: 'Edwards: military flight-test base, not a public passenger airport.',
    KRND: 'Randolph: military training base, not a public passenger airport.',
    KVBG: 'Vandenberg: military space base, not a public passenger airport.',
  },
};