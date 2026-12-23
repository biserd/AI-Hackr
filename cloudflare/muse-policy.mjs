import {reject} from './policy.mjs';

// Apply the same restricted policy to the three callback origins specified by
// Muse Developer Platform, including its credential validation flow.
const MUSE_ORIGINS = new Set(['https://agent.meta.ai', 'https://muse.ai', 'https://platform.muse.ai']);
export const MUSE_SCOPES = new Set(['account:read', 'web:read', 'offline_access']);
export const MUSE_TOOLS = new Set(['get_account', 'get_url_markdown', 'get_url_json', 'scrape_url_elements']);

export function isMuseRedirect(redirect) {
  try { return MUSE_ORIGINS.has(new URL(redirect).origin); }
  catch { return false; }
}

export function isMuseConnection(identity) {
  return identity?.kind === 'oauth' && MUSE_ORIGINS.has(identity.oauthOrigin);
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
