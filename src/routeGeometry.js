export function createOriginColors() {
  const palette = ['#2563eb', '#b45309', '#7c3aed', '#0f766e', '#be123c', '#475569'];
  const colors = new Map();
  return (code) => {
    if (!colors.has(code)) colors.set(code, palette[colors.size] ?? `hsl(${(colors.size * 137.508) % 360} 65% 32%)`);
    return colors.get(code);
  };
}

// Choose a world copy with the smallest longitude span. In particular, Pacific
// routes appear across the date line rather than stretching through Greenwich.
export function displayCoordinates(airports) {
  const lons = airports.map(({ coordinates }) => (coordinates[1] + 360) % 360).sort((a, b) => a - b);
  let start = 0;
  let gap = -1;
  for (let i = 0; i < lons.length; i++) {
    const next = lons[(i + 1) % lons.length] + (i === lons.length - 1 ? 360 : 0);
    // Reuse the original value: adding/subtracting 360 can introduce a tiny
    // rounding error that puts the boundary airport in a different world copy.
    if (next - lons[i] > gap) { gap = next - lons[i]; start = lons[(i + 1) % lons.length]; }
  }
  const shift = start > 180 ? -360 : 0;
  return new Map(airports.map(({ code, coordinates: [lat, lon] }) => {
    const wrapped = (lon + 360) % 360;
    return [code, [lat, wrapped + (wrapped < start ? 360 : 0) + shift]];
  }));
}

// Quadratic curves in Mercator space keep a smooth arch at every zoom level.
// Endpoints use the shared display world copy so curves always meet their markers.
export function routeArc(from, to, steps = 40) {
  const project = ([lat, lon]) => [lon, Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * Math.PI / 360)) * 180 / Math.PI];
  const [x0, y0] = project(from);
  const [x1, y1] = project(to);
  const direction = x1 >= x0 ? 1 : -1;
  const cx = (x0 + x1) / 2 - (y1 - y0) * 0.2 * direction;
  const cy = (y0 + y1) / 2 + (x1 - x0) * 0.2 * direction;
  return Array.from({ length: steps + 1 }, (_, i) => {
    if (i === 0) return [...from];
    if (i === steps) return [...to];
    const t = i / steps;
    const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
    const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
    return [(2 * Math.atan(Math.exp(y * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI, x];
  });
}