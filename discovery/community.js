'use strict';

const atlasCommunity = (() => {
  const linkNames = {platform:'本平台', wechat:'微信', red:'小红书', github:'GitHub'};
  let pages = new Map();

  function readPage(cursor) {
    if (!pages.has(cursor)) {
      const where = cursor ? {_lt:{bigint_operand:{left_operand:{column:'id'},right_operand:{literal:cursor}}}} : {};
      const cache = pages;
      const promise = accountCases.publicQuery('query SharedIdeas($where:atlas_public_idea_bool_exp!){rows:atlas_public_idea(where:$where,order_by:[{id:desc}],limit:21){id profile proposal}}',{where})
        .then(({rows}) => ({rows:rows.slice(0,20),next:rows.length > 20 ? rows[19].id : null}))
        .catch(error => { cache.delete(cursor); throw error; });
      cache.set(cursor,promise);
    }
    return pages.get(cursor);
  }

  async function catalog() {
    const items = [];
    let cursor = null;
    do {
      const page = await readPage(cursor);
      for (const {id,proposal} of page.rows) {
        items.push({id:'shared-'+id, publicId:id, name:proposal.app.name,
          tags:['用户案例'],topic:'未分类'});
      }
      cursor = page.next;
    } while (cursor);
    return items;
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function button(text, callback) {
    const node = element('button', text);
    node.type = 'button';
    node.onclick = async () => {
      node.disabled = true;
      try { await callback(); }
      catch (error) { node.parentElement.querySelector('[role=status]').textContent = error.message; }
      finally { node.disabled = false; }
    };
    return node;
  }

  function project(host,row) {
    const {proposal,profile} = row;
    const app = {name:proposal.app.name,id:'shared-'+row.id,publicId:row.id,tags:['用户案例'],topic:'未分类'};
    const heading = productBrowser.caseHeading(app,proposal.app.description);
    const badge = element('button','用户上传');
    badge.type = 'button';
    badge.className = 'shared-source';
    const attribution = element('div');
    attribution.id = 'uploader-'+row.id;
    attribution.className = 'upload-attribution';
    attribution.setAttribute('popover','auto');
    attribution.append(element('small','上传者'),element('strong',profile?.name?.trim() || '未提供公开署名'));
    badge.setAttribute('popovertarget',attribution.id);
    heading.querySelector('.case-social-actions').prepend(badge,attribution);
    const graph = element('div');
    const tools = element('div');
    const item = element('section');
    item.setAttribute('aria-label','上传者与协作');
    item.className = 'shared-author';
    mapTools.append(browseBar);
    host.replaceChildren(heading,tools,mapTools,graph,item);
    document.title = app.name+' · 数据星图';
    const nav = showPersonalGraph(graph,proposal,tools);
    const byline = element('div');
    byline.className = 'shared-byline';
    byline.append(element('span','上传者'),element('strong',profile.name));
    item.append(byline);
    if (profile.bio) attribution.append(element('p',profile.bio));
    const contacts = element('nav');
    contacts.setAttribute('aria-label','作者资料');
    for (const [key,label] of Object.entries(linkNames)) {
      const href = profile.links?.[key];
      if (!href || !href.startsWith('https://')) continue;
      const link = element('a',label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      contacts.append(link,document.createTextNode('　'));
    }
    if (contacts.childElementCount) attribution.append(contacts);
    const count = element('p');
    count.setAttribute('role','status');
    let active = false;
    const toggle = button('我在找队友', async () => {
      const state = await accountCases.communityRequest({op:'team',projectId:row.id,active:!active});
      update(state);
    });
    function update(state) {
      active = state.active;
      count.textContent = '正在找队友 · '+state.count+' 人';
      toggle.textContent = active ? '取消找队友标记' : '我在找队友';
      toggle.setAttribute('aria-pressed',String(active));
    }
    let copy = null;
    const reuse = button('基于此方案魔改', async () => {
      if (!accountCases.signedIn) return atlasSms.open();
      copy ??= {id:crypto.randomUUID(),updatedAt:new Date().toISOString(),status:'draft',proposal:structuredClone(proposal)};
      await accountCases.save(copy,0);
      const id = copy.id;
      copy = null;
      accountCases.openCommunityCopy(id);
    });
    reuse.className = 'atlas-remix-button';
    const feedback = element('span');
    feedback.setAttribute('role','status');
    nav.append(feedback,reuse);
    item.append(count,toggle);
    async function loadTeam() {
      toggle.disabled = true;
      try {
        if (accountCases.signedIn) update(await accountCases.communityRequest({op:'team-status',projectId:row.id}));
        else {
          const data = await accountCases.publicQuery('query TeamCount($where:atlas_team_interest_bool_exp!){total:atlas_team_interest_aggregate(where:$where){aggregate{count}}}',{where:{_eq:{bigint_operand:{left_operand:{column:'project_id'},right_operand:{literal:row.id}}}}});
          count.textContent = '正在找队友 · '+data.total.aggregate.count+' 人';
        }
        toggle.disabled = !accountCases.signedIn;
      } catch { count.textContent = '人数读取失败。'; }
    }
    loadTeam();
  }

  async function showProject(host,id) {
    const status = element('p','正在读取公开方案…');
    status.setAttribute('role','status');
    host.append(status);
    try {
      if (!/^[1-9]\d*$/u.test(id)) throw new Error();
      const where = {_eq:{bigint_operand:{left_operand:{column:'id'},right_operand:{literal:id}}}};
      const data = await accountCases.publicQuery('query SharedProject($where:atlas_public_idea_bool_exp!){rows:atlas_public_idea(where:$where,limit:1){id profile proposal}}',{where});
      if (!host.isConnected) return;
      if (!data.rows.length) { status.textContent = '此公开方案已不可用。'; return; }
      project(host,data.rows[0]);
    } catch { status.textContent = '公开方案读取失败。'; host.append(button('重试',()=>{host.replaceChildren();return showProject(host,id);})); }
  }

  function publisher(row) {
    const details = element('div');
    const form = element('form');
    form.hidden = true;
    const expand = button('公开分享这个方案', () => {
      form.hidden = !form.hidden;
      expand.setAttribute('aria-expanded',String(!form.hidden));
    });
    expand.setAttribute('aria-expanded','false');
    details.append(expand);
    form.setAttribute('aria-label','公开分享方案');
    form.append(element('p','公开应用构想、关联表和下列资料。访客可查看并复用，其他草稿和对话保留在你的账户。'));
    for (const [key,label] of Object.entries({name:'公开署名',bio:'个人介绍（选填）',...linkNames})) {
      const field = element('label',label);
      const input = element(key === 'bio' ? 'textarea' : 'input');
      input.name = key;
      if (Object.hasOwn(linkNames,key)) { input.type = 'url'; input.placeholder = 'https://'; }
      input.maxLength = key === 'name' ? 60 : key === 'bio' ? 300 : 2048;
      input.required = key === 'name';
      field.append(input);
      form.append(field);
    }
    const submit = element('button','确认公开分享');
    submit.type = 'submit';
    const feedback = element('p');
    feedback.setAttribute('role','status');
    form.append(submit,feedback);
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      const data = new FormData(form);
      const links = Object.fromEntries(Object.keys(linkNames).map(key=>[key,data.get(key).trim()]));
      try {
        await accountCases.communityRequest({op:'publish',key:row.client_key,revision:Number(row.revision),
          taxonomy:{scene:'用户案例',category:'未分类'},
          profile:{name:data.get('name'),bio:data.get('bio'),links}});
        feedback.textContent = '方案已公开，可在 APP 案例库中查看。';
        pages = new Map();
      } catch (error) { feedback.textContent = '分享失败，请核对链接与已保存的版本。'+error.message; }
      finally { submit.disabled = false; }
    };
    details.append(form);
    return details;
  }
  return {publisher,catalog,showProject};
})();
