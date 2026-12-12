import { directoryCall } from './accounts.mjs';
import { authorized } from './gateway.mjs';
import { boundedJson, json, onlyKeys, reject } from './policy.mjs';

const entryKey = /^ledger:([a-f0-9-]{36}):[0-9]{13}:[a-f0-9-]{36}$/;
const cursorKey = /^ledger:[a-f0-9-]{36}(?:;|:[0-9]{13}:[a-f0-9-]{36})$/;
const pageSize = 128;

export function emailIdentity(email) {
  const [local, domain] = email.trim().toLowerCase().split('@');
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return email.trim().toLowerCase();
  return local.split('+')[0].replaceAll('.', '') + '@gmail.com';
}

// Credit settlements are already durable and shared by REST, the playground,
// and MCP. Scan chronologically within each account so older customers are
// counted on their actual first recorded scrape day, including across pages.
export async function firstScrapes(storage, { after, asOf, excludeEmails }) {
  const excluded = new Set(excludeEmails.map(emailIdentity));
  const reviewerId = await storage.get('reviewer:user-id');
  const rows = await storage.list({ prefix: 'ledger:', limit: pageSize, ...(after ? { startAfter: after } : {}) });
  const days = {};
  let resolvedUser;
  let next = null;
  for (const [key, entry] of rows) {
    const userId = entryKey.exec(key)?.[1];
    if (!userId) throw new Error('Unexpected activation ledger key');
    next = key;
    if (resolvedUser === userId) {
      next = 'ledger:' + userId + ';';
      continue;
    }
    if (entry.type !== 'settle' || entry.operation !== 'scrape' || !Number.isSafeInteger(entry.units) || entry.units <= 0 ||
        !Number.isSafeInteger(entry.at) || entry.at >= asOf) continue;
    const user = await storage.get('user:' + userId);
    if (user?.email && userId !== reviewerId && !user.email.endsWith('@aihackr.com') &&
        !excluded.has(emailIdentity(user.email))) {
      const day = new Date(entry.at).toISOString().slice(0, 10);
      days[day] = (days[day] ?? 0) + 1;
    }
    resolvedUser = userId;
    next = 'ledger:' + userId + ';';
  }
  return { asOf, days, next: rows.size === pageSize ? next : null };
}

export async function activationReport(request, env, now = Date.now()) {
  await authorized(request, env);
  const body = await boundedJson(request, 8192);
  onlyKeys(body, ['after', 'asOf', 'excludeEmails']);
  const { after, asOf = now, excludeEmails = [] } = body;
  if ((after !== undefined && (typeof after !== 'string' || !cursorKey.test(after))) ||
      !Number.isSafeInteger(asOf) || asOf <= 0 || asOf > now ||
      !Array.isArray(excludeEmails) || excludeEmails.length > 50 ||
      excludeEmails.some(email => typeof email !== 'string' || !/^[^\s@]{1,200}@[^\s@]{1,100}$/.test(email))) {
    reject('INVALID_INPUT', 'Invalid activation report filters.');
  }
  return json(await directoryCall(env, 'firstScrapes', { after, asOf, excludeEmails }));
}
