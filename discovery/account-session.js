'use strict';

const atlasSession = (() => {
  const accountKey = 'atlas.account.session';
  const smsKey = 'atlas.sms.session.v1';
  const idleMs = 30 * 60 * 1000;
  let identity = null;
  let timer;
  let verifying;

  function read(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  }
  function currentPair() {
    const account = read(accountKey);
    const sms = read(smsKey);
    if (!account?.id || !account.token || sms?.id !== account.id || !/^[a-f0-9]{64}$/.test(sms.ticket) ||
        !Number.isFinite(sms.last) || Date.now() >= sms.last + idleMs) return null;
    return {account,sms};
  }
  function expire() {
    clearTimeout(timer);
    verifying = null;
    identity = null;
    sessionStorage.removeItem(accountKey);
    sessionStorage.removeItem(smsKey);
    window.dispatchEvent(new Event('atlas-session-change'));
  }
  function schedule() {
    clearTimeout(timer);
    const pair = currentPair();
    if (pair) timer = setTimeout(schedule, pair.sms.last + idleMs - Date.now() + 1);
    else expire();
  }
  function accept(account) {
    identity = account;
    sessionStorage.setItem(accountKey,JSON.stringify(account));
    schedule();
    window.dispatchEvent(new Event('atlas-session-change'));
  }
  async function restore() {
    const pair = currentPair();
    if (!pair) { expire(); return; }
    if (verifying === pair.sms.ticket) return;
    verifying = pair.sms.ticket;
    try {
      const response = await fetch('https://zion-app.functorz.com/zero/RZJyj4e9Vdl/api/graphql-v2', {
        method:'POST', cache:'no-store', signal:AbortSignal.timeout(15000),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+pair.account.token},
        body:JSON.stringify({query:'mutation AtlasSms($request:String!){result:fz_af_d5a6f978_7746_006a_a405_a02e3d473ad7(request:$request)}',
          variables:{request:JSON.stringify({op:'profile',ticket:pair.sms.ticket})}})
      });
      const body = await response.json();
      if (currentPair()?.sms.ticket !== pair.sms.ticket) return;
      if (response.status === 401 || body.errors?.some(e=>Number(e.errorCode)===401)) { expire(); return; }
      if (!response.ok || body.errors?.length) return;
      const profile = JSON.parse(body.data.result);
      if (profile.expired) { expire(); return; }
      if (typeof profile.nickname === 'string' && profile.nickname.trim())
        accept({...pair.account,method:'sms',nickname:profile.nickname,username:profile.nickname});
    } catch { /* A network failure does not authenticate a restored account. */ }
    finally { if (verifying === pair.sms.ticket) verifying = null; }
  }
  window.addEventListener('pageshow',restore);
  window.addEventListener('online',restore);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) restore(); });
  return {currentPair,accept,expire,restore,get identity(){return currentPair() ? identity : null;}};
})();
