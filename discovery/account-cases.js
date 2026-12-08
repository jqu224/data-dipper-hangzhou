'use strict';

const accountCases = (() => {
  const endpoint = 'https://zion-app.functorz.com/zero/RZJyj4e9Vdl/api/graphql-v2';
  const functionQuery = 'mutation MyCases($request:String!){result:fz_af_35c26b8f_29f9_43d6_ab0e_f85e08ff7795(request:$request)}';
  const section = document.getElementById('mine');
  const form = document.getElementById('mine-auth');
  const list = document.getElementById('mine-records');
  const status = document.getElementById('mine-status');
  const more = document.getElementById('mine-more');
  const detail = document.getElementById('mine-detail');
  const content = document.getElementById('mine-detail-content');
  const library = document.getElementById('mine-library');
  const visibleRows = new Map();
  let selectedKey = null;
  let session = null;
  window.addEventListener('atlas-session-change', () => {
    const next = atlasSession.identity;
    if (!session && !next) return;
    if (session?.id === next?.id) { session = next; return; }
    session = next;
    pageVersion++;
    records.clear(); unconfirmed.clear(); archivedKeys.clear();
    list.replaceChildren();
    document.getElementById('mine-favorites').replaceChildren();
    status.textContent = '';
    more.hidden = true;
    selectedKey = null; visibleRows.clear(); content.replaceChildren();
    if (!section.hidden) show(true,true);
    window.dispatchEvent(new Event('atlas-account-change'));
  });
  let pageVersion = 0;
  let offset = 0;
  let returnToEditor = false;
  let editorState = null;
  let openKey = null;
  const records = new Map();
  const unconfirmed = new Map();
  const archivedKeys = new Set();

  async function graphql(query, variables, token) {
    const headers = {'Content-Type':'application/json'};
    if (token) headers.Authorization = 'Bearer ' + token;
    const options = {method:'POST', headers, cache:'no-store',
      signal:AbortSignal.timeout(45000), body:JSON.stringify({query, variables})};
    let response = await fetch(endpoint, options);
    for (const delay of [2000, 4000, 8000]) {
      if (response.status !== 429) break;
      await new Promise(resolve => setTimeout(resolve, delay));
      response = await fetch(endpoint, options);
    }
    const body = await response.json();
    if (!response.ok || body.errors?.length) {
      const error = new Error(body.errors?.[0]?.message || '请求失败（HTTP ' + response.status + '）');
      if (token && (response.status === 401 || body.errors?.some(item => item.errorCode === 401))) {
        error.message = '登录已过期，请退出后重新登录';
      }
      throw error;
    }
    return body.data;
  }

  async function request(input) {
    const identity = session;
    if (!identity) throw new Error('请先登录');
    const data = await graphql(functionQuery, {request:JSON.stringify(input)}, identity.token);
    if (session?.token !== identity.token) throw new Error('账户已切换');
    return JSON.parse(data.result);
  }

  const calendarDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'
  });

  function caseDate(label, value) {
    const date = value == null ? null : new Date(value);
    const valid = date && Number.isFinite(date.getTime());
    const field = document.createElement(valid ? 'time' : 'span');
    const day = valid ? calendarDate.format(date) : '日期未知';
    if (valid) field.dateTime = day;
    field.className = 'case-date';
    field.textContent = label + ' ' + day;
    return field;
  }

  function append(row) {
    const link = document.createElement('a');
    link.href = '#mine/' + encodeURIComponent(row.client_key);
    link.className = 'case-entry';
    const title = document.createElement('span');
    title.textContent = row.payload.proposal.app?.name || row.payload.proposal.topic || '保存的案例';
    link.append(title, caseDate('保存于',row.created_at));
    list.append(link);
    visibleRows.set(row.client_key,row);
    remember(row);
  }

  function renderDetail(row) {
    const record = row.payload;
    const heading = document.createElement('h1');
    heading.tabIndex = -1;
    heading.textContent = record.proposal.app?.name || record.proposal.topic || '保存的案例';
    const description = document.createElement('p');
    description.textContent = record.proposal.app?.description || record.proposal.prompt;
    const body = document.createElement('div');
    body.className = 'case-body';
    const dates = document.createElement('div');
    dates.className = 'case-dates';
    dates.append(caseDate('保存于',row.created_at), caseDate('更新于',row.updated_at));
    body.append(dates, description);
    const graph = document.createElement('div');
    graph.className = 'saved-case-graph';
    body.append(graph);
    content.replaceChildren(heading,body);
    const edit = document.createElement('a');
    edit.href = '#idea';
    edit.textContent = '打开方案';
    edit.addEventListener('click', () => { openKey = row.client_key; });
    const actions = document.createElement('div');
    actions.className = 'case-actions';
    const remix = document.createElement('button');
    remix.type = 'button';
    remix.textContent = '基于此方案魔改';
    remix.onclick = () => { openKey = {copy:row.client_key}; location.hash = 'idea'; };
    const archive = document.createElement('button');
    archive.type = 'button';
    archive.textContent = '删除';
    const feedback = document.createElement('p');
    feedback.setAttribute('role','status');
    archive.onclick = async () => {
      if (!window.confirm('从我的案例中删除此方案？')) return;
      archive.disabled = true;
      try {
        const result = await request({op:'archive',key:row.client_key,revision:Number(row.revision)});
        if (!result.archived) throw new Error('方案已变更，请刷新后重试');
        archivedKeys.add(row.client_key);
        records.delete(row.client_key);
        unconfirmed.delete(row.client_key);
        window.dispatchEvent(new Event('atlas-history-change'));
        visibleRows.delete(row.client_key);
        list.replaceChildren();
        location.hash = 'mine';
      } catch (error) {
        feedback.textContent = '删除失败。' + error.message;
        archive.disabled = false;
      }
    };
    actions.append(edit, remix, atlasCommunity.publisher(row), archive);
    graph.before(actions, feedback);
    showPersonalGraph(graph,record.proposal);
    heading.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }

  function remember(row) {
    if (archivedKeys.has(row.client_key)) return;
    if ((records.get(row.client_key)?.revision || 0) <= Number(row.revision))
      records.set(row.client_key, {record:row.payload, revision:Number(row.revision)});
  }

  async function loadHistory() {
    let start = 0;
    for (;;) {
      const rows = await request({op:'list',offset:start});
      rows.forEach(remember);
      if (rows.length < 20) return;
      start += rows.length;
    }
  }

  async function loadPage(reset) {
    const version = ++pageVersion;
    if (reset) {
      visibleRows.clear();
      offset = 0;
      list.replaceChildren();
    }
    more.hidden = true;
    status.textContent = '正在读取我的案例…';
    try {
      const rows = await request({op:'list',offset});
      if (version !== pageVersion) return;
      rows.forEach(append);
      window.dispatchEvent(new Event('atlas-history-change'));
      offset += rows.length;
      more.textContent = '加载更多';
      more.hidden = rows.length < 20;
      status.textContent = offset ? '' : '还没有保存的案例。可在「问 AI」中保存方案。';
    } catch (error) {
      if (version !== pageVersion) return;
      status.textContent = '读取失败。' + error.message;
      more.textContent = '重试';
      more.hidden = false;
    }
  }

  async function openDetail(key,version) {
    try {
      let row = visibleRows.get(key);
      for (let skip = 0; !row; skip += 20) {
        const rows = await request({op:'list',offset:skip});
        if (version !== pageVersion) return;
        row = rows.find(item => item.client_key === key);
        if (rows.length < 20) break;
      }
      if (row) renderDetail(row);
      else content.textContent = '这个案例已删除或当前账户无权查看。';
    } catch {
      if (version !== pageVersion) return;
      content.textContent = '案例读取失败。';
      const retry = document.createElement('button');
      retry.textContent = '重试';
      retry.onclick = () => show(true,true);
      content.append(retry);
    }
  }

  function show(active,force = false) {
    const wasHidden = section.hidden;
    section.hidden = !active;
    if (!active) { ++pageVersion; selectedKey = null; returnToEditor = false; return; }
    const key = session && location.hash.slice(6) || null;
    library.hidden = Boolean(key);
    detail.hidden = !key;
    section.setAttribute('aria-label',key ? '案例详情' : '我的案例');
    document.getElementById('mine-collections').hidden = !session;
    form.hidden = Boolean(session);
    if (!wasHidden && !force && selectedKey === key) return;
    const previous = selectedKey;
    selectedKey = key;
    const version = ++pageVersion;
    content.replaceChildren();
    if (key) {
      content.textContent = '正在读取案例…';
      openDetail(key,version);
    } else if (session) {
      if (!previous || !list.childElementCount) loadPage(true);
      else list.querySelector('a[href="#mine/'+CSS.escape(previous)+'"]')?.focus();
      caseSocial.favorites();
    }
  }

  list.addEventListener('click', event => {
    const link = event.target.closest('a.case-entry');
    if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const oldURL = location.href;
    history.pushState({fromMyCases:true},'',link.hash);
    window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:location.href}));
  });
  detail.querySelector('.case-back').onclick = event => {
    if (history.state?.fromMyCases && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      history.back();
    }
  };
  more.onclick = () => loadPage(false);
  window.addEventListener('pageshow', event => {
    if (event.persisted && JSON.stringify(session) !== (sessionStorage.getItem('atlas.account.session') || 'null')) location.reload();
  });

  async function save(record, revision) {
    const earlier = unconfirmed.get(record.id);
    const fingerprint = JSON.stringify({...record, updatedAt:null});
    async function submit(operation) {
      const result = await request({op:'save',record:operation.record,revision:operation.revision});
      if (result.conflict) {
        unconfirmed.delete(record.id);
        throw new Error('此案例已有更新，请打开已存方案查看最新版本');
      }
      if (!Number.isSafeInteger(result.revision)) throw new Error('未收到保存确认');
      unconfirmed.delete(record.id);
      records.set(record.id,{record:operation.record,revision:result.revision});
      return result.revision;
    }
    if (earlier) {
      revision = await submit(earlier);
      if (earlier.fingerprint === fingerprint) return earlier.record.updatedAt;
    }
    const operation = {fingerprint,record,revision};
    unconfirmed.set(record.id, operation);
    await submit(operation);
    return record.updatedAt;
  }
  return {show, save, records, loadHistory, publicQuery:graphql, communityRequest:request,
    openCommunityCopy(id) { openKey = id; location.hash = 'idea'; },
    hasUnconfirmed(id) { return unconfirmed.has(id); },
    takeOpenKey() {
      const id = openKey;
      openKey = null;
      return id;
    },
    get accessToken() { return session?.token; },
    acceptSms(id,token,nickname) {
      const next = {id:String(id),token,method:'sms',username:nickname,nickname,loginAt:Date.now()};
      if (session?.id !== next.id) {
        archivedKeys.clear();
        records.clear();
        unconfirmed.clear();
        list.replaceChildren();
        pageVersion++;
      }
      session = next;
      atlasSession.accept(next);
      if (location.hash.split('/')[0] === '#mine') {
        show(true,true);
        if (returnToEditor) {
          returnToEditor = false;
          const oldURL = location.href;
          history.pushState(editorState, '', '#idea');
          window.dispatchEvent(new HashChangeEvent('hashchange', {oldURL,newURL:location.href}));
        }
      }
      window.dispatchEvent(new Event('atlas-account-change'));
    },
    get accountId() { return session?.id; },
    get signedIn() { return Boolean(session); },
    signInToSave(){editorState = history.state; returnToEditor = true; location.hash = 'mine';}};
})();
