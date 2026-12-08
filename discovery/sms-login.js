'use strict';

window.atlasSms = (() => {
  const idleMs = 30 * 60 * 1000;
  const key = 'atlas.sms.session.v1';
  const endpoint = 'https://zion-app.functorz.com/zero/RZJyj4e9Vdl/api/graphql-v2';
  const mutation = 'mutation AtlasSms($request:String!){result:fz_af_d5a6f978_7746_006a_a405_a02e3d473ad7(request:$request)}';
  const dialog = document.getElementById('sms-login');
  const form = document.getElementById('sms-form');
  const inline = document.getElementById('mine-auth');
  const phone = document.getElementById('sms-phone');
  const code = document.getElementById('sms-code');
  const send = document.getElementById('sms-send');
  const status = document.getElementById('sms-status');
  const focusPrompt = () => document.getElementById('direction').focus({preventScroll:true});
  let state;
  try { state = JSON.parse(sessionStorage.getItem(key)); } catch {}
  let timer, pending, lastReport = 0, trailing;
  const cooldowns = new Map();

  function clear() {
    state = null;
    clearTimeout(trailing);
    atlasSession.expire();
  }
  function active() {
    if (state && atlasSession.currentPair()?.sms.ticket === state.ticket && Date.now() - state.last < idleMs) return true;
    if (state) clear();
    return false;
  }
  function open() {
    if (!dialog.open) {
      status.textContent = '';
      dialog.append(form);
      dialog.showModal();
      phone.focus();
      countdown();

    }
  }
  function randomSecret() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2,'0')).join('');
  }
  async function rpc(input, signal, identity) {
    const headers = {'Content-Type':'application/json'};
    if (identity) headers.Authorization = 'Bearer ' + atlasSession.currentPair()?.account.token;
    const request = identity ? {...input,ticket:identity.ticket} : input;
    const response = await fetch(endpoint, {method:'POST',headers,cache:'no-store',
      body:JSON.stringify({query:mutation,variables:{request:JSON.stringify(request)}}),
      signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000)});
    if (identity && response.status === 401) return {expired:true};
    if (!response.ok) throw new Error(response.status === 429 ? '请求较频繁，请稍后重试。' : '暂时无法连接登录服务，请稍后重试。');
    const body = await response.json();
    if (body.errors?.length) {
      if (identity && body.errors.some(error => Number(error.errorCode) === 401)) return {expired:true};
      const detail = body.errors.map(e => e.message).join(' ');
      if (/quota|余额|短信包/i.test(detail)) throw new Error('短信额度暂不可用，请稍后重试。');
      if (/frequency|频繁|too many|上限|间隔/i.test(detail)) throw new Error('发送过于频繁，请稍后重试。');
      throw new Error(input.op === 'verify' ? '登录未成功，请核对验证码或重新获取。' : '请求未完成，请稍后重试。');
    }
    return JSON.parse(body.data.result);
  }
  async function authorized(input, signal) {
    const identity = state;
    if (active()) {
      const result = await rpc(input,signal,identity);
      if (identity !== state) throw new Error('登录状态已变更');
      if (!result.expired) return result;
      clear();
    }
    if (!['activity','profile','social-profile','social-favorites','social-state'].includes(input.op)) open();
    const error = new Error('请先短信登录');
    error.name = 'LoginRequired';
    throw error;
  }
  function report() {
    if (!active()) return;
    lastReport = Date.now();
    authorized({op:'activity'}).catch(() => {});
  }
  function activity(event) {
    if (!event.isTrusted || document.visibilityState !== 'visible' || !active()) return;
    state.last = Date.now();
    sessionStorage.setItem(key,JSON.stringify(state));
    clearTimeout(trailing);
    if (state.last - lastReport >= 1000) report();
    else trailing = setTimeout(report,1000);
  }
  for (const type of ['input','keydown','pointerdown','wheel','touchmove']) {
    window.addEventListener(type,activity,{capture:true,passive:true});
  }
  function countdown() {
    const left = Math.ceil(((cooldowns.get(phone.value) || 0) - Date.now()) / 1000);
    if (left <= 0) { clearInterval(timer); timer = null; }
    else if (!timer) timer = setInterval(countdown, 500);
    send.disabled = Boolean(pending) || left > 0;
    send.textContent = left > 0 ? left + ' 秒后重发' : '获取验证码';
  }
  phone.addEventListener('input',() => { code.value = ''; status.textContent = ''; countdown(); });
  async function submit(verify) {
    if (pending || !phone.reportValidity() || (verify && !code.reportValidity())) return;
    const controller = new AbortController();
    pending = controller;
    phone.readOnly = code.readOnly = true;
    form.querySelector('[type="submit"]').disabled = true;
    countdown();
    status.textContent = verify ? '正在登录…' : '正在发送验证码…';
    try {
      const ticket = verify ? randomSecret() : undefined;
      const result = await rpc(verify ? {op:'verify',phone:phone.value,code:code.value,ticket,randomPassword:randomSecret()}
        : {op:'send',phone:phone.value},controller.signal);
      if (controller.signal.aborted) return;
      if (verify) {
        if (!result.token || !result.id || !result.nickname?.trim()) throw new Error('未收到登录确认，请重试。');
        state = {id:String(result.id),ticket,last:Date.now()};
        sessionStorage.setItem(key,JSON.stringify(state));
        accountCases.acceptSms(result.id,result.token,result.nickname);
        code.value = '';
        if (dialog.open) {
          dialog.close('signed-in');
          focusPrompt();
        } else if (location.hash === '#mine') {
          document.getElementById('mine-title').focus({preventScroll:true});
        }
      } else {
        cooldowns.set(phone.value, Date.now()+60000);
        status.textContent = '验证码已发送，5 分钟内有效。';
        code.focus();
      }
    } catch (error) {
      if (!controller.signal.aborted) status.textContent = error.message;
    } finally {
      if (pending === controller) {
        pending = null;
        phone.readOnly = code.readOnly = false;
        form.querySelector('[type="submit"]').disabled = false;
        countdown();
      }
    }
  }
  send.onclick = () => submit(false);
  form.onsubmit = event => { event.preventDefault(); submit(true); };
  document.getElementById('sms-cancel').onclick = () => dialog.close();
  dialog.addEventListener('close',() => {
    pending?.abort();
    if (!dialog.open) inline.append(form);
    code.value = '';
    dialog.returnValue = '';
  });
  return {authorized,open,active,counts:caseKey=>rpc({op:'social-counts',caseKey}),
    headers() { return active() ? {'Authorization':'Bearer '+accountCases.accessToken,'X-Atlas-Session':state.ticket} : {}; },
    async ready() {
      if (!active()) { open(); return false; }
      try { return Boolean((await authorized({op:'check'})).active); }
      catch (error) { if (dialog.open) return false; throw error; }
    }
  };
})();
