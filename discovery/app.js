'use strict';
const byId = id => document.getElementById(id);
const mapTools = byId('map-tools');
const browseBar = document.querySelector('.browse-bar');
const plot = byId('plot');
const svg = byId('edges');
const panel = byId('inspector');
const layerButtons = document.querySelectorAll('.columns [data-layer]');
let modelsVisible = true;
const toggleAll = byId('reset');
const reduceMotion = matchMedia('(prefers-reduced-motion:reduce)');
const memory = new Map();
let activeExample;
let activeGraph;
const graphTable = key => (activeGraph?.tables || datasets)[key];
let entries = [];
let opened = new Set();
let current = 'root';
let inspectedEntry;
let navigationVersion=0;

function element(tag,text,className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(text,href,className) {
  const node = element('a',text,className);
  node.href = href;
  return node;
}
for (const {name,route} of Object.values(atlasCaseStore.legacy)) {
  byId('examples').append(link(name,route));
}
function mark(node,active) {
  if (active) node.setAttribute('aria-current','true');
  else node.removeAttribute('aria-current');
}

const inspectSelection = element('button',undefined,'graph-evidence-link');
inspectSelection.type = 'button';
inspectSelection.setAttribute('aria-controls',panel.id);
inspectSelection.onclick = () => {
  const heading=panel.querySelector('.sample-evidence h2');
  heading.tabIndex=-1;
  heading.focus({preventScroll:true});
  heading.scrollIntoView({block:'start',behavior:'instant'});
};

function addNode(key,parent,kind,label,branch,route,fieldIndex) {
  const depth = {root:0,model:1,source:2,field:3}[kind];
  const row = element('div',undefined,'graph-node');
  row.id = 'entry-'+key;
  row.style.gridColumn = depth+1;
  row.style.setProperty('--depth',depth);
  const button = element('button',undefined,'node '+kind+' branch-'+branch);
  const slot=branch%6;
  button.style.setProperty('--pin-fill','var(--node-fill-'+slot+')');
  button.style.setProperty('--pin-edge','var(--node-edge-'+slot+')');
  button.type = 'button';
  button.id = 'node-'+key;
  button.dataset.key = key;
  button.append(element('i',undefined,'pin'),element('strong',label));
  row.append(button);
  if(kind==='field') button.setAttribute('aria-label',label+'，数据集：'+parent.label);
  if(kind==='source' && (graphTable(key).pending || graphTable(key).matchStatus === 'catalog')){
    const text=button.querySelector('strong');
    text.append(element('small',graphTable(key).pending ? '待匹配' : '字段待核对','match-status'));
  }
  let toggle;
  if (kind === 'model' || kind === 'source') {
    toggle = element('button',undefined,'toggle');
    toggle.type = 'button';
    row.append(toggle);
  }
  let wire;
  if (parent) {
    wire = document.createElementNS('http://www.w3.org/2000/svg','path');
    wire.setAttribute('class','wire branch-'+branch);
    wire.style.setProperty('--branch','var(--node-edge-'+slot+')');
    svg.append(wire);
  }
  const entry = {key,parent,kind,label,row,button,toggle,wire,route,fieldIndex,slot};
  button.onclick = () => {
    commit(entry.key);
    if (entry.kind!=='root') revealGraphRow(entry);
  };
  if (toggle) toggle.onclick = () => toggleBranch(entry);
  entries.push(entry);
  plot.append(row);
  return entry;
}

function build(id,example=examples[id]) {
  activeExample = id;
  activeGraph=example;
  for (const entry of entries) entry.row.remove();
  entries = [];
  svg.replaceChildren();
  // Let wrapped node labels grow their own tracks. Parent nodes span their branch.
  const root = addNode('root',null,'root',example.name,0,id+'/root');
  root.row.style.gridRow = '1 / -1';
  let track = 1;
  let sourceIndex=0;
  example.groups.forEach((group,index) => {
    const route = id+'/'+index;
    const groupStart = track;
    const model = addNode('g'+index,root,'model',group.name,index,route);
    model.row.style.setProperty('--collapsed-track',index+1);
    for (const [key,name] of group.sources) {
      const sourceStart = track;
      const source = addNode(key,model,'source',name,sourceIndex++,route+'/'+encodeURIComponent(key));
      source.button.dataset.source=graphTable(key).id;
      source.button.dataset.pending=String(Boolean(graphTable(key).pending));
      graphTable(key).previewColumns.forEach((field,i) => {
        const entry = addNode(key+'-'+i,source,'field',field,source.slot,source.route+'/'+i,i);
        if (graphTable(key).pending) entry.button.dataset.pending = 'true';
        entry.row.style.gridRow = track++;
      });
      track = Math.max(track,sourceStart+1);
      source.row.style.gridRow = sourceStart+' / '+track;
    }
    track = Math.max(track,groupStart+1);
    model.row.style.setProperty('--full-track',groupStart+' / '+track);
  });
  plot.style.setProperty('--full-rows',Math.max(1,track-1));
  plot.style.setProperty('--collapsed-rows',Math.max(1,example.groups.length));
  for (const entry of entries) {
    if (!entry.toggle) continue;
    const children = entries.filter(item=>item.parent===entry);
    entry.toggle.setAttribute('aria-controls',children.map(child=>child.row.id).join(' '));
  }
}

function state() {
  return {example:activeExample,opened:[...opened],modelsVisible,current};
}
function save() {
  const snapshot = state();
  memory.set(activeExample,snapshot);
  return snapshot;
}
function commit(key,animate=true) {
  current = key;
  const route = entries.find(entry=>entry.key===key).route;
  if (!activeGraph.personal) history.pushState({...history.state,atlas:save()},'','#'+route);
  draw(animate);
}
function toggleBranch(entry) {
  if (opened.has(entry.key)) {
    opened.delete(entry.key);
    // Keep descendant expansion state and move a hidden selection to its visible ancestor.
    const selected = entries.find(item => item.key === current);
    commit(selected.route.startsWith(entry.route+'/') ? entry.key : current);
  } else {
    opened.add(entry.key);
    commit(current);
  }
}

function connections(added) {
  if (!plot.getClientRects().length) return;
  const compact = getComputedStyle(plot).display === 'flex';
  const positions = new Map();
  for (const entry of entries) {
    const {row,button,toggle} = entry;
    if (row.hidden) continue;
    const pin = button.firstElementChild;
    const end = toggle ?? button;
    // Layout coordinates exclude an in-flight entry animation.
    positions.set(entry, {x:row.offsetLeft+button.offsetLeft+pin.offsetLeft+pin.offsetWidth/2,
      right:row.offsetLeft+end.offsetLeft+end.offsetWidth,y:row.offsetTop+button.offsetTop+button.offsetHeight/2});
  }
  for (const entry of entries) {
    if (!entry.parent || entry.row.hidden) continue;
    const from = positions.get(entry.parent), to = positions.get(entry);
    const startX = compact ? from.x : from.right;
    const path = compact
      ? 'M '+from.x+' '+from.y+' V '+(to.y-10)+' Q '+from.x+' '+to.y+' '+(from.x+10)+' '+to.y+' H '+to.x
      : 'M '+startX+' '+from.y+' C '+(startX+(to.x-startX)*.53)+' '+from.y+' '+(startX+(to.x-startX)*.46)+' '+to.y+' '+to.x+' '+to.y;
    entry.wire.setAttribute('d',path);
    if (added?.has(entry) && !reduceMotion.matches) {
      const dx = from.x-to.x, dy = from.y-to.y;
      const duration = 360;
      entry.row.animate([{translate:dx+'px '+dy+'px',opacity:0,scale:'.76'},{translate:'0 0',opacity:1,scale:'1'}],{duration,delay:(entry.fieldIndex??0)*35,easing:'cubic-bezier(.16,.85,.24,1)',fill:'backwards'});
      const length = entry.wire.getTotalLength();
      entry.wire.animate([{strokeDasharray:String(length),strokeDashoffset:length},{strokeDasharray:String(length),strokeDashoffset:0}],{duration});
    }
  }
}

function showDataset(key,usage,field,group,example=activeGraph) {
  const data = graphTable(key);
  if(data.pending){
    const section=element('section',undefined,'sample-evidence');
    section.append(element('h2',field===undefined?data.title:data.previewColumns[field]),element('p',usage),
      element('h3','逻辑所需数据'),element('p',data.gap),
      element('h3','匹配状态'),element('p',data.provider),
      element('p','尚未匹配可核查的数据表，字段为需求描述，取得数据后再验证样本与关联条件。'));
    panel.append(section);
    return;
  }
  const title = element('section',undefined,'sample-evidence');
  const body = element('div');
  title.append(element('h2',field===undefined?data.title:data.previewColumns[field]),element('p',field===undefined?usage:data.title));
  const url = data.sourceUrl || 'https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id='+encodeURIComponent(data.id);
  const source = link(data.sourceUrl?'查看公开来源 ↗':'查看原始目录 ↗',url,'source-link');
  source.target = '_blank'; source.rel='noopener noreferrer';
  const notes = element('section',undefined,'reading-notes');
  notes.append(element('h2','关联条件'),element('p',example.relation));
  if(group.unit!==example.relation) notes.append(element('h3','记录含义'),element('p',group.unit));
  notes.append(element('h3','数据来源'));
  notes.append(element('div',[data.region,data.provider].join(' · '),'meta'),
    element('div',[data.access,data.format && '来源格式：'+data.format].filter(Boolean).join(' · '),'meta'),source,element('div',data.code,'meta'));
  body.append(element('h3','真实样本 · '+data.rows.length+' 行'));
  const wrap = element('div',undefined,'table-wrap');
  wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','真实预览样本');
  const table=element('table'), head=table.createTHead().insertRow(), tbody=table.createTBody();
  data.previewColumns.forEach((name,index) => {
    const th = element('th',name);
    th.scope = 'col';
    if (index === field) {
      th.classList.add('selected-column');
      th.setAttribute('aria-current','true');
    }
    head.append(th);
  });
  for (const values of data.rows) {
    const row=tbody.insertRow();
    data.previewColumns.forEach((_,index) => {
      const cell = row.insertCell();
      cell.textContent = values[index] ?? '未提供';
      cell.classList.toggle('selected-column',index === field);
    });
  }
  wrap.append(table);
  body.append(wrap,element('h3',data.projectedFields?'本次预览字段':'源表字段'),element('p',data.fields.join('、')));
  title.append(body);
  panel.append(notes,title);
  if (field !== undefined && wrap.scrollWidth > wrap.clientWidth) {
    const header = head.cells[field].getBoundingClientRect();
    const viewport = wrap.getBoundingClientRect();
    if (header.right > viewport.right) {
      wrap.scrollLeft = Math.min(header.left - viewport.left, header.right - viewport.right);
    }
  }
}

function hasOpenBranches() {
  return entries.some(entry => entry.kind === 'model' && opened.has(entry.key));
}

function toggleLayer(kind, expand) {
  const levels = ['model','source','field'];
  const level = levels.indexOf(kind);
  if (expand || level === 0) modelsVisible = expand;
  for (const entry of entries) {
    if (!entry.toggle) continue;
    const parentLevel = levels.indexOf(entry.kind);
    if (expand && parentLevel < level) opened.add(entry.key);
    if (!expand && parentLevel >= level - 1) opened.delete(entry.key);
  }
  let selected = entries.find(entry => entry.key === current);
  while (selected.parent && (!modelsVisible ||
    (selected.parent.kind !== 'root' && !opened.has(selected.parent.key)))) selected = selected.parent;
  commit(selected.key);
}

function draw(animate=false) {
  const example = activeGraph;
  const added = new Set();
  for (const entry of entries) {
    const visible = !entry.parent || (!entry.parent.row.hidden && (entry.parent.kind==='root' ? modelsVisible : opened.has(entry.parent.key)));
    if (animate && visible && entry.row.hidden) added.add(entry);
    entry.row.hidden = !visible;
    if (entry.wire) entry.wire.style.display = visible?'':'none';
    if (entry.toggle) {
      const expanded=opened.has(entry.key);
      entry.toggle.setAttribute('aria-expanded',String(expanded));
      entry.toggle.setAttribute('aria-label',(expanded?'收起':'展开')+entry.label+'的分支');
    }
    mark(entry.button,entry.key===current);
  }
  const selected=entries.find(entry=>entry.key===current);
  const parts=[];
  for (let node=selected;node;node=node.parent) parts.unshift(node.label);
  const trail = byId('trail');
  trail.textContent=parts.join(' / ');
  trail.parentElement.toggleAttribute('data-root-only',parts.length === 1);
  plot.classList.toggle('is-collapsed',!hasOpenBranches());
  let allExpanded = true;
  for (const control of layerButtons) {
    const layer = entries.filter(entry => entry.kind === control.dataset.layer);
    const expanded = layer.length > 0 && layer.every(entry => !entry.row.hidden);
    control.disabled = !layer.length;
    control.setAttribute('aria-expanded', String(expanded));
    if (layer.length && !expanded) allExpanded = false;
  }
  toggleAll.disabled = !entries.some(entry => entry.parent);
  toggleAll.setAttribute('aria-expanded', String(allExpanded));
  toggleAll.textContent = allExpanded ? '收起所有' : '展开所有';
  plot.classList.toggle('root-only', !modelsVisible);
  renderSelection(selected,example);
  connections(added);
}

function renderSelection(selected,example) {
  if(selected===inspectedEntry)return;
  inspectedEntry=selected;
  panel.replaceChildren();
  panel.hidden=example.product && current==='root';
  inspectSelection.hidden=selected.kind==='root';
  if(inspectSelection.parentElement!==selected.row) selected.row.append(inspectSelection);
  if(!panel.hidden) {
    const source = selected.kind==='field' ? selected.parent : selected;
    const group = source.kind==='source' ? example.groups[Number(source.parent.key.slice(1))] :
      selected.kind==='model' ? example.groups[Number(selected.key.slice(1))] : example.groups[0];
    if (!group?.sources.length) {
      inspectSelection.hidden = true;
      panel.hidden = true;
      return;
    }
    const [key,,usage] = source.kind==='source' ? group.sources.find(([key])=>key===source.key) : group.sources[0];
    if (example.personal) {
      const table = graphTable(key);
      const evidence = element('section',undefined,'sample-evidence');
      evidence.append(element('h2',selected.kind === 'field' ? selected.label : table.title),
        element('p',table.pending ? '待匹配 · 建议字段' : table.matchStatus === 'catalog' ? '目录已匹配 · 字段待核对' : '预览字段'));
      if (table.previewColumns.length) evidence.append(element('p',table.previewColumns.join('、')));
      if (table.sourceUrl?.startsWith('https://')) {
        const source = link('查看原始来源 ↗',table.sourceUrl,'source-link');
        source.target = '_blank';
        source.rel = 'noopener noreferrer';
        evidence.append(source);
      }
      inspectSelection.textContent = '查看详情';
      panel.append(evidence);
      return;
    }
    inspectSelection.textContent=graphTable(key).pending?'查看待匹配需求':'查看样本';
    showDataset(key,usage,selected.fieldIndex,group,example.relation ? example : {relation:usage});
  }
}

function revealGraphRow(entry) {
  // Reveal the settled hit area if the branch is still moving after expansion.
  for (const animation of entry.row.getAnimations()) animation.finish();
  entry.row.scrollIntoView({block:'nearest',behavior:'instant'});
}

function focusMapSource(id, record=true) {
  const target=entries.find(e=>e.kind==='source' && graphTable(e.key).id===id);
  if(!target)return;
  modelsVisible = true;
  opened.add(target.parent.key);opened.add(target.key);
  if(record) commit(target.key,false);
  else {current=target.key;draw()}
  target.button.focus({preventScroll:true});
  revealGraphRow(target);
}

function sourceFromRoute(route) {
  const segment=route.split('/')[3];
  return segment==='node'?null:segment;
}

function showPersonalGraph(host, proposal, sharedNav) {
  const functions = new Map();
  for (const model of proposal.directions || []) {
    const name = model.direction || (sharedNav && model.name) || proposal.app?.name || proposal.topic;
    if (!functions.has(name)) functions.set(name, []);
    functions.get(name).push(model);
  }
  const nav = element('nav',undefined,'direction-links');
  nav.setAttribute('aria-label','软件功能');
  const graph = element('div');
  if (sharedNav) { sharedNav.append(nav); host.replaceChildren(graph); }
  else host.replaceChildren(nav,graph);
  function select(name) {
    const tables = Object.create(null);
    const groups = functions.get(name).map((model,i) => ({name:model.name, sources:(model.datasets || []).map((dataset,j) => {
      const key = 'saved-'+i+'-'+j;
      tables[key] = {...dataset, id:dataset.sourceId || dataset.catalogId, title:dataset.name,
        pending:dataset.matchStatus === 'missing' || !(dataset.sourceId || dataset.catalogId || dataset.externalSource || dataset.matchStatus === 'matched' || dataset.matchStatus === 'catalog'),
        previewColumns:dataset.matchedFields?.length ? dataset.matchedFields : dataset.fields || [], sourceUrl:dataset.catalogUrl || dataset.externalSource?.url};
      return [key,dataset.name];
    })}));
    graph.append(plot.closest('.space'),panel);
    build('mine',{personal:true,product:true,name,groups,tables});
    modelsVisible = true;
    opened = new Set(entries.filter(entry => entry.kind === 'model' || entry.kind === 'source').map(entry => entry.key));
    current = 'root';
    for (const button of nav.querySelectorAll('[data-function]')) button.setAttribute('aria-pressed',String(button.textContent === name));
    draw();
  }
  for (const name of functions.keys()) {
    const button = element('button',name);
    button.type = 'button';
    button.dataset.function = name;
    button.onclick = () => select(name);
    nav.append(button);
  }
  nav.hidden = !sharedNav && functions.size < 2;
  if (functions.size) select(functions.keys().next().value);
  return nav;
}

function showProductGraph(app,index,groups) {
  const base='app/'+app.id+'/'+index+'/node';
  const map=byId('model-map');
  map.append(plot.closest('.space'),panel);
  build(base,{product:true,name:app.directions[index][0],groups});
  const snapshot=history.state?.atlas;
  const previous=snapshot?.example===base ? snapshot : null;
  modelsVisible = previous?.modelsVisible ?? true;
  opened=new Set(previous?.opened ?? entries.filter(n=>n.kind==='model' || n.kind==='source').map(n=>n.key));
  current=previous?.current ?? 'root';
  const route=location.hash.slice(1);
  const explicit=entries.find(n=>n.route===route);
  if(explicit){
    current=explicit.key;
    if(!previous) for(let n=explicit.parent;n;n=n.parent) opened.add(n.key);
  }
  for(const n of entries)n.row.hidden=n.kind!=='root';
  draw(!previous && !explicit && !sourceFromRoute(route));
}

function restore({focusProduct=false}={}) {
  const version=++navigationVersion;
  const route=location.hash.slice(1);
  const [requested,appKey]=route.split('/');
  const idea=requested==='idea';
  const welcome = !requested || requested === 'welcome';
  const knownLegacy=Object.hasOwn(atlasCaseStore.legacy,requested);
  const legacy=knownLegacy && route.includes('/');
  const appView=requested==='map' || requested==='app' || knownLegacy;
  const missingIndex=requested==='apps' && !atlasCaseStore.index();
  const caseKey=requested==='app' ? appKey : knownLegacy ? requested : null;
  const missingCase=atlasCaseStore.hosted && caseKey && !atlasCaseStore.app(caseKey);
  const loading=missingIndex || missingCase;
  accountCases.show(requested === 'mine');
  byId('welcome').hidden=!welcome;
  byId('model-map').hidden=loading || legacy || !appView;
  byId('map-questions').hidden=true;byId('examples').hidden=!legacy || loading;
  byId('atlas').hidden=!legacy || loading;byId('idea').hidden=!idea;
  document.body.classList.toggle('welcoming',welcome);
  welcomeMotion(welcome);
  setPrimaryNavigation(requested==='mine'?'mine-nav-link':idea?'idea-link':['apps','shared'].includes(requested)?'cases-nav-link':appView?'atlas-link':null);
  if (loading) {
    setCommonCaseSelection(null,appView);
    const label=missingIndex ? '案例目录' : '案例';
    const retry=()=>restore({focusProduct});
    document.title=(missingIndex ? 'APP 案例库' : atlasCaseStore.summaries().find(app=>app.id===caseKey)?.name || 'APP 案例')+' · 数据星图';
    productBrowser.showLoading(`正在加载${label}…`);
    const wait=missingIndex ? atlasCaseStore.loadIndex() : atlasCaseStore.loadCase(caseKey);
    wait.then(data=>{
      if (version!==navigationVersion) return;
      if (data) retry();
      else productBrowser.showLoading('没有找到这个案例。',retry);
    }).catch(()=>{
      if (version===navigationVersion) productBrowser.showLoading(`${label}加载失败。`,retry);
    });
    return;
  }
  const product=productBrowser.show(legacy?'legacy':route);
  const commonRoute=legacy && requested==='water' ? '#app/water/0' :
    byId('products').querySelector('.direction-links [aria-current]')?.hash;
  setCommonCaseSelection(commonRoute,appView);
  if(!legacy){
    const encoded=sourceFromRoute(route);
    if(product && encoded) {
      try {focusMapSource(decodeURIComponent(encoded),false)} catch {}
    }
    if (product && focusProduct) byId('products').querySelector('h1')?.focus({preventScroll:true});
    document.title=(product?.name || (requested==='shared'?'用户公开方案':requested==='apps'?'APP 案例库':requested==='mine'?'我的案例':idea?'AI 助手':'数据应用创新'))+' · 数据星图';
    return;
  }
  byId('atlas').prepend(browseBar);
  byId('atlas').append(plot.closest('.space'),panel);panel.hidden=false;
  const id=requested;
  document.title=examples[id].name+' · 数据星图';
  if (activeExample!==id) build(id);
  const snapshot=history.state?.atlas;
  const explicit=entries.find(entry=>entry.route===route);
  const saved=snapshot?.example===id?snapshot:null;
  const remembered=saved??memory.get(id);
  modelsVisible = remembered?.modelsVisible ?? true;
  opened=new Set(remembered?.opened??[]);
  current=remembered?.current??'root';
  if (explicit) {
    current=explicit.key;
    if(!saved && explicit.parent) modelsVisible = true;
    if(!saved) for(let n=explicit;n && n.kind!=='root';n=n.parent) if(n.kind!=='field') opened.add(n.key);
  } else if (!remembered) {
    opened.add('g0');
    opened.add(examples[id].groups[0].sources[0][0]);
  }
  history.replaceState({atlas:save()},'');
  const example=examples[id];
  byId('plot-name').textContent=example.title;byId('place').textContent=example.place;byId('question').textContent=example.question;
  for (const a of byId('examples').children) mark(a,a.hash.startsWith('#'+id+'/'));
  draw();
}
for (const control of layerButtons) {
  control.onclick = () => toggleLayer(control.dataset.layer, control.getAttribute('aria-expanded') !== 'true');
}
toggleAll.onclick = () => {
  const expand = toggleAll.getAttribute('aria-expanded') !== 'true';
  toggleLayer(expand ? 'field' : 'model', expand);
};
window.addEventListener('popstate',restore);
window.addEventListener('hashchange',event=>{
  if(event.newURL===location.href) restore();
});
new ResizeObserver(()=>connections()).observe(plot);
restore();
