import { test } from 'node:test';
import assert from 'node:assert/strict';

// Deno runtime is simulated; production project, credentials, providers and addresses are never used.
test('edge handler validates before reserving quota and makes no provider call when reservation fails', async () => {
  const storefront = 'https://imperiolucenacessorios.com.br';
  const env: Record<string, string> = { GEOAPIFY_API_KEY: 'fake', SUPABASE_URL: 'https://fake.invalid', SUPABASE_SERVICE_ROLE_KEY: 'fake' };
  let handler!: (req: Request) => Promise<Response>;
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.Deno = { env: { get: (k: string) => env[k] }, serve: (fn: typeof handler) => { handler = fn; } };
  const realFetch = globalThis.fetch, calls: string[] = [];
  let reserve = false;
  globalThis.fetch = async (input) => {
    const url = new URL(input as URL);
    calls.push(url.host+url.pathname);
    if (url.host === 'fake.invalid') return Response.json(reserve);
    assert.equal(url.host, 'api-eu.geoapify.com');
    return Response.json({ results: [] });
  };
  const body = { street: 'Rua de Demonstração', number: '10', district: 'Bairro de Teste', city: 'Olinda' };
  const req = (args: { origin?: string; method?: string; body?: unknown } = {}) => new Request('https://fake.invalid/freight-estimate', {
    method: args.method ?? 'POST', headers: { origin: args.origin ?? storefront, 'Content-Type': 'application/json' },
    body: args.method === 'OPTIONS' ? undefined : JSON.stringify(args.body ?? body),
  });
  try {
    await import('../supabase/functions/freight-estimate/index.ts');
    assert.equal((await handler(req({ origin:'https://other.invalid' }))).status, 403);
    assert.equal((await handler(req({ method:'OPTIONS' }))).headers.get('Access-Control-Allow-Origin'), storefront);
    assert.equal((await handler(req())).status, 503); // No origin configuration
    env.FREIGHT_ORIGIN_LAT = '-8.01'; env.FREIGHT_ORIGIN_LON = '-34.87';
    assert.equal((await handler(req({ body: { ...body, name:'Teste' } }))).status, 400);
    assert.equal((await handler(req({ body: { ...body, street:'x'.repeat(4096) } }))).status, 400);
    assert.equal((await handler(req())).status, 503); // Non-public address blocked until enabled
    assert.deepEqual(calls, []);
    env.FREIGHT_ESTIMATE_LIVE = '1';
    assert.equal((await handler(req())).status, 429);
    assert.deepEqual(calls, ['fake.invalid/rest/v1/rpc/reserve_freight_estimate']);
    reserve = true;
    const result = await handler(req());
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await result.json(), { status:'no_match' });
    assert.equal(calls.at(-1), 'api-eu.geoapify.com/v1/geocode/search');
  } finally { globalThis.fetch = realFetch; delete globals.Deno; }
});
