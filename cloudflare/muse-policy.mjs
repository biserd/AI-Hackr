import {reject} from './policy.mjs';

// Only a validated OAuth grant whose registered redirect is on Meta's agent
// origin receives the Muse-specific behavior. Do not trust client names.
export const MUSE_ORIGIN = 'https://agent.meta.ai';
export const MUSE_SCOPES = new Set(['account:read', 'web:read', 'offline_access']);
export const MUSE_TOOLS = new Set(['get_account', 'get_url_markdown', 'get_url_json', 'scrape_url_elements']);

export function isMuseRedirect(redirect) {
  try { return new URL(redirect).origin === MUSE_ORIGIN; }
  catch { return false; }
}

export function isMuseConnection(identity) {
  return identity?.kind === 'oauth' && identity.oauthOrigin === MUSE_ORIGIN;
}

const metaDomains = ['facebook.com', 'fb.com', 'fb.me', 'fbcdn.net', 'fbsbx.com',
  'instagram.com', 'cdninstagram.com', 'messenger.com', 'threads.net', 'threads.com',
  'whatsapp.com', 'wa.me', 'whatsapp.net', 'meta.com', 'meta.ai', 'muse.ai', 'oculus.com'];
const domainPattern = metaDomains.map(domain => domain.replaceAll('.', '\\.')).join('|');
export const museBlockedRequest = '^https?://(?:[^/?#]+\\.)?(?:' + domainPattern + ')\\.?(?::[0-9]+)?(?:[/?#]|$)';

export function requireMuseTarget(raw) {
  const host = new URL(raw).hostname.replace(/\.$/, '').toLowerCase();
  if (metaDomains.some(domain => host === domain || host.endsWith('.' + domain))) {
    reject('TARGET_RESTRICTED', 'Muse cannot retrieve content from Meta services or their social networks.', 403);
  }
}
