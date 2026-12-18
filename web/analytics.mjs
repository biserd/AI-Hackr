// Public HTML only. The existing aggregate counters in growth.mjs are independent.
export const measurementId = 'G-LHF15DW6Z3';
const preference = 'aihackr.analytics.v1';
const lifetime = 180 * 86400;
const origin = 'https://aihackr.com';
const optedOut = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';

export function decision() {
  if (optedOut()) return 'blocked';
  try {
    const saved = JSON.parse(localStorage.getItem(preference));
    if (typeof saved?.expires === 'number' && saved.expires > Date.now() && ['yes','no'].includes(saved.choice)) return saved.choice;
  } catch { /* Missing or inaccessible storage never grants permission. */ }
  return null;
}

export function referral(value) {
  try {
    const url = new URL(value);
    // Keep only recognized public origins. Drop paths, parameters and private hosts.
    if (url.protocol === 'https:' && /^(?:www\.)?(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?|github\.com|bing\.com|duckduckgo\.com|mcptry\.com|mcpservers\.org|smithery\.ai|glama\.ai|chatgpt\.com|reddit\.com|linkedin\.com|x\.com)$/.test(url.hostname)) return 'https://' + url.hostname + '/';
  } catch { /* Direct visit. */ }
  return '';
}

function clearCookies() {
  for (const name of ['_ga', '_ga_' + measurementId.slice(2)]) {
    for (const domain of ['', '; Domain=aihackr.com']) {
      try { document.cookie = name + '=; Path=/; Max-Age=0; Secure; SameSite=Lax' + domain; }
      catch { /* Browser policy prevents cookie access. */ }
    }
  }
}

function publicPage() {
  if (location.origin !== origin || self !== top) return;
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const footer = document.querySelector('.site-footer nav');
  if (!footer || canonical !== origin + location.pathname || /^\/(?:api|auth|oauth|dashboard|reviewer|connections|mcp|v[12])(?:\/|$)/.test(location.pathname)) return;

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'analytics-settings';
  settings.textContent = 'Cookie settings';
  const panel = document.createElement('section');
  panel.className = 'analytics-choice';
  panel.setAttribute('aria-labelledby','analytics-label');
  panel.id = 'analytics-choice';
  panel.hidden = true;
  panel.innerHTML = '<div><strong id="analytics-label">Allow Google Analytics?</strong><p>Optional cookies help us see which public pages people use. You can change this in Cookie settings. <a href="/cookies#analytics">Details</a></p></div><div class="analytics-actions"><button type="button" data-choice="no">Decline</button><button type="button" data-choice="yes">Allow</button></div>';
  settings.setAttribute('aria-controls',panel.id);
  const show = visible => {
    panel.hidden = !visible;
    settings.setAttribute('aria-expanded',String(visible));
  };
  let frame;
  function stop() {
    if (frame) {
      frame.contentWindow['ga-disable-' + measurementId] = true;
      frame.remove();
      frame = null;
    }
    clearCookies();
  }
  function sync() {
    const choice = decision();
    show(!choice);
    if (choice !== 'yes') {
      stop();
      return;
    }
    if (frame) return;
    // A separate document keeps automatic form, history, search and link
    // measurement away from sign-in fields, tools and the live playground.
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('aria-hidden','true');
    frame.title = 'Optional analytics';
    frame.referrerPolicy = 'no-referrer';
    frame.dataset.page = canonical;
    frame.dataset.title = document.title;
    frame.dataset.referral = referral(document.referrer);
    frame.src = '/analytics/frame';
    document.body.append(frame);
  }
  if (optedOut()) { stop(); return; }
  document.body.append(panel);
  footer.append(settings);
  settings.addEventListener('click', () => {
    show(true);
    panel.querySelector('button').focus({preventScroll:true});
  });
  panel.addEventListener('click', event => {
    if (event.target.dataset.choice === 'close') { show(false); return; }
    const choice = event.target.dataset.choice;
    if (!['yes','no'].includes(choice)) return;
    try {
      localStorage.setItem(preference,JSON.stringify({choice,expires:Date.now()+lifetime*1000}));
    } catch {
      stop();
      panel.querySelector('p').textContent = 'Analytics stays off because this browser cannot save your choice.';
      panel.querySelector('[data-choice="yes"]').hidden = true;
      const close = panel.querySelector('[data-choice="no"]');
      close.textContent = 'Close';
      close.dataset.choice = 'close';
      return;
    }
    sync();
  });
  window.addEventListener('storage', e => { if (!e.key || e.key === preference) sync(); });
  window.addEventListener('pageshow', e => { if (e.persisted) sync(); });
  sync();
}

function framePage() {
  if (location.origin !== origin || location.pathname !== '/analytics/frame' || self === top || decision() !== 'yes') return;
  const data = window.frameElement?.dataset;
  if (!data || data.page !== origin + parent.location.pathname || parent !== top) return;
  const tag = document.createElement('script');
  tag.async = true;
  tag.referrerPolicy = 'no-referrer';
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  window.dataLayer = [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('js', new Date());
  gtag('config', measurementId, {
    page_location:data.page, page_title:data.title, page_referrer:data.referral,
    send_page_view:true, allow_google_signals:false, allow_ad_personalization_signals:false,
    cookie_domain:'none', cookie_expires:lifetime, cookie_update:false, cookie_flags:'SameSite=Lax;Secure'
  });
  document.head.append(tag);
}

if (typeof window !== 'undefined') {
  if (location.pathname === '/analytics/frame') framePage();
  else publicPage();
}
