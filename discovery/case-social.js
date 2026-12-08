'use strict';

const caseSocial = (() => {
  const platforms = {red:'小红书',linkedin:'LinkedIn',github:'GitHub'};
  const domains = {red:['xiaohongshu.com','xhslink.com'],linkedin:['linkedin.com'],github:['github.com']};
  const roles = ['前端','后端','算法','产品','运营','用户'];
  const marks = {like:'点赞',bookmark:'收藏',team:'找队友'};
  // Thumbs up, Bookmark and MessageCircle, ISC license.
  const icons = {
    like:'<path d="M7 10v11H3V10z M7 10l5-7c1-1 3 0 3 2l-1 5h5a2 2 0 0 1 2 2.5l-2 7A2 2 0 0 1 17 21H7"/>',
    bookmark:'<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    team:'<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.18 1.18l3.29-1.065a2 2 0 0 1 1.167.093 10 10 0 1 0-4.666-4.665"/>'
  };
  const rpc = input => atlasSms.authorized(input);
  const openPanels = new Set();
  function el(tag,text,cls) {
    const n=document.createElement(tag);
    if (text!=null) n.textContent=text;
    if (cls) n.className=cls;
    return n;
  }
  function button(text,click) {
    const node=el('button',text);
    node.type='button';
    node.onclick=click;
    return node;
  }
  function notify() { window.dispatchEvent(new Event('atlas-social-change')); }
  function panel(title,drawer=false) {
    const dialog=el('dialog',null,'social-panel'+(drawer?' social-drawer':''));
    dialog.setAttribute('aria-label',title);
    const bar=el('div',null,'social-panel-head');
    const close=button('关闭',()=>dialog.close());
    close.autofocus=true;
    bar.append(el('h2',title),close);
    const body=el('div',null,'social-body');
    const status=el('p','', 'social-status');
    status.setAttribute('role','status');
    dialog.append(bar,body,status);
    document.body.append(dialog);
    dialog.showModal();
    openPanels.add(dialog);
    dialog.onclose=()=>{openPanels.delete(dialog);dialog.remove();};
    return {dialog,body,status};
  }
  // Simple Icons 13.21, CC0.
  const brandPaths={
    "github": "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
    "red": "M22.405 9.879c.002.016.01.02.07.019h.725a.797.797 0 0 0 .78-.972.794.794 0 0 0-.884-.618.795.795 0 0 0-.692.794c0 .101-.002.666.001.777zm-11.509 4.808c-.203.001-1.353.004-1.685.003a2.528 2.528 0 0 1-.766-.126.025.025 0 0 0-.03.014L7.7 16.127a.025.025 0 0 0 .01.032c.111.06.336.124.495.124.66.01 1.32.002 1.981 0 .01 0 .02-.006.023-.015l.712-1.545a.025.025 0 0 0-.024-.036zM.477 9.91c-.071 0-.076.002-.076.01a.834.834 0 0 0-.01.08c-.027.397-.038.495-.234 3.06-.012.24-.034.389-.135.607-.026.057-.033.042.003.112.046.092.681 1.523.787 1.74.008.015.011.02.017.02.008 0 .033-.026.047-.044.147-.187.268-.391.371-.606.306-.635.44-1.325.486-1.706.014-.11.021-.22.03-.33l.204-2.616.022-.293c.003-.029 0-.033-.03-.034zm7.203 3.757a1.427 1.427 0 0 1-.135-.607c-.004-.084-.031-.39-.235-3.06a.443.443 0 0 0-.01-.082c-.004-.011-.052-.008-.076-.008h-1.48c-.03.001-.034.005-.03.034l.021.293c.076.982.153 1.964.233 2.946.05.4.186 1.085.487 1.706.103.215.223.419.37.606.015.018.037.051.048.049.02-.003.742-1.642.804-1.765.036-.07.03-.055.003-.112zm3.861-.913h-.872a.126.126 0 0 1-.116-.178l1.178-2.625a.025.025 0 0 0-.023-.035l-1.318-.003a.148.148 0 0 1-.135-.21l.876-1.954a.025.025 0 0 0-.023-.035h-1.56c-.01 0-.02.006-.024.015l-.926 2.068c-.085.169-.314.634-.399.938a.534.534 0 0 0-.02.191.46.46 0 0 0 .23.378.981.981 0 0 0 .46.119h.59c.041 0-.688 1.482-.834 1.972a.53.53 0 0 0-.023.172.465.465 0 0 0 .23.398c.15.092.342.12.475.12l1.66-.001c.01 0 .02-.006.023-.015l.575-1.28a.025.025 0 0 0-.024-.035zm-6.93-4.937H3.1a.032.032 0 0 0-.034.033c0 1.048-.01 2.795-.01 6.829 0 .288-.269.262-.28.262h-.74c-.04.001-.044.004-.04.047.001.037.465 1.064.555 1.263.01.02.03.033.051.033.157.003.767.009.938-.014.153-.02.3-.06.438-.132.3-.156.49-.419.595-.765.052-.172.075-.353.075-.533.002-2.33 0-4.66-.007-6.991a.032.032 0 0 0-.032-.032zm11.784 6.896c0-.014-.01-.021-.024-.022h-1.465c-.048-.001-.049-.002-.05-.049v-4.66c0-.072-.005-.07.07-.07h.863c.08 0 .075.004.075-.074V8.393c0-.082.006-.076-.08-.076h-3.5c-.064 0-.075-.006-.075.073v1.445c0 .083-.006.077.08.077h.854c.075 0 .07-.004.07.07v4.624c0 .095.008.084-.085.084-.37 0-1.11-.002-1.304 0-.048.001-.06.03-.06.03l-.697 1.519s-.014.025-.008.036c.006.01.013.008.058.008 1.748.003 3.495.002 5.243.002.03-.001.034-.006.035-.033v-1.539zm4.177-3.43c0 .013-.007.023-.02.024-.346.006-.692.004-1.037.004-.014-.002-.022-.01-.022-.024-.005-.434-.007-.869-.01-1.303 0-.072-.006-.071.07-.07l.733-.003c.041 0 .081.002.12.015.093.025.16.107.165.204.006.431.002 1.153.001 1.153zm2.67.244a1.953 1.953 0 0 0-.883-.222h-.18c-.04-.001-.04-.003-.042-.04V10.21c0-.132-.007-.263-.025-.394a1.823 1.823 0 0 0-.153-.53 1.533 1.533 0 0 0-.677-.71 2.167 2.167 0 0 0-1-.258c-.153-.003-.567 0-.72 0-.07 0-.068.004-.068-.065V7.76c0-.031-.01-.041-.046-.039H17.93s-.016 0-.023.007c-.006.006-.008.012-.008.023v.546c-.008.036-.057.015-.082.022h-.95c-.022.002-.028.008-.03.032v1.481c0 .09-.004.082.082.082h.913c.082 0 .072.128.072.128V11.19s.003.117-.06.117h-1.482c-.068 0-.06.082-.06.082v1.445s-.01.068.064.068h1.457c.082 0 .076-.006.076.079v3.225c0 .088-.007.081.082.081h1.43c.09 0 .082.007.082-.08v-3.27c0-.029.006-.035.033-.035l2.323-.003c.098 0 .191.02.28.061a.46.46 0 0 1 .274.407c.008.395.003.79.003 1.185 0 .259-.107.367-.33.367h-1.218c-.023.002-.029.008-.028.033.184.437.374.871.57 1.303a.045.045 0 0 0 .04.026c.17.005.34.002.51.003.15-.002.517.004.666-.01a2.03 2.03 0 0 0 .408-.075c.59-.18.975-.698.976-1.313v-1.981c0-.128-.01-.254-.034-.38 0 .078-.029-.641-.724-.998z",
    "linkedin": "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"
};
  function displayPlatform(key) {
    const label=el('span',null,'platform-label');
    const ns='http://www.w3.org/2000/svg';
    const icon=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
    icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
    icon.setAttribute('class','platform-icon '+key);
    path.setAttribute('d',brandPaths[key]);icon.append(path);
    label.append(icon,document.createTextNode(platforms[key]));
    return label;
  }
  function validUrl(key,value) {
    try {
      const u=new URL(value);
      return u.protocol==='https:' && !u.username && !u.password && !u.port && domains[key].some(d=>u.hostname===d || u.hostname.endsWith('.'+d));
    } catch { return false; }
  }
  function check(name,key,content,checked) {
    const node=el('input');
    node.type='checkbox';node.name=name;node.value=key;node.checked=checked;
    const label=el('label',null,'social-check');
    label.append(node,content);
    return label;
  }
  function handle(task,status) {
    return async event=>{
      event.preventDefault();
      const control=event.submitter || event.currentTarget;
      control.disabled=true;
      try { await task(); } catch(error) { status.textContent=error.message || '读取失败，请重试'; }
      finally { control.disabled=false; }
    };
  }
  async function settings(afterSave) {
    const {body,status,dialog}=panel('个人资料设置');
    async function load() {
      status.textContent='正在读取资料…';
      const profile=await rpc({op:'social-profile'});
      if (!dialog.open) return;
      const form=el('form');
      const fields=el('fieldset');
      fields.append(el('legend','个人标签'));
      const choices=el('div',null,'social-options');
      for (const role of roles) choices.append(check('tag',role,role,profile.tags.includes(role)));
      fields.append(choices);
      form.append(fields,el('h3','社交账号'));
      for (const [key,name] of Object.entries(platforms)) {
        const label=el('label',null,'social-link-field');
        const input=el('input');
        input.type='url';input.name=key;input.maxLength=2048;input.placeholder='https://…';input.value=profile.links[key] || '';
        input.oninput=()=>input.setCustomValidity('');
        label.append(displayPlatform(key),input);
        form.append(label);
      }
      const save=el('button','保存资料','social-primary');
      save.type='submit';form.append(save);
      form.onsubmit=handle(async()=>{
        const data=new FormData(form),links={};
        for (const key of Object.keys(platforms)) {
          const value=data.get(key).trim();
          if (value && !validUrl(key,value)) {
            const input=form.elements.namedItem(key);
            input.setCustomValidity('请输入该平台的 HTTPS 个人主页链接');input.reportValidity();return;
          }
          if (value) links[key]=value;
        }
        await rpc({op:'social-profile-save',tags:data.getAll('tag'),links});
        dialog.close();notify();
        if (afterSave) await afterSave();
      },status);
      body.replaceChildren(form);status.textContent='';
    }
    try {await load();} catch(error) {
      status.textContent=error.message;
      body.replaceChildren(error.name==='LoginRequired' ? button('重新登录',()=>{dialog.close();atlasSms.open();}) : button('重试',handle(load,status)));
    }
  }
  function card(person) {
    const {body}=panel(person.name);
    const time=person.registeredAt ? new Date(person.registeredAt) : null;
    body.append(el('p','注册时间　'+(time && !isNaN(time)?time.toLocaleDateString('zh-CN'):'暂无记录')));
    for (const [key,href] of Object.entries(person.links)) {
      if (!platforms[key] || !validUrl(key,href)) continue;
      const a=el('a',null,'social-contact');
      a.href=href;a.target='_blank';a.rel='noopener noreferrer';
      a.append(displayPlatform(key),el('span','↗'));body.append(a);
    }
  }
  function roster(key,initial) {
    const {body,status,dialog}=panel('正在找队友',true);
    function render(state) {
      if (!dialog.open) return;
      status.textContent='';
      body.replaceChildren(el('h3','当前案例 · '+state.counts.team+' 人'));
      if (!state.people.length) body.append(el('p','还没有人在这个案例找队友。'));
      for (const person of state.people) {
        const row=button('',()=>card(person));row.className='social-person';
        row.append(el('strong',person.name),el('span',person.tags.join(' · ')));
        body.append(row);
      }
      const form=el('form'), group=el('fieldset');
      group.append(el('legend','我在这里展示的联系方式'));
      for (const platform of Object.keys(platforms)) {
        if (state.profile.links[platform]) group.append(check('platform',platform,displayPlatform(platform),state.mine.platforms?.includes(platform)));
      }
      const edit=button('编辑个人资料',()=>settings(load));
      if (!Object.keys(state.profile.links).length) group.append(el('p','先填写社交账号，即可加入这个案例。'));
      form.append(group,edit);
      const selected=()=>new FormData(form).getAll('platform');
      const save=el('button','','social-primary');save.type='submit';form.append(save);
      function update() {
        const keys=selected();
        save.textContent=keys.length?(state.mine.platforms?.length?'保存展示设置':'加入找队友'):'退出本案例找队友';
        save.hidden=!keys.length && !state.mine.platforms?.length;
      }
      form.onchange=update;
      form.onsubmit=handle(async()=>{
        const next=await rpc({op:'social-team',caseKey:key,platforms:selected()});
        render(next);notify();
      },status);
      body.append(form);update();
    }
    async function load() { render(await rpc({op:'social-list',caseKey:key})); }
    if (!accountCases.signedIn || !atlasSms.active()) {
      body.append(el('p','登录后查看找队友的人和联系方式。'),button('登录',()=>{dialog.close();atlasSms.open();}));
      if (initial!=null) body.prepend(el('h3','当前案例 · '+initial+' 人'));
    } else {
      status.textContent='正在读取名单…';
      load().catch(e=>{status.textContent=e.message;body.append(button('重试',handle(load,status)));});
    }
  }
  function actions(key) {
    const labels = key.startsWith('shared-') ? {...marks,team:'对话'} : marks;
    const group=el('div',null,'case-social-actions');
    group.dataset.caseKey=key;
    const status=el('span','','social-action-status');status.setAttribute('role','status');
    let current=null,version=0;
    function draw(state) {
      current=state;
      for (const [kind,name] of Object.entries(labels)) {
        const node=group.querySelector('[data-kind="'+kind+'"]');
        node.lastElementChild.textContent=state.counts[kind];
        node.setAttribute('aria-label',name+'，'+state.counts[kind]);
        if (kind!=='team') node.setAttribute('aria-pressed',String(Boolean(state.mine?.[kind])));
      }
    }
    async function refresh() {
      const seq=++version;
      try {
        const state=accountCases.signedIn && atlasSms.active() ? await rpc({op:'social-state',caseKey:key}) : await atlasSms.counts(key);
        if (seq===version) {draw(state);status.textContent='';}
      } catch { if(seq===version) status.textContent='人数暂不可用'; }
    }
    for (const [kind,name] of Object.entries(labels)) {
      const node=button('',handle(async()=>{
        if(kind==='team') return roster(key,current?.counts.team);
        if(!accountCases.signedIn || !atlasSms.active()) return atlasSms.open();
        if(!current?.mine) await refresh();
        if(!current?.mine) throw new Error('读取失败，请重试');
        await rpc({op:'social-mark',caseKey:key,kind,active:!current.mine[kind]});
        await refresh();
      },status));
      node.dataset.kind=kind;node.title=name;node.setAttribute('aria-label',name);
      node.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+icons[kind]+'</svg><span>…</span>';
      group.append(node);
    }
    group.append(status);group.refresh=refresh;refresh();
    return group;
  }
  let favoritesVersion=0;
  async function favorites() {
    const area=document.querySelector('#mine-favorites');
    if(!area) return;
    const seq=++favoritesVersion;
    area.replaceChildren();
    if (!accountCases.signedIn) return;
    try {
      const list=await rpc({op:'social-favorites'});
      if(seq!==favoritesVersion) return;
      for (const item of list) {
        const link=el('a',item.title,'social-favorite');
        link.href=item.case_key.startsWith('shared-') ? '#shared/'+item.case_key.slice(7) : '#app/'+encodeURIComponent(item.case_key)+'/0';area.append(link);
      }
      if (!list.length) area.append(el('p','还没有收藏的案例'));
    } catch(e) {if(seq===favoritesVersion) area.replaceChildren(e.name==='LoginRequired' ? button('登录后查看收藏',()=>atlasSms.open()) : button('重新读取收藏',favorites));}
  }
  function refreshVisible() {
    document.querySelectorAll('.case-social-actions').forEach(g=>g.refresh());
    if(location.hash.startsWith('#mine')) favorites();
  }
  window.addEventListener('atlas-social-change',refreshVisible);
  window.addEventListener('atlas-account-change',()=>{for(const p of openPanels)p.close();refreshVisible();});
  window.addEventListener('hashchange',()=>{for(const p of openPanels)p.close();});
  return {actions,settings,favorites};
})();
