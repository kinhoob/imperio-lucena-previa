export const ORIGIN_ADDRESS = 'Galeria Aurora, Rua Benjamin Constant, 174, Sítio Novo, Olinda/PE, 53110-270';
const PROVIDER = 'https://api-eu.geoapify.com';
const MAX_ADDRESS_LENGTH = 120;
const MAX_ESTIMATE_METERS = 150_000; // Estimated delivery is local; longer routes go to WhatsApp instead.
export const CENTAVOS_PER_KM = 100;
export type Point = { lat: number; lon: number };
export type Destination = { street: string; number: string; district: string; city: string };
type GeoResult = Point & { country_code?: string; state?: string; state_code?: string; city?: string; municipality?: string; street?: string; housenumber?: string; rank?: { confidence?: number; confidence_building_level?: number; match_type?: string } };

function normalized(value: unknown = ''): string {
  if (typeof value !== 'string') return '';
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function houseNumber(value = ''): string { return normalized(value).replace(/ /g, '').replace(/^0+(?=\d)/, ''); }
function streetName(value = ''): string {
  return normalized(value).replace(/^(r|av|tv|estr)\s/, (abbr) => ({ 'r ': 'rua ', 'av ': 'avenida ', 'tv ': 'travessa ', 'estr ': 'estrada ' })[abbr] ?? abbr);
}

export function destinationFrom(input: unknown): Destination | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const values = input as Record<string, unknown>;
  const fields = ['street', 'number', 'district', 'city'] as const;
  if (Object.keys(values).length !== fields.length || fields.some((f) => typeof values[f] !== 'string')) return null;
  const destination = Object.fromEntries(fields.map((f) => [f, (values[f] as string).trim().replace(/\s+/g, ' ')])) as Destination;
  if (fields.some((f) => !destination[f] || destination[f].length > MAX_ADDRESS_LENGTH) || !/^\d{1,6}\s?[a-z]?$/i.test(destination.number)) return null;
  if (![destination.city, destination.district, destination.street].every((value) => /\p{L}/u.test(value))) return null;
  return destination;
}

function point(value: Point): boolean {
  return Number.isFinite(value.lat) && Number.isFinite(value.lon) && Math.abs(value.lat) <= 90 && Math.abs(value.lon) <= 180;
}

function separation(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const x = Math.sin((a.lat - b.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((a.lon - b.lon) * rad / 2) ** 2;
  return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(x)));
}

function exactPoint(results: GeoResult[], destination: Destination, origin: Point): Point | null {
  const street = streetName(destination.street), district = normalized(destination.district), city = normalized(destination.city);
  const matches = results.filter((result) => result && point(result) && result.country_code === 'br' &&
    (normalized(result.state) === 'pernambuco' || normalized(result.state_code) === 'pe') &&
    [result.city, result.municipality].some((place) => normalized(place) === city) && streetName(result.street) === street &&
    houseNumber(result.housenumber) === houseNumber(destination.number) &&
    ['full_match', 'match_by_building'].includes(result.rank?.match_type ?? '') && (result.rank?.confidence ?? 0) >= 0.8 &&
    // Geoapify can echo a requested house number and mark it full_match even at a street-level point.
    (result.rank?.confidence_building_level ?? 0) >= 0.8 &&
    separation(origin, result) <= MAX_ESTIMATE_METERS);
  if (!matches.length) return null;
  // If the provider supplies neighborhood detail, reject a conflicting known neighborhood.
  const neighborhoods = (result: GeoResult) => {
    const geo = result as GeoResult & { district?: string; suburb?: string; neighbourhood?: string; quarter?: string };
    return [geo.district, geo.suburb, geo.neighbourhood, geo.quarter].filter(Boolean).map(normalized);
  };
  const districtMatches = matches.filter((result) => neighborhoods(result).includes(district));
  const candidates = districtMatches.length ? districtMatches : matches.filter((result) => !neighborhoods(result).length);
  if (!candidates.length || candidates.some((result) => separation(candidates[0], result) > 75)) return null;
  return candidates[0];
}

export async function estimate(destination: Destination, origin: Point, key: string, fetcher: typeof fetch = fetch) {
  if (!point(origin)) throw new Error('origin');
  const abort = AbortSignal.timeout(6500);
  const get = async (path: string, params: Record<string, string>) => {
    const url = new URL(path, PROVIDER);
    url.search = new URLSearchParams({ ...params, apiKey: key }).toString();
    const response = await fetcher(url, { signal: abort, redirect: 'error' });
    if (!response.ok) throw new Error('provider');
    return response.json();
  };
  const results = await get('/v1/geocode/search', {
    text: `${destination.street}, ${destination.number}, ${destination.district}, ${destination.city}, Pernambuco, Brasil`,
    filter: 'countrycode:br', bias: `proximity:${origin.lon},${origin.lat}`, limit: '5', format: 'json',
  });
  if (!Array.isArray(results?.results)) throw new Error('data');
  const target = exactPoint(results.results, destination, origin);
  if (!target) return null;
  const routes = await get('/v1/routing', {
    waypoints: `${origin.lat},${origin.lon}|${target.lat},${target.lon}`, mode: 'motorcycle', units: 'metric', format: 'geojson',
  });
  const details = routes?.features?.[0]?.properties;
  const raw = details?.distance;
  if (String(details?.distance_units).toLowerCase() !== 'meters' || typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0 || raw > MAX_ESTIMATE_METERS) return null;
  return { distance_m: Math.round(raw), estimate_cents: Math.round(raw * CENTAVOS_PER_KM / 1000) };
}
