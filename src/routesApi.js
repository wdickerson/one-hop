export async function fetchRoutes(code, month, { signal } = {}) {
  try {
    const response = await fetch(`/api/routes/${encodeURIComponent(code)}?month=${month}`, {
      cache: 'no-store', signal: AbortSignal.any([AbortSignal.timeout(100000), ...(signal ? [signal] : [])]),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Route lookup failed.');
    if (result.origin !== code || result.month !== month || !Number.isInteger(result.window?.year)
      || !/^\d{4}-\d{2}-\d{2}$/.test(result.window.dateLocal ?? '')
      || !/^\d{4}-\d{2}-\d{2}$/.test(result.window.fromDate ?? '')
      || !/^\d{4}-\d{2}-\d{2}$/.test(result.window.toDate ?? '')
      || !Array.isArray(result.destinations) || result.destinations.some((airport) => (
        !/^[A-Z]{3}$/.test(airport?.code ?? '') || typeof airport.name !== 'string'
        || !Array.isArray(airport.operators)
        || airport.operators.some((operator) => typeof operator?.name !== 'string')
        || !Array.isArray(airport.coordinates) || airport.coordinates.length !== 2
        || !Number.isFinite(airport.coordinates[0]) || Math.abs(airport.coordinates[0]) > 90
        || !Number.isFinite(airport.coordinates[1]) || Math.abs(airport.coordinates[1]) > 180
      ))) throw new Error('Flight service returned an invalid route list.');
    return result;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error?.name === 'TimeoutError') throw new Error('Route lookup timed out. Click the airport to try again.');
    if (error instanceof TypeError || error instanceof SyntaxError) throw new Error('Route lookup unavailable. Click the airport to try again.');
    throw error;
  }
}