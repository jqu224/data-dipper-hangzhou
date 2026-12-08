'use strict';

(() => {
  const dock = document.querySelector('.sections');
  const sidebar = document.querySelector('.sidebar .bar');
  const mine = (sidebar ? '' : 'index.html') + '#mine';
  const widget = document.createElement('div');
  widget.className = 'account-entry';
  widget.innerHTML = '<button class="account-trigger" type="button"><span class="account-avatar" aria-hidden="true"></span><span class="account-name"></span><small class="account-state" hidden>已登录</small></button>';
  const trigger = widget.querySelector('button');
  const menu = document.createElement('div');
  menu.id = 'profile-menu';
  menu.popover = 'auto';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label','账户菜单');
  menu.innerHTML = '<a role="menuitem" tabindex="-1">我的</a><button role="menuitem" tabindex="-1">消息</button><button role="menuitem" tabindex="-1">设置</button><button role="menuitem" tabindex="-1">登出</button>';
  const [personal,messages,settings,logout] = menu.children;
  const greeting = document.createElement('p');
  greeting.className = 'account-greeting';
  menu.prepend(greeting);
  const question = document.createElement('div');
  question.className = 'account-confirmation';
  question.hidden = true;
  question.innerHTML = '<span>确认登出吗？</span><button type="button" role="menuitem" tabindex="-1" aria-label="确认登出">确认</button>';
  const confirm = question.querySelector('button');
  menu.append(question);
  personal.href = mine;
  document.body.append(menu);
  const inbox = document.createElement('dialog');
  inbox.className = 'account-inbox';
  inbox.setAttribute('aria-labelledby','account-inbox-title');
  inbox.innerHTML = '<h2 id="account-inbox-title">消息</h2><p></p><form method="dialog"><button>关闭</button></form>';
  document.body.append(inbox);
  let identity;
  function resetConfirmation() {
    question.hidden = true;
    logout.hidden = false;
  }
  function greet() {
    const hour = new Date().getHours();
    const salutation = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    greeting.textContent = salutation + '，' + widget.querySelector('.account-name').textContent;
  }
  function refresh() {
    identity = atlasSession.identity;
    const name = identity?.nickname || '登录';
    widget.querySelector('.account-name').textContent = name;
    const avatar = widget.querySelector('.account-avatar');
    avatar.textContent = identity ? Array.from(name)[0] : '';
    if (!identity) avatar.append(document.querySelector('#mine-nav-link svg').cloneNode(true));
    widget.querySelector('.account-state').hidden = !identity;
    trigger.setAttribute('aria-label',identity ? name+'，已登录，账户菜单' : '登录');
    if (identity) {
      trigger.setAttribute('aria-haspopup','menu');
      trigger.setAttribute('aria-controls',menu.id);
      trigger.setAttribute('aria-expanded',String(menu.matches(':popover-open')));
    } else {
      if (menu.matches(':popover-open')) menu.hidePopover();
      for (const attr of ['aria-haspopup','aria-controls','aria-expanded']) trigger.removeAttribute(attr);
    }
  }
  function placeWidget() {
    const mobile = getComputedStyle(dock).position === 'fixed';
    const parent = mobile ? dock : sidebar || document.body;
    if (widget.parentElement !== parent) parent.append(widget);
  }
  function placeMenu() {
    const rect = trigger.getBoundingClientRect();
    menu.style.left = Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+'px';
    menu.style.bottom = Math.max(8,innerHeight-rect.top+6)+'px';
    menu.style.maxHeight = Math.max(96,rect.top-14)+'px';
  }
  function close() { menu.hidePopover(); trigger.focus({preventScroll:true}); }
  function toggle() {
    refresh();
    if (!identity) {
      if (sidebar) document.getElementById('mine-nav-link').click();
      else location.href = mine;
      if (location.hash === '#mine') document.getElementById('sms-phone')?.focus({preventScroll:true});
      return;
    }
    if (menu.matches(':popover-open')) return close();
    resetConfirmation();
    greet();
    menu.showPopover({source:trigger});
    placeMenu();
    personal.focus();
  }
  trigger.onclick = toggle;
  trigger.onkeydown = event => {
    if (event.key === 'ArrowDown' && identity) { event.preventDefault(); toggle(); }
  };
  menu.addEventListener('toggle',() => {
    const open = menu.matches(':popover-open');
    trigger.setAttribute('aria-expanded',String(open));
    if (!open) resetConfirmation();
  });
  menu.onkeydown = event => {
    const items = [personal, messages, settings, question.hidden ? logout : confirm];
    const index = items.indexOf(document.activeElement);
    const next = {ArrowDown:(index+1)%4,ArrowUp:(index+3)%4,Home:0,End:3}[event.key];
    if (next !== undefined) { event.preventDefault(); items[next].focus(); }
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key === 'Tab') close();
  };
  personal.onclick = () => { menu.hidePopover(); };
  messages.onclick = () => {
    close();
    inbox.querySelector('p').textContent = identity?.loginAt
      ? '本次短信登录成功 · '+new Date(identity.loginAt).toLocaleString('zh-CN',{hour12:false}) : '暂无消息';
    inbox.showModal();
  };
  inbox.onclose = () => trigger.focus();
  settings.onclick = () => {
    close();
    if (typeof caseSocial !== 'undefined') caseSocial.settings();
    else location.href = 'index.html?account=settings#mine';
  };
  if (typeof caseSocial !== 'undefined' && new URL(location.href).searchParams.get('account') === 'settings') {
    const url = new URL(location.href);
    url.searchParams.delete('account');
    history.replaceState(history.state,'',url);
    atlasSession.restore().then(()=>{ if (atlasSession.identity) caseSocial.settings(); });
  }
  logout.onclick = () => {
    logout.hidden = true;
    question.hidden = false;
    confirm.focus({preventScroll:true});
  };
  confirm.onclick = () => {
    if (question.hidden) return;
    sessionStorage.removeItem('atlas.account.session');
    sessionStorage.removeItem('atlas.sms.session.v1');
    location.reload();
  };
  placeWidget();
  refresh();
  window.addEventListener('pageshow',refresh);
  window.addEventListener('atlas-session-change',refresh);
  window.addEventListener('atlas-account-change',refresh);
  window.addEventListener('atlas-profile-change',refresh);
  window.addEventListener('resize',() => { placeWidget(); if (menu.matches(':popover-open')) placeMenu(); });
  window.addEventListener('hashchange',() => { if (menu.matches(':popover-open')) menu.hidePopover(); });
})();
