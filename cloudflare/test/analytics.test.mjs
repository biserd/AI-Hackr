import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {publicSite} from '../public-site.mjs';
import {decision,measurementId,referral} from '../../web/analytics.mjs';

test('AIHackr analytics requires a current opt-in and honors privacy signals',t=>{
  const pref = {choice:'yes',expires:Date.now()+60000};
  const nav = {};
  const fixtures = {navigator:nav,window:{},localStorage:{getItem:()=>JSON.stringify(pref)}};
  for(const [key,value] of Object.entries(fixtures)){
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else delete globalThis[key]});
  }
  assert.equal(measurementId,'G-LHF15DW6Z3');
  assert.equal(decision(),'yes');
  nav.doNotTrack='1';assert.equal(decision(),'blocked');
  nav.doNotTrack='0';nav.globalPrivacyControl=true;assert.equal(decision(),'blocked');
  nav.globalPrivacyControl=false;pref.choice='no';assert.equal(decision(),'no');
  pref.choice='yes';pref.expires=Date.now()-500;assert.equal(decision(),null);
  fixtures.localStorage.getItem=()=>'{';assert.equal(decision(),null);
  fixtures.localStorage.getItem=()=>{throw Error('blocked')};assert.equal(decision(),null);
});

test('GA receives only recognized referral origins and no private paths',()=>{
  assert.equal(referral('https://github.com/private/repo?q=user#ref'),'https://github.com/');
  assert.equal(referral('https://www.google.com/search?q=private'),'https://www.google.com/');
  for (const url of ['', 'https://github.com.example.org/', 'https://aihackr.com/dashboard', 'https://internal.example.org/file']) assert.equal(referral(url),'');
});

test('only a production measurement frame allows the tag, with no inline scripts',async()=>{
  const env={ASSETS:{fetch:async()=>new Response('missing',{status:404})}};
  const get=(path,base='https://aihackr.com')=>publicSite(new Request(base+path),env);
  const frame=await get('/analytics/frame');
  assert.equal(frame.status,200);
  assert.match(frame.headers.get('x-robots-tag'),/noindex/);
  const csp=frame.headers.get('content-security-policy');
  assert.match(csp,/script-src 'self' https:\/\/www\.googletagmanager\.com;/);
  assert.match(csp,/frame-ancestors 'self'/);
  assert.doesNotMatch(csp,/unsafe-inline|unsafe-eval/);
  assert.equal((await get('/analytics/frame?url=example')).status,404);
  assert.equal((await get('/analytics/frame','https://aihackr-browser-run-stage.biser-d.workers.dev')).status,404);
  for (const path of ['/','/docs','/dashboard','/connections','/reviewer']){
    const page=await get(path);
    assert.doesNotMatch(page.headers.get('content-security-policy'),/google/);
  }
  for(const name of ['dashboard','connections','reviewer']){
    const html=await readFile(new URL('../../web/'+name+'.html',import.meta.url),'utf8');
    assert.doesNotMatch(html,/analytics\.mjs|googletagmanager/);
  }
});
