import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, type Destination } from '../supabase/functions/freight-estimate/quote.ts';

// Compact fixtures based on the official Geoapify playground results from 2026-12-18.
// Public venues only. They run without contacting Geoapify or a Supabase project.
const origin = { lat: -8.0268042, lon: -34.8739587 };
const places = [
  { label: 'Biblioteca Pública de Olinda', destination: { street: 'Avenida Liberdade', number: '100', district: 'Carmo', city: 'Olinda' }, lat: -8.016464, lon: -34.848858, meters: 4774, cents: 477 },
  { label: 'Sinagoga Kahal Zur Israel', destination: { street: 'Rua do Bom Jesus', number: '197', district: 'Bairro do Recife', city: 'Recife' }, lat: -8.0618906, lon: -34.871362, meters: 5978, cents: 598 },
] as const;

for (const place of places) {
  test(`match the public address, fixed entrance and motorcycle quote: ${place.label}`, async () => {
    const sent: URL[] = [];
    const fixture = async (input: string | URL | Request) => {
      const url = new URL(input as URL);
      sent.push(url);
      if (url.pathname === '/v1/geocode/search') {
        const { city, district, street, number } = place.destination;
        return Response.json({ results: [{ lat: place.lat, lon: place.lon, country_code: 'br', state_code: 'PE', city, district: city, suburb: district, street, housenumber: number, rank: { confidence: 1, confidence_building_level: 1, match_type: 'full_match' } }] });
      }
      return Response.json({ features: [{ properties: { mode: 'motorcycle', distance: place.meters, distance_units: 'meters' } }] });
    };
    assert.deepEqual(await estimate(place.destination, origin, 'fixture-only', fixture), { distance_m: place.meters, estimate_cents: place.cents });
    assert.equal(sent.length, 2);
    assert.equal(sent[1].searchParams.get('waypoints'), `${origin.lat},${origin.lon}|${place.lat},${place.lon}`);
    assert.equal(sent[1].searchParams.get('mode'), 'motorcycle');
  });
}

test('do not call routing when the matching provider hit has no reliable house number', async () => {
  const destination: Destination = { ...places[1].destination, number: '999999' };
  const fixture: typeof fetch = async (input) => {
    assert.equal(new URL(input as URL).pathname, '/v1/geocode/search');
    return Response.json({ results: [{ lat: -8.062168, lon: -34.871412, country_code: 'br', state_code: 'PE', city: destination.city, street: destination.street, housenumber: destination.number, rank: { confidence: 0.5, confidence_building_level: 0, match_type: 'full_match' } }] });
  };
  assert.equal(await estimate(destination, origin, 'fixture-only', fixture), null);
});
