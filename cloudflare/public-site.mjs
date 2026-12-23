import {pages} from '../content/manifest.mjs';
const routes=new Map([['/','/index.html'],['/dashboard','/dashboard.html'],['/connections','/connections.html'],['/reviewer','/reviewer.html'],...pages.map(p=>[p.path,p.path+'.html'])]);
const files=new Map(['/growth.css','/growth.mjs','/analytics.mjs','/lab.mjs','/openapi.json','/app.mjs','/email-code.mjs','/account.mjs','/style.css','/content.mjs','/marketing.css','/dashboard.mjs','/dashboard.css','/connections.mjs','/reviewer.mjs','/oauth.mjs','/oauth.css','/aihackr-plugin.zip','/docs-search.json','/robots.txt','/sitemap.xml','/rss.xml','/assets/aihackr-wordmark.svg','/assets/aihackr-mark.svg','/assets/social-card.png'].map(path=>[path,path]));
const aliases=new Map([['/index.html','/'],['/dashboard.html','/dashboard'],['/web-data','/'],['/web-data/','/'],...pages.map(p=>[p.path+'.html',p.path])]);
const baseCsp="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
export async function publicSite(request,env){
  if(!['GET','HEAD'].includes(request.method))return null;
  const url=new URL(request.url),path=url.pathname,stage=url.hostname!=='aihackr.com';
  // Google runs only in this empty, non-indexable production document.
  // Keep the site's existing CSP intact, including on the public playground.
  if(path==='/analytics/frame'&&!stage&&url.protocol==='https:'&&!url.search){
    const csp="default-src 'none'; script-src 'self' https://www.googletagmanager.com; connect-src https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; img-src https://*.google-analytics.com https://*.googletagmanager.com; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
    return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Analytics</title><script type="module" src="/analytics.mjs"></script></head><body></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
  }
  if(path==='/.well-known/openai-apps-challenge'){
    const asset=await env.ASSETS.fetch(new URL(path,url));
    return new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=60','X-Robots-Tag':'noindex'}});
  }
  const museChallenge=path.match(/^\/\.well-known\/muse-challenge\/([a-f0-9]{64})$/);
  if(museChallenge){
    // Only the operator-provisioned challenge is valid. Echoing an arbitrary
    // requested token would let another developer claim this host.
    const asset=await env.ASSETS.fetch(new URL('/.well-known/muse-challenge.txt',url));
    const text=asset.ok?(await asset.text()).trim():'';
    const valid=text==='muse-challenge='+museChallenge[1];
    return new Response(valid&&request.method==='GET'?text:null,{
      status:valid?200:404,
      headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'},
    });
  }
  const target=aliases.get(path)??(path.endsWith('/')&&routes.has(path.slice(0,-1))?path.slice(0,-1):null);
  if(target!==null&&target!==undefined){url.pathname=target;return new Response(null,{status:308,headers:{Location:url.href,...(stage?{'X-Robots-Tag':'noindex, nofollow'}:{})}});}
  if(path==='/robots.txt'&&stage)return new Response(request.method==='HEAD'?null:'User-agent: *\nDisallow: /\n',{headers:{'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, nofollow'}});
  const assetPath=routes.get(path)??files.get(path);
  // Unknown website paths return a real 404; never serve the app as a soft 404.
  if(!assetPath&&/^\/(?:api|v[12]|mcp|auth|oauth|health)(?:\/|$)/.test(path))return null;
  url.pathname=assetPath??'/404.html';
  const asset=await env.ASSETS.fetch(new Request(url,{method:request.method,headers:request.headers}));
  const headers=new Headers(asset.headers);headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','strict-origin-when-cross-origin');
  const html=routes.has(path)||!assetPath;
  if(html){
    const hashResponse=await env.ASSETS.fetch(new URL('/csp-hashes.json',url));
    const hashes=hashResponse.ok?(await hashResponse.json())[path]??[]:[];
    headers.set('Content-Security-Policy',baseCsp.replace("script-src 'self'","script-src 'self'"+(hashes.length?' '+hashes.join(' '):'')));
    headers.set('Content-Type','text/html; charset=utf-8');
    if(assetPath)headers.set('Link','<https://aihackr.com'+path+'>; rel="canonical"');
  }
  if(stage||!assetPath||['/dashboard','/connections','/reviewer'].includes(path))headers.set('X-Robots-Tag',stage?'noindex, nofollow':'noindex');
  if(['/sitemap.xml','/rss.xml'].includes(path))headers.set('Content-Type',path==='/rss.xml'?'application/rss+xml; charset=utf-8':'application/xml; charset=utf-8');
  headers.set('Cache-Control',!assetPath||['/connections','/reviewer'].includes(path)?'no-store':stage?'no-cache':html?'public, max-age=0, must-revalidate':'public, max-age=3600');
  return new Response(request.method==='HEAD'?null:asset.body,{status:assetPath?asset.status:404,headers});
}
