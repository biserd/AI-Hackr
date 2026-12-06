import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { activationReport, firstScrapes } from '../activation.mjs';
import { CreditLedger } from '../credits.mjs';
import { Storage } from './storage.mjs';

test('activation uses the first successful scrape per eligible account across history pages', async () => {
  const storage = new Storage();
  let now = Date.UTC(2026, 11, 1);
  const ledger = new CreditLedger(storage, () => now);
  const customer = '10000000-0000-4000-8000-000000000001';
  const later = '20000000-0000-4000-8000-000000000002';
  const staff = '30000000-0000-4000-8000-000000000003';
  const reviewer = '40000000-0000-4000-8000-000000000004';
  const team = '50000000-0000-4000-8000-000000000005';
  for (const [id, email] of [[customer, 'one@example.com'], [later, 'two@example.com'],
      [staff, 'op.erator+test@googlemail.com'], [reviewer, 'review@example.com'], [team, 'worker@aihackr.com']]) {
    await storage.put('user:' + id, { id, email, trialLimit: 1000 });
  }
  await storage.put('reviewer:user-id', reviewer);
  async function settle(id, operation, used) {
    const op = randomUUID();
    await ledger.reserve(id, op, 1, { operation, url: 'https://example.com/' });
    await ledger.settle(id, op, used);
  }
  await settle(customer, 'crawl', 1);
  await settle(customer, 'scrape', 0);
  now = Date.UTC(2026, 11, 2);
  for (let i = 0; i < 64; i++) await settle(customer, 'scrape', 1);
  now = Date.UTC(2026, 11, 3);
  for (const user of [customer, later, staff, reviewer, team]) await settle(user, 'scrape', 1);
  const filters = { asOf: now + 1, excludeEmails: ['operator@gmail.com'] };
  const first = await firstScrapes(storage, filters);
  assert.deepEqual(first.days, { '2026-12-02': 1 });
  assert.ok(first.next);
  const second = await firstScrapes(storage, { ...filters, after: first.next });
  assert.deepEqual(second.days, { '2026-12-03': 1 });
  assert.equal(second.next, null);
  const before = await firstScrapes(storage, { ...filters, after: first.next, asOf: now });
  assert.deepEqual(before.days, {});
});

test('only the operator credential can obtain the aggregate activation report', async () => {
  const key = randomUUID() + randomUUID();
  const env = {
    AIHACKR_API_KEY: key,
    ACCOUNT_DIRECTORY: { getByName: () => ({ firstScrapes: async filters => ({
      ok: true, value: { asOf: filters.asOf, days: { '2026-12-02': 2 }, next: null },
    }) }) },
  };
  function request(token, body = {}) {
    return new Request('https://aihackr.com/api/internal/activation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body),
    });
  }
  await assert.rejects(activationReport(request(), env), { code: 'AUTH_REQUIRED' });
  await assert.rejects(activationReport(request('ahk_live_' + randomUUID()), env), { code: 'AUTH_REQUIRED' });
  await assert.rejects(activationReport(request(key, { after: 'user:unrelated' }), env), { code: 'INVALID_INPUT' });
  const response = await activationReport(request(key), env);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await response.json()).days, { '2026-12-02': 2 });
});
