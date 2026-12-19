import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
try {
  await db.exec('create schema private; create role anon; create role authenticated; create role service_role;');
  await db.exec(await readFile(new URL('../supabase/migrations/20261218213000_freight_estimate_quota.sql', import.meta.url), 'utf8'));
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query('select public.reserve_freight_estimate()'), { code: '42501' });
    await db.exec('reset role');
  }
  const reserve = async () => (await db.query('select public.reserve_freight_estimate() as ok')).rows[0].ok;
  await db.exec('set role service_role');
  assert.equal(await reserve(), true);
  assert.equal(await reserve(), false); // burst blocked, even outside the browser
  await db.exec('reset role; update private.freight_estimate_quota set attempts=399, last_request=last_request-interval \'2 seconds\'; set role service_role;');
  assert.equal(await reserve(), true);
  await db.exec('reset role; update private.freight_estimate_quota set last_request=last_request-interval \'2 seconds\'; set role service_role;');
  assert.equal(await reserve(), false);
  await db.exec('reset role; update private.freight_estimate_quota set usage_day=usage_day-1; set role service_role;');
  assert.equal(await reserve(), true);
  await db.exec('reset role');
  assert.equal((await db.query('select attempts from private.freight_estimate_quota')).rows[0].attempts, 1);
  console.log('Quota: migration, permissions, burst limit, 400/day cap and UTC reset passed');
} finally { await db.close(); }
