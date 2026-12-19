import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinationFrom, estimate } from '../supabase/functions/freight-estimate/quote.ts';

// Synthetic addresses and simulated Geoapify responses. Never reaches a provider.
const origin = { lat: -8.01, lon: -34.87 };
const address = { street: 'R. de Demonstração', number: '10', district: 'Bairro de Teste', city: 'Olinda' };
const exact = { lat: -8.02, lon: -34.89, country_code: 'br', state_code: 'PE', city: 'Olinda', district: 'Bairro de Teste', street: 'Rua de Demonstração', housenumber: '10', rank: { match_type: 'full_match', confidence: 0.96, confidence_building_level: 1 } };
const route = (distance: number, units = 'meters') => ({ features: [{ properties: { distance, distance_units: units } }] });
const provider = (points: unknown[], routing = route(7400)) => {
  const seen: URL[] = [];
  const fake = async (input: RequestInfo | URL) => {
    const url = new URL(input as URL);seen.push(url);
    return Response.json(url.pathname === '/v1/geocode/search' ? { results: points } : routing);
  };
  return { seen, fake };
};

test('rate and metric motorcycle route from the fixed origin', async () => {
  const { fake, seen } = provider([exact]);
  assert.deepEqual(await estimate(address, origin, 'simulated', fake), { distance_m: 7400, estimate_cents: 740 });
  assert.equal(seen[0].host, 'api-eu.geoapify.com');
  assert.match(seen[0].searchParams.get('text')!, /Demonstração, 10, Bairro de Teste, Olinda, Pernambuco, Brasil/);
  assert.equal(seen[1].searchParams.get('waypoints'), '-8.01,-34.87|-8.02,-34.89');
  assert.equal(seen[1].searchParams.get('mode'), 'motorcycle');
  assert.equal(seen[1].searchParams.get('units'), 'metric');
});

test('rounds currency to cents without rounding kilometers first', async () => {
  const { fake } = provider([exact], route(7405.9));
  assert.deepEqual(await estimate(address, origin, 'simulated', fake), { distance_m: 7406, estimate_cents: 741 });
});

test('blocks partial, wrong number/city/district/state and ambiguous geocoding', async () => {
  const fixtures = [[], [{ ...exact, rank: { ...exact.rank, match_type: 'match_by_street' } }],
    [{ ...exact, rank: { ...exact.rank, confidence_building_level: 0 } }],
    [{ ...exact, rank: { ...exact.rank, confidence_building_level: undefined } }],
    [{ ...exact, housenumber: '11' }], [{ ...exact, city: 'Recife' }], [{ ...exact, district: 'Outro' }],
    [{ ...exact, state_code: 'PB' }], [{ ...exact, country_code: 'pt' }], [exact, { ...exact, lat: -8.06 }]];
  for (const fixture of fixtures) {
    const { fake, seen } = provider(fixture);
    assert.equal(await estimate(address, origin, 'simulated', fake), null);
    assert.equal(seen.length, 1);
  }
});

test('rejects no route, wrong units and out-of-range routes; provider exceptions do not invent a quote', async () => {
  for (const routing of [route(0), route(15, 'miles'), route(160_000), { features: [] }]) {
    const { fake } = provider([exact], routing);
    assert.equal(await estimate(address, origin, 'simulated', fake), null);
  }
  await assert.rejects(estimate(address, origin, 'simulated', async () => new Response('', { status: 429 })), /provider/);
});

test('requires four destination fields and rejects extra customer information', () => {
  assert.deepEqual(destinationFrom(address), address);
  for (const bad of [null, { ...address, city: '' }, { ...address, number: 's/n' }, { ...address, name: 'Pessoa Teste' }, { ...address, street: 'x'.repeat(121) }]) {
    assert.equal(destinationFrom(bad), null);
  }
});
