import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';
import { airportOverrides } from './airport-overrides.js';

const requiredColumns = ['ident', 'type', 'name', 'latitude_deg', 'longitude_deg', 'municipality', 'scheduled_service', 'iata_code'];
const activeTypes = new Set(['large_airport', 'medium_airport', 'small_airport', 'seaplane_base', 'heliport']);
const fallbackTypes = new Set(['large_airport', 'medium_airport']);

// Pure conversion: importing this module never reads or writes files or makes requests.
export function buildAirportCatalog(csv, overrides = airportOverrides) {
  const rows = parse(csv, {
    bom: true,
    skip_empty_lines: true,
    columns(header) {
      for (const column of requiredColumns) {
        if (!header.includes(column)) throw new Error(`Missing CSV column: ${column}`);
      }
      return header;
    },
  });
  if (!rows.length) throw new Error('Airport CSV is empty.');
  const byCode = new Map();
  const duplicates = [];
  // Process scheduled records first so lower-priority duplicates cannot create an
  // ambiguity before a later scheduled record resolves it. Input order is irrelevant.
  rows.sort((a, b) => Number(b.scheduled_service.trim().toLowerCase() === 'yes')
    - Number(a.scheduled_service.trim().toLowerCase() === 'yes'));
  for (const row of rows) {
    const code = row.iata_code.trim().toUpperCase();
    const scheduled = row.scheduled_service.trim().toLowerCase() === 'yes';
    // Closed facilities and malformed codes cannot be revived by an inclusion override.
    if (!/^[A-Z]{3}$/.test(code) || !activeTypes.has(row.type) || Object.hasOwn(overrides.exclude, row.ident)) continue;
    if (!scheduled && !fallbackTypes.has(row.type) && !Object.hasOwn(overrides.include, row.ident)) continue;

    const lat = Number(row.latitude_deg);
    const lon = Number(row.longitude_deg);
    if (!row.name.trim() || !row.latitude_deg.trim() || !row.longitude_deg.trim()
      || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new Error(`Invalid airport name or coordinates: ${row.ident} (${code})`);
    }
    const entry = {
      ident: row.ident,
      scheduled,
      airport: {
        code, name: row.name.trim(), city: row.municipality.trim(),
        coordinates: [Number(lat.toFixed(6)), Number(lon.toFixed(6))],
      },
    };
    const previous = byCode.get(code);
    if (previous) {
      // Prefer a scheduled-service record; do not silently choose between ambiguous peers.
      if (previous.scheduled === scheduled) {
        throw new Error(`Ambiguous IATA code ${code}: ${previous.ident}, ${row.ident}. Resolve with an exclusion override.`);
      }
      duplicates.push(code);
      if (previous.scheduled) continue;
    }
    byCode.set(code, entry);
  }
  if (!byCode.size) throw new Error('Filter produced no airports; refusing to replace the catalog.');
  const airports = [...byCode.values()].map(({ airport }) => airport)
    .sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  return {
    airports,
    summary: {
      sourceRows: rows.length,
      included: airports.length,
      scheduled: [...byCode.values()].filter((entry) => entry.scheduled).length,
      duplicatesResolved: duplicates.length,
    },
  };
}

async function generate() {
  const input = new URL('../reference/airport-data/our_airports.csv', import.meta.url);
  const output = new URL('../src/data/airports.json', import.meta.url);
  const { airports, summary } = buildAirportCatalog(await readFile(input, 'utf8'));
  let previous = [];
  try {
    previous = JSON.parse(await readFile(output, 'utf8')).airports;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const oldCodes = new Set(previous.map(({ code }) => code));
  const newCodes = new Set(airports.map(({ code }) => code));
  const added = [...newCodes].filter((code) => !oldCodes.has(code));
  const removed = [...oldCodes].filter((code) => !newCodes.has(code));
  const source = {
    name: 'OurAirports', url: 'https://ourairports.com/data/', license: 'Public domain',
    file: 'reference/airport-data/our_airports.csv',
    fileModifiedAt: (await stat(input)).mtime.toISOString(),
  };
  // One airport per line keeps the generated JSON compact and diffs readable.
  const json = `{
  "source": ${JSON.stringify(source)},
  "airports": [
${airports.map((airport) => `    ${JSON.stringify(airport)}`).join(',\n')}
  ]
}\n`;
  await mkdir(new URL('../src/data/', import.meta.url), { recursive: true });
  await writeFile(output, json);
  console.log(`${summary.included} airports from ${summary.sourceRows} rows (${summary.scheduled} scheduled, ${summary.included - summary.scheduled} fallback/override).`);
  console.log(`Duplicate codes resolved: ${summary.duplicatesResolved}.`);
  for (const [label, codes] of [['Added', added], ['Removed', removed]]) {
    console.log(`${label}: ${codes.length}${codes.length ? ` — ${codes.slice(0, 20).join(', ')}${codes.length > 20 ? ', …' : ''}` : ''}`);
  }
  console.log(`Wrote src/data/airports.json (${Buffer.byteLength(json)} bytes).`);
}

// Explicit invocation only. Not part of dev, build, test setup, or browser code.
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await generate();
}