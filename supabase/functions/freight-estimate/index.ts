import { destinationFrom, estimate } from './quote.ts';

const STOREFRONT = 'https://imperiolucenacessorios.com.br';
const BODY_LIMIT = 2048;
// Before launch, only two public venues and a synthetic invalid number may reach Geoapify.
const RELEASE_PROBES = new Set([
  'Avenida Liberdade|100|Carmo|Olinda',
  'Rua do Bom Jesus|197|Bairro do Recife|Recife',
  'Rua do Bom Jesus|999999|Bairro do Recife|Recife',
]);

async function readJson(req: Request): Promise<unknown> {
  if (!req.body) throw new Error('body');
  const reader = req.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > BODY_LIMIT) throw new Error('body');
      text += decoder.decode(value, { stream: true });
    }
  } finally { void reader.cancel().catch(() => undefined); }
}

Deno.serve(async (req) => {
  const suppliedOrigin = req.headers.get('origin');
  const responseHeaders = {
    'Access-Control-Allow-Origin': STOREFRONT,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  const reply = (status: number, data: unknown) => Response.json(data, { status, headers: responseHeaders });
  if (suppliedOrigin !== STOREFRONT) return reply(403, { status: 'unavailable' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: responseHeaders });
  if (req.method !== 'POST') return reply(405, { status: 'unavailable' });
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return reply(415, { status: 'unavailable' });
  const key = Deno.env.get('GEOAPIFY_API_KEY');
  const latText = Deno.env.get('FREIGHT_ORIGIN_LAT'), lonText = Deno.env.get('FREIGHT_ORIGIN_LON');
  const origin = { lat: Number(latText), lon: Number(lonText) };
  // Sanity check the pin is in greater Recife. Verify the exact Galeria Aurora entrance before enabling.
  if (!key || !latText || !lonText || !(origin.lat >= -8.3 && origin.lat <= -7.8 && origin.lon >= -35.1 && origin.lon <= -34.8)) return reply(503, { status: 'unavailable' });
  let body: unknown;
  try { body = await readJson(req); } catch { return reply(400, { status: 'invalid_address' }); }
  const destination = destinationFrom(body);
  if (!destination) return reply(400, { status: 'invalid_address' });
  const probe = [destination.street, destination.number, destination.district, destination.city].join('|');
  if (Deno.env.get('FREIGHT_ESTIMATE_LIVE') !== '1' && !RELEASE_PROBES.has(probe)) return reply(503, { status: 'unavailable' });
  const project = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!project || !serviceKey) return reply(503, { status: 'unavailable' });
  try {
    // CORS is not authentication. Reserve from a centralized budget before any call to Geoapify.
    const quota = await fetch(new URL('/rest/v1/rpc/reserve_freight_estimate', project), {
      method: 'POST', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(2000),
    });
    if (!quota.ok) return reply(503, { status: 'unavailable' });
    if (await quota.json() !== true) return reply(429, { status: 'unavailable' });
    const quote = await estimate(destination, origin, key);
    return reply(200, quote ? { status: 'estimated', ...quote } : { status: 'no_match' });
  } catch { return reply(503, { status: 'unavailable' }); }
});
