import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';
import { airportOverrides } from './airport-overrides.js';

const requiredColumns = ['ident', 'type', 'name', 'latitude_deg', 'longitude_deg', 'municipality', 'iso_country', 'iso_region', 'scheduled_service', 'iata_code'];
const activeTypes = new Set(['large_airport', 'medium_airport', 'small_airport', 'seaplane_base', 'heliport']);

function parseRows(csv, requiredColumns) {
  return parse(csv, {
    bom: true,
    skip_empty_lines: true,
    columns(header) {
      for (const column of requiredColumns) {
        if (!header.includes(column)) throw new Error(`Missing CSV column: ${column}`);
      }
      return header;
    },
  });
}

function namesByCode(csv) {
  const rows = parseRows(csv, ['code', 'name']);
  if (!rows.length) throw new Error('Geography lookup CSV is empty.');
  return new Map(rows.map(({ code, name }) => [code.trim().toUpperCase(), name.trim()]));
}

// Pure conversion: importing this module never reads or writes files or makes requests.
export function buildAirportCatalog(csv, { countriesCsv, regionsCsv, overrides = airportOverrides } = {}) {
  const rows = parseRows(csv, requiredColumns);
  if (!rows.length) throw new Error('Airport CSV is empty.');
  const countries = namesByCode(countriesCsv);
  const regions = namesByCode(regionsCsv);
  const byCode = new Map();
  const seaplaneCodes = new Set();
  for (const row of rows) {
    const code = row.iata_code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || !activeTypes.has(row.type) || Object.hasOwn(overrides.exclude, row.ident)) continue;
    if (/seaplane/i.test(row.name)) {
      seaplaneCodes.add(code);
      continue;
    }
    if (row.scheduled_service.trim().toLowerCase() !== 'yes') continue;

    const lat = Number(row.latitude_deg);
    const lon = Number(row.longitude_deg);
    if (!row.name.trim() || !row.latitude_deg.trim() || !row.longitude_deg.trim()
      || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new Error(`Invalid airport name or coordinates: ${row.ident} (${code})`);
    }
    const previous = byCode.get(code);
    if (previous) {
      throw new Error(`Ambiguous IATA code ${code}: ${previous.ident}, ${row.ident}. Resolve with an exclusion override.`);
    }
    const city = row.municipality.trim();
    const countryCode = row.iso_country.trim().toUpperCase();
    const regionCode = row.iso_region.trim().toUpperCase();
    const country = countryCode === 'US' ? 'USA' : countries.get(countryCode);
    // OurAirports uses XX-U-A for facilities with an unassigned subdivision.
    const region = regionCode.endsWith('-U-A') ? '' : regions.get(regionCode);
    const seen = new Set();
    const location = [city, region, country].filter((part) => {
      if (!part || seen.has(part.toLowerCase())) return false;
      seen.add(part.toLowerCase());
      return true;
    }).join(', ');
    byCode.set(code, {
      ident: row.ident,
      airport: { code, name: row.name.trim(), city, location, coordinates: [Number(lat.toFixed(6)), Number(lon.toFixed(6))] },
    });
  }
  if (!byCode.size) throw new Error('Filter produced no airports; refusing to replace the catalog.');
  const airports = [...byCode.values()].map(({ airport }) => airport)
    .sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  return {
    airports,
    excludedSeaplaneCodes: [...seaplaneCodes].filter((code) => !byCode.has(code)).sort(),
    summary: { sourceRows: rows.length, included: airports.length },
  };
}

async function generate() {
  const sourceDirectory = new URL('../reference/airport-data/', import.meta.url);
  const input = new URL('our_airports.csv', sourceDirectory);
  const output = new URL('../src/data/airports.json', import.meta.url);
  const [airportCsv, countriesCsv, regionsCsv] = await Promise.all(
    ['our_airports.csv', 'countries.csv', 'regions.csv'].map((file) => readFile(new URL(file, sourceDirectory), 'utf8')),
  );
  const { airports, excludedSeaplaneCodes, summary } = buildAirportCatalog(airportCsv, { countriesCsv, regionsCsv });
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
    geographyFiles: ['countries.csv', 'regions.csv'],
  };
  // One airport per line keeps the generated JSON compact and diffs readable.
  const json = `{
  "source": ${JSON.stringify(source)},
  "excludedSeaplaneCodes": ${JSON.stringify(excludedSeaplaneCodes)},
  "airports": [
${airports.map((airport) => `    ${JSON.stringify(airport)}`).join(',\n')}
  ]
}\n`;
  await mkdir(new URL('../src/data/', import.meta.url), { recursive: true });
  await writeFile(output, json);
  console.log(`${summary.included} scheduled-service airports from ${summary.sourceRows} rows.`);
  for (const [label, codes] of [['Added', added], ['Removed', removed]]) {
    console.log(`${label}: ${codes.length}${codes.length ? ` — ${codes.slice(0, 20).join(', ')}${codes.length > 20 ? ', …' : ''}` : ''}`);
  }
  console.log(`Wrote src/data/airports.json (${Buffer.byteLength(json)} bytes).`);
}

// Explicit invocation only. Not part of dev, build, test setup, or browser code.
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await generate();
}