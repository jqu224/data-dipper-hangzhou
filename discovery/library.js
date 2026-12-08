'use strict';
(() => {
  const {cases, sources, topics, taxonomy, total, gaps} = libraryData;
  const byTopic = new Map(topics.map(t => [t.id,t]));
  const byId = new Map(cases.map(c => [c.key,c]));
  const get = id => document.getElementById(id);
  const controls = get('controls');
  const content = get('content');
  let tableCount = 0;
  const tableObserver = new ResizeObserver(entries => {
    for (const {target} of entries) {
      const wrap = target.closest('.scroll');
      if (!wrap?.isConnected) continue;
      const hint = wrap.previousElementSibling;
      const hasOverflow = wrap.scrollWidth > wrap.clientWidth + 1;
      hint.hidden = !hasOverflow;
      if (hasOverflow) wrap.setAttribute('aria-describedby', hint.id);
      else wrap.removeAttribute('aria-describedby');
    }
  });
  const signatures = new Map(cases.map(c => {
    const tables = [c.source,...(c.context || [])].map(id => sources[id]);
    return [c.key,[c.title,c.who,...c.tags,c.action,...tables.flatMap(s => [s.title,s.officialTitle,...s.columns])].join(' ').toLowerCase()];
  }));
  const tags = Object.values(taxonomy).flat();
  const quantity = list => new Set(list.map(c => c.key)).size;
  const tagged = tag => cases.filter(c => c.tags.includes(tag));
  function node(tag,text,cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function link(text,url) {const a=node('a',text); a.href=url;return a}
  function path(mode,params) {
    const qs = new URLSearchParams(Object.entries(params || {}).filter(([,v]) => v)).toString();
    return '#' + mode + (qs ? '?' + qs : '');
  }
  function state() {
    const [mode,query] = location.hash.slice(1).split('?');
    return {mode:mode || 'cases',p:new URLSearchParams(query)};
  }
  function options(sel,entries,all,value) {
    sel.replaceChildren(new Option(all,''));
    for (const [key,label] of entries) sel.add(new Option(label,key));
    sel.value = value || '';
    if (sel.selectedIndex < 0) sel.selectedIndex=0;
  }
  function list(items,make,parent=content) {
    const ul=node('ul',undefined,'results');parent.append(ul);
    let next=0;
    const more=node('button','继续显示','more');more.type='button';
    function append() {
      const batch=items.slice(next,next+40);next+=batch.length;
      for (const item of batch) {const li=node('li');li.append(make(item));ul.append(li)}
      more.hidden=next>=items.length;
      if (!more.hidden) more.textContent='继续显示（剩余 '+(items.length-next)+'）';
    }
    append();
    more.onclick=()=>{
      const first = next;
      append();
      ul.children[first]?.firstElementChild.focus();
    };
    parent.append(more);
  }
  function result(title,meta,url) {
    const a=link('',url);a.className='result';
    a.append(node('strong',title),node('span',meta,'meta'));return a;
  }
  function caseLink(c){return result(c.title,c.who+' · '+c.tags.join(' / '),path('case/'+c.key))}
  function official(id){return sources[id]?.sourceUrl || 'https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id='+encodeURIComponent(id)}
  function heading(title,summary) {
    get('title').textContent=title;get('summary').textContent=summary;
    document.title=title+' · 数据星图';
  }
  function table(s,hits=[]) {
    const shell=node('div',undefined,'table-shell');
    const hint=node('p','表格可横向滚动','meta table-hint');
    hint.id='table-hint-'+(++tableCount);hint.hidden=true;
    const wrap=node('div',undefined,'scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',s.title+'样本数据');
    const grid=node('table');const tr=grid.createTHead().insertRow();
    for (const col of s.columns){const h=node('th',col);h.scope='col';tr.append(h)}
    const body=grid.createTBody();
    s.rows.forEach((row,i)=>{const r=body.insertRow();if(hits.includes(i))r.className='match';
      row.forEach((value,column)=>{
        const cell=node(column===0?'th':'td',value==null || value===''?'（空值）':value);
        if(column===0)cell.scope='row';
        r.append(cell);
      });
    });
    wrap.append(grid);shell.append(hint,wrap);
    tableObserver.observe(wrap);tableObserver.observe(grid);
    return shell;
  }
  function source(s,hits) {
    const section=node('section',undefined,'source');
    const header=node('header',undefined,'source-heading');
    header.append(node('h3',s.officialTitle),node('p',s.provider+' · '+s.region+' · 样本采集 '+s.date,'meta'));
    if(s.officialTitle!==s.title)header.append(node('p','预览时表名：'+s.title,'meta'));
    header.append(node('p',(s.sourceUrl?'索引标识：':'资源 ID：')+s.id,'meta'));
    const actions=node('div',undefined,'source-actions');
    const previewUrl=s.previewUrl || 'https://hzdata.coze.site/api/tables/'+encodeURIComponent(s.code);
    actions.append(confirmNavigation(link(s.sourceUrl?'来源网站':'官网目录',official(s.id))),
      confirmNavigation(link(s.previewUrl?'核对公开索引':'核对预览原文',previewUrl)),
      confirmNavigation(link('同主题的表',path('topic/'+s.topic))));
    section.append(header,table(s,hits),actions);
    return section;
  }
  function detailSection(title,...children) {
    const section=node('section',undefined,'detail-section');
    section.append(node('h2',title),...children);
    content.append(section);
  }
  function detail(c) {
    heading(c.title,c.who+' · '+c.action+' · '+c.tags.join(' / '));
    const s=sources[c.source], [pos,op,val]=c.predicate;
    const operator={'=':'等于','~':'包含','>=':'大于或等于','<=':'小于或等于'}[op];
    const back=confirmNavigation(link('查看全部行动','#cases'));back.className='detail-back';
    const decision=node('div',undefined,'decision-layout');
    const notes=node('section',undefined,'decision-note');
    notes.append(node('h2','决策依据'),
      node('p',c.analysis ? '计算范围：「'+s.title+'」的全部 '+s.rows.length+' 行预览样本' : '在「'+s.title+'」的预览中，筛选「'+s.columns[pos]+'」'+operator+'「'+val+'」的记录。'));
    if(c.analysis) {
      const results=node('ul');
      for(const finding of c.analysis.summary) results.append(node('li',finding));
      notes.append(results);
    }
    const out=node('section',undefined,'evidence');
    out.append(node('strong','样本命中 '+c.hits.length+' / '+s.rows.length+' 行'),
      node('p',[...new Set(c.hits.map(i=>s.rows[i][0]))].join('、')));
    const first=s.rows[c.hits[0]];
    const evidence = s.columns.slice(1).map((name,i) => {
      const v=first[i+1];
      if (!v || v==='null') return '';
      const excerpt=v.length>96 ? v.slice(0,96)+'…' : v;
      return name+'：'+excerpt;
    }).filter(Boolean);
    out.append(node('p','以「'+first[0]+'」为例，'+evidence.join('；'),'meta'));
    if(c.calculation) {
      const x=c.calculation;
      out.append(node('p',x.assumption+'，样本报价为「'+x.quote+'」，营位预算为 '+x.unitPrice+' × '+x.quantity+' = '+(x.unitPrice*x.quantity)+' 元；以营地实际报价为准。'));
    }
    if(c.compare){
      const row=s.rows[c.hits[0]], low=Math.min(Number(row[3]),Number(row[4]));
      out.append(node('p',c.compare+'。'+row[2]+' 的「'+row[0]+'」中，'+[3,4].filter(i=>Number(row[i])===low).map(i=>s.columns[i]).join('、')+'较低，为 '+low+' '+row[1]));
    }
    decision.append(notes,out);
    content.append(back,decision);
    if(c.model) {
      const model = {title:'产品数据结构',columns:['业务表','关键字段','数据来源'],rows:c.model};
      detailSection('产品数据结构',table(model));
    }
    detailSection('产品还需取得的数据',node('p',c.gap));
    if(c.join)detailSection('跨表关联',node('p',c.join));
    detailSection('数据表与真实样本',source(s,c.hits),...(c.context || []).map(id=>source(sources[id],[])));
  }
  let membersPromise;
  function loadMembers(){
    if(!membersPromise)membersPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='catalog-members.js';
      script.onload=()=>resolve(catalogMembers);script.onerror=()=>{membersPromise=undefined;reject(new Error('成员索引读取失败，请刷新重试'))};
      document.head.append(script);
    });
    return membersPromise;
  }
  async function topic(t) {
    heading(t.name,t.size+' 条官网目录记录 · 按相似度排序 · '+t.uncertain+' 条低置信度归类待复核');
    const back=confirmNavigation(link('查看全部数据主题','#topics'));back.className='detail-back';
    content.append(back);
    const related=cases.filter(c=>c.topics.includes(t.id));
    const actions=node('section',undefined,'related-section');
    actions.append(node('h2','已核验行动（'+related.length+'）'));content.append(actions);
    if(related.length)list(related,caseLink,actions);else actions.append(node('p','这个主题尚无通过核验的行动'));
    const target=node('section',undefined,'members-section');
    const status=node('p','正在载入主题目录','meta');status.setAttribute('role','status');
    target.append(node('h2','主题成员'),status);content.append(target);
    try {
      const data=await loadMembers();
      if(!target.isConnected)return;
      const members=data[t.id];
      const label=node('label','在主题内查表');const input=node('input');input.type='search';
      label.append(input);const matches=node('div');target.append(label,status,matches);
      function show(){
        matches.replaceChildren();const q=input.value.trim().toLowerCase();
        const found=members.filter(row=>row.join(' ').toLowerCase().includes(q));
        status.textContent=found.length+' 张表';
        if(found.length)list(found,r=>result(r[1],r[2]+' · '+r[0],official(r[0])),matches);
        else matches.append(node('p','没有匹配的表，可更换关键词。'));
      }
      input.oninput=event=>{if(!event.isComposing)show()};show();
    }catch{status.textContent='主题目录读取失败，请刷新后重试。'}
  }
  function browse(mode,p) {
    const isCases=mode==='cases';
    heading(isCases?'行动索引':'数据主题',isCases?cases.length+' 个独立决策 · '+Object.keys(sources).length+' 张样本表 · 场景标签可交叉筛选':total.toLocaleString('zh-CN')+' 条目录 · '+topics.length+' 个算法主题');
    controls.hidden=false;controls.dataset.mode=mode;get('count').hidden=false;
    for(const id of ['group-label','tag-label','action-label'])get(id).hidden=!isCases;
    get('q').placeholder=isCases?'行动、角色、表名或字段':'主题关键词';
    const query=p.get('q') || '';
    if(get('q').value!==query)get('q').value=query;
    options(get('group'),Object.entries(taxonomy).map(([g,ts])=>[g,g+'（'+quantity(cases.filter(c=>c.tags.some(t=>ts.includes(t))))+'）']),'全部分类',p.get('group'));
    const available=taxonomy[get('group').value] || tags;
    options(get('tag'),available.map(t=>[t,t+'（'+tagged(t).length+'）']),'全部标签',p.get('tag'));
    options(get('action'),[...new Set(cases.map(c=>c.action))].map(a=>[a,a]),'全部动作',p.get('action'));
    const q=get('q').value.trim().toLowerCase();
    if(isCases){
      const group=get('group').value, tag=get('tag').value, action=get('action').value;
      const items=cases.filter(c=>(!group || c.tags.some(t=>taxonomy[group].includes(t))) && (!tag || c.tags.includes(tag)) && (!action || c.action===action) && signatures.get(c.key).includes(q));
      get('count').textContent=items.length+' 个行动';
      if(items.length)list(items,caseLink);
      else content.append(node('p',tag && !tagged(tag).length?'「'+tag+'」已纳入分类，当前入选行动为零。'+(gaps[tag] || '')+'。':'没有匹配的行动，可更换关键词或重置筛选。'));
    }else{
      const items=topics.filter(t=>t.name.toLowerCase().includes(q));
      get('count').textContent=items.length+' 个主题';
      if(items.length)list(items,t=>result(t.name,t.size+' 张表 · '+cases.filter(c=>c.topics.includes(t.id)).length+' 个行动 · 代表表：'+t.example,path('topic/'+t.id)));
      else content.append(node('p','没有匹配的主题，可更换关键词或重置筛选。'));
    }
  }
  function render(){
    const {mode,p}=state();
    get('app-context').textContent=mode.startsWith('topic')?'数据主题':'数据行动';
    tableObserver.disconnect();tableCount=0;
    content.replaceChildren();controls.hidden=true;get('count').hidden=true;
    for(const [id,prefix] of [['case-tab','case'],['topic-tab','topic']]){
      if(mode.startsWith(prefix)) get(id).setAttribute('aria-current','page');
      else get(id).removeAttribute('aria-current');
    }
    if(mode==='cases' || mode==='topics')browse(mode,p);
    else if(mode.startsWith('case/') && byId.has(mode.slice(5)))detail(byId.get(mode.slice(5)));
    else if(mode.startsWith('topic/') && byTopic.has(mode.slice(6)))topic(byTopic.get(mode.slice(6)));
    else{heading('未找到这个条目','可以返回行动索引重新选择');content.append(confirmNavigation(link('查看行动','#cases')))}
  }
  function filter(){
    const {mode}=state();const params={q:get('q').value};
    if(mode==='cases')for(const key of ['group','tag','action'])params[key]=get(key).value;
    history.replaceState(null,'',path(mode,params));render();
  }
  controls.onsubmit=e=>e.preventDefault();
  controls.onreset=e=>{e.preventDefault();history.replaceState(null,'',path(state().mode));render()};
  get('q').oninput=e=>{if(!e.isComposing)filter()};
  controls.onchange=e=>{if(e.target===get('q'))return;if(e.target===get('group'))get('tag').value='';filter()};
  window.addEventListener('hashchange',()=>{render();get('title').focus({preventScroll:true});scrollTo(0,0)});
  render();
})();
