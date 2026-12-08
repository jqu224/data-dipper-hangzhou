'use strict';
const productBrowser = (() => {
  const {sections, labels} = productCatalog;
  const {actions, sources:sourceById, datasetSchemas} = atlasCaseStore;
  const atlasApps = new Set(Object.keys(atlasCaseStore.legacy));
  const route = app => app.publicId ? '#shared/'+encodeURIComponent(app.publicId) : atlasApps.has(app.id) ? '#'+app.id : '#app/'+app.id;
  const sectionRoute = tag => '#apps/'+encodeURIComponent(tag);
  const root = document.getElementById('products');
  const questions = document.getElementById('product-questions');

  const more=document.getElementById('common-more');
  let sideMenu;
  let displayedApp;

  const publicSection = '用户公开方案';
  let usersOnly = sessionStorage.getItem('atlas.catalog.usersOnly') === 'true';

  function sourceSwitch(update) {
    const label = element('label',undefined,'case-source-switch');
    const input = element('input');
    input.type = 'checkbox';
    input.setAttribute('switch','');
    input.setAttribute('role','switch');
    input.checked = usersOnly;
    input.onchange = () => {
      usersOnly = input.checked;
      sessionStorage.setItem('atlas.catalog.usersOnly',String(usersOnly));
      update();
    };
    label.append(input,element('span','只显示用户生成'));
    return label;
  }

  function dismissSidePicker(returnFocus=false) {
    if(!sideMenu)return;
    sideMenu.open=false;
    sideMenu.parentElement.remove();
    sideMenu=undefined;
    more.setAttribute('aria-expanded','false');
    more.removeAttribute('aria-controls');
    if(returnFocus)more.focus({preventScroll:true});
  }

  more.addEventListener('keydown',event=>{
    if(event.key==='Escape' && sideMenu)dismissSidePicker(true);
  });
  more.addEventListener('click',()=>{
    if(sideMenu)return dismissSidePicker(true);
    const row=appPicker(displayedApp || atlasCaseStore.app('water'),true);
    document.body.append(row);
    sideMenu=row.querySelector('details');
    sideMenu.open=true;
    more.setAttribute('aria-expanded','true');
    more.setAttribute('aria-controls','common-case-panel');
    positionOpenPicker(sideMenu);
    sideMenu.querySelector('.cascade-column [aria-current]')?.focus({preventScroll:true});
  });

  let actionTableCount=0;
  const actionTableObserver=new ResizeObserver(entries=>{
    for(const {target} of entries) {
      const wrap=target.closest('.table-wrap');
      if(!wrap?.isConnected)continue;
      const hint=wrap.previousElementSibling;
      hint.hidden=wrap.scrollWidth<=wrap.clientWidth+1;
      if(hint.hidden)wrap.removeAttribute('aria-describedby');
      else wrap.setAttribute('aria-describedby',hint.id);
    }
  });

  function directory(tag) {
    const legacyPublic = tag === publicSection;
    if (legacyPublic) {
      usersOnly = true;
      sessionStorage.setItem('atlas.catalog.usersOnly','true');
      history.replaceState(history.state,'','#apps');
    }
    const scene = legacyPublic ? '' : tag;
    const heading=element('div',undefined,'catalog-heading');
    const title=element('div');
    const meta=element('p',undefined,'catalog-meta');
    title.append(element('h1','APP 案例库'),meta);
    heading.append(title);
    const select = element('select');
    select.id='scenario-section';
    select.add(new Option('全部场景',''));
    select.onchange=()=>{
      history.pushState(null,'',select.value?sectionRoute(select.value):'#apps');
      restore();
      root.querySelector('#scenario-section').focus({preventScroll:true});
    };
    const label=element('label','按场景浏览');
    label.htmlFor=select.id;
    const filters=element('div',undefined,'section-filter');
    filters.append(sourceSwitch(()=>{
      root.replaceChildren();
      if (usersOnly && scene && scene !== '用户案例') history.replaceState(history.state,'','#apps');
      directory(usersOnly && scene !== '用户案例' ? '' : scene);
      root.querySelector('.case-source-switch input').focus({preventScroll:true});
    }),label,select);
    heading.append(filters);
    root.append(heading);
    const list=element('div',undefined,'catalog-sections');
    const feedback=element('div',undefined,'catalog-meta');
    feedback.setAttribute('role','status');
    root.append(list,feedback);
    function render(shared) {
      const apps = usersOnly ? shared : [...atlasCaseStore.summaries(),...shared];
      const scenes = [...new Set([...sections,...apps.flatMap(app=>app.tags),...(scene?[scene]:[])])];
      select.replaceChildren(new Option('全部场景',''),...scenes.filter(name=>
        !usersOnly || name===scene || apps.some(app=>app.tags.includes(name))).map(name=>new Option(name,name)));
      select.value=scene;
      const visible = scene ? apps.filter(app=>app.tags.includes(scene)) : apps;
      const builtin = visible.filter(app=>!app.publicId);
      meta.textContent = usersOnly ? visible.length+' 个公开方案' : builtin.length+' 个 APP · '+
        new Set(builtin.flatMap(app=>app.actionKeys)).size+' 个可查数据的行动'+
        (visible.length>builtin.length ? ' · '+(visible.length-builtin.length)+' 个公开方案' : '');
      list.replaceChildren();
      for (const name of scene ? [scene] : scenes) {
        const members=visible.filter(app=>app.tags.includes(name));
        if (!members.length) continue;
        const section=element('section',undefined,'catalog-section');
        const topics=element('div',undefined,'catalog-topics');
        section.append(element('h2',name),topics);
        for(const topic of new Set(members.map(app=>app.topic))) {
          const row=element('div',undefined,'catalog-topic');
          const entries=element('div',undefined,'catalog-apps');
          row.append(element('h3',topic),entries);
          for(const app of members.filter(item=>item.topic===topic)) {
            const entry=link(app.name,route(app),'product-link');
            entry.setAttribute('aria-label',app.name);
            const badge=element('span',app.publicId?'用户分享':String(app.number),'app-number');
            badge.title=app.publicId?'用户分享':'APP 编号 '+app.number;
            entry.append(badge);
            entries.append(entry);
          }
          topics.append(row);
        }
        list.append(section);
      }
      feedback.textContent=visible.length?'':'该场景暂无案例。';
    }
    if(!usersOnly) render([]);
    feedback.textContent='正在读取公开方案…';
    async function load() {
      try {
        const shared=await atlasCommunity.catalog();
        if(list.isConnected) render(shared);
      } catch { if(list.isConnected) showLoadError(feedback,'公开方案读取失败。',load); }
    }
    load();
  }

  function evidence(action,box) {
    box.append(element('p',action.title,'decision-question'));
    const [col,op,value]=action.predicate, source=sourceById[action.source];
    const operators={'=':'等于','~':'包含','>=':'大于或等于','<=':'小于或等于'};
    if(action.analysis) {
      box.append(element('p','计算范围：当前 '+source.rows.length+' 行预览样本'));
      const results=element('ul');
      for(const finding of action.analysis.summary) results.append(element('li',finding));
      box.append(results);
    } else {
      box.append(element('p',source.columns[col]+' '+operators[op]+'「'+value+'」 · 预览命中 '+action.hits.length+' / '+source.rows.length+' 行'));
    }
    if(action.calculation) {
      const x=action.calculation;
      box.append(element('p',x.assumption+'，样本价 '+x.quote+'，营位预算 '+x.unitPrice*x.quantity+' 元'));
    }
    if(action.join) box.append(element('p',action.join));
    for(const id of [action.source,...(action.context||[])]) {
      const s=sourceById[id];

      const block=element('div',undefined,'action-source');
      const officialUrl=s.sourceUrl || 'https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id='+encodeURIComponent(id);
      block.append(confirmNavigation(link(s.officialTitle,officialUrl,'source-link')),
        element('p',s.provider+' · '+s.date,'catalog-meta'));
      const preview=element('div',undefined,'table-wrap');
      preview.tabIndex=0;preview.setAttribute('role','region');preview.setAttribute('aria-label',s.officialTitle+'样本');
      const hint=element('p','表格可横向滚动','table-hint');
      hint.id='action-table-hint-'+(++actionTableCount);
      hint.hidden=true;
      const table=element('table'), header=table.createTHead().insertRow(), body=table.createTBody();
      for(const name of s.columns) {
        const th=element('th',name);th.scope='col';header.append(th);
      }
      const row=body.insertRow();
      for(const [column,value] of s.rows[id===action.source?action.hits[0]:0].entries()) {
        const cell=row.insertCell();
        cell.textContent=value || '（空值）';
        if(/(?:编码|编号|代码)$/.test(s.columns[column]))cell.className='identifier';
      }
      preview.append(table);block.append(hint,preview);
      box.append(block);
      actionTableObserver.observe(preview);
      actionTableObserver.observe(table);
    }
    box.append(element('p','待补数据：'+action.gap,'catalog-meta'),
      confirmNavigation(link('查看完整样本与来源','library.html#case/'+action.key,'source-link')));
  }

  function graphGroups(app, index, keys) {
    const groups=new Map();
    const seen=new Set();
    function add(name,key,label,usage) {
      const id=sourceById[key]?.id || datasets[key].id;
      const projection=sourceById[id];
      if(projection) {
        const original=datasetSchemas[id];
        datasets[id] = {...projection,fields:original?.fields ?? projection.columns,
          projectedFields:!original,previewColumns:projection.columns,
          access:original?.access ?? projection.access ?? '无条件开放',format:original?.format ?? projection.format};
        key=id;
      }
      if(seen.has(id)) return;
      seen.add(id);
      if(!groups.has(name)) groups.set(name,{name,unit:usage,sources:[]});
      groups.get(name).sources.push([key,label,usage]);
    }
    if(app.id==='water' && index===0) {
      for(const g of examples.water.groups) for(const values of g.sources) add(g.name,...values);
    }
    if(app.id==='venture') {
      const g=examples.venture.groups[index];
      if(g) for(const values of g.sources) add(g.name,...values);
    }
    for(const key of keys) {
      const a=actions.get(key);
      for(const id of [a.source,...(a.context||[])]) {
        const s=sourceById[id];

        const name=id===a.source ? productCatalog.models[key] : '关联资料';
        add(name,id,s.officialTitle,a.title);
      }
    }
    for(const key of keys) {
      const action=actions.get(key);
      const requirements=productCatalog.requirements[key] || [];
      requirements.forEach(({model,name,fields,status},i)=>{
        const id='pending-'+key+'-'+i;
        datasets[id]={id,title:name,pending:true,fields,previewColumns:fields,
          rows:[],provider:status,region:'',code:'',gap:fields.join('、')};
        if(!groups.has(model)) groups.set(model,{name:model,unit:'业务所需的数据模型',sources:[]});
        groups.get(model).sources.push([id,name,action.title]);
      });
    }
    return [...groups.values()];
  }

  function fitPicker(menu) {
    if(!menu.open)return;
    const panel=menu.querySelector('.cascade-panel');
    const trigger=menu.querySelector('summary').getBoundingClientRect();
    const viewport=getContentViewport();
    if(menu===sideMenu){
      if(!more.getClientRects().length)return dismissSidePicker();
      const left=more.closest('.sidebar').getBoundingClientRect().right+6;
      const top=viewport.top+6;
      const bottom=viewport.bottom-6;
      panel.style.left=left+'px';
      panel.style.maxInlineSize=Math.max(0,viewport.right-left-8)+'px';
      panel.style.setProperty('--picker-room', Math.max(0,bottom-top)+'px');
      menu.parentElement.style.setProperty('--content-left',(left-6)+'px');
      const origin=panel.querySelector('[data-origin-theme]');
      const anchor=more.getBoundingClientRect();
      const center=anchor.top+anchor.height/2;
      if(origin)revealPickerRow(origin,true);
      const row=origin?.getBoundingClientRect();
      const offset=row ? row.top+row.height/2-panel.getBoundingClientRect().top : panel.offsetHeight/2;
      const desiredTop=center-offset;
      const availableHeight=bottom-Math.max(top,desiredTop);
      panel.style.setProperty('--picker-room',Math.max(96,availableHeight)+'px');
      const panelTop=Math.max(top,Math.min(desiredTop,bottom-panel.offsetHeight));
      panel.style.top=panelTop+'px';
      if(origin)origin.parentElement.scrollTop+=panelTop-desiredTop;
      return;
    }
    if(getComputedStyle(panel).position!=='fixed'){
      const row=menu.closest('.atlas-title-row');
      const title=row.getBoundingClientRect();
      const belowRoom=viewport.bottom-title.bottom-20;
      const fitViewport=belowRoom<160;
      panel.toggleAttribute('data-fit-viewport',fitViewport);
      const panelBox=panel.getBoundingClientRect();
      const rtl=getComputedStyle(row).direction==='rtl';
      const start=rtl?title.right-trigger.right:trigger.left-title.left;
      const maxOffset=title.width-panelBox.width;
      const offset=Math.max(0,Math.min(start,maxOffset));
      panel.style.setProperty('--picker-offset',offset+'px');
      panel.style.setProperty('--picker-desktop-top',fitViewport?(viewport.top+4-title.top)+'px':'calc(100% + 8px)');
      const room=fitViewport?viewport.bottom-viewport.top-8:belowRoom;
      panel.style.setProperty('--picker-room',Math.max(0,room)+'px');
      return;
    }
    const topLimit=viewport.top+8;
    const bottomLimit=viewport.bottom-12;
    const below=Math.max(topLimit,trigger.bottom+10);
    const above=Math.min(bottomLimit,trigger.top-10);
    const belowRoom=bottomLimit-below;
    const aboveRoom=above-topLimit;
    const anchorRoom=160;
    const fitViewport=Math.max(belowRoom,aboveRoom)<anchorRoom;
    const enteringFit=fitViewport && !panel.hasAttribute('data-fit-viewport');
    panel.toggleAttribute('data-fit-viewport',fitViewport);
    let top=below;
    let bottom=bottomLimit;
    if(fitViewport){
      top=viewport.top+4;
      bottom=viewport.bottom-4;
    }else if(belowRoom<anchorRoom){
      top=Math.max(topLimit,above-window.innerHeight*.55);
      bottom=above;
    }
    panel.style.setProperty('--picker-top',top+'px');
    panel.style.setProperty('--picker-room',Math.max(0,bottom-top)+'px');
    panel.toggleAttribute('data-short-rows',fitViewport && bottom-top<84);
    if(enteringFit)panel.scrollTop=0;
  }

  function revealPickerRow(row, center=false) {
    const column=row.parentElement;
    const item=row.getBoundingClientRect();
    const viewport=column.getBoundingClientRect();
    const top=viewport.top+column.clientTop;
    const bottom=top+column.clientHeight;
    const start=item.top-top;
    const end=item.bottom-bottom;
    if(start>=0 && end<=0)return;
    const edge=start<0?start:end;
    column.scrollTop+=center?(start+end)/2:edge;
  }

  function positionOpenPicker(menu) {
    if(!menu.open)return;
    const panel=menu.querySelector('.cascade-panel');
    const focused=document.activeElement;
    fitPicker(menu);
    if(focused===panel.querySelector('.cascade-close') && !panel.hasAttribute('data-fit-viewport')){
      menu.querySelector('summary').focus({preventScroll:true});
    }
    if(menu.contains(focused) && focused.parentElement.matches('.cascade-column')){
      if(panel.hasAttribute('data-fit-viewport'))panel.scrollTop=0;
      revealPickerRow(focused);
      return;
    }
    for(const item of menu.querySelectorAll('.cascade-column > [aria-current]'))revealPickerRow(item,true);
  }

  function closePicker(menu, returnFocus=false) {
    if(menu===sideMenu)return dismissSidePicker(returnFocus);
    const compactPanel=menu.querySelector('.cascade-panel[data-fit-viewport]');
    // Reset while the panel is laid out so a hidden row cannot become the next scroll anchor.
    if(compactPanel)compactPanel.scrollTop=0;
    menu.open=false;
    if(returnFocus)menu.querySelector('summary').focus();
  }

  function appPicker(app,sidebar=false) {
    const row=element('div',undefined,sidebar?'side-case-picker app-picker':'section-filter app-picker');
    const menu=element('details',undefined,'cascade-picker');
    const trigger=element('summary');
    trigger.append(element('span','切换案例','case-action-label'));
    const panel=element('div',undefined,'cascade-panel');
    if(sidebar)panel.id='common-case-panel';
    const close=element('button','关闭','cascade-close');
    close.type='button';
    close.addEventListener('click',()=>closePicker(menu,true));
    const lanes=element('div',undefined,'cascade-lanes');
    panel.append(close,lanes);
    const indexStatus=element('div',undefined,'catalog-meta');
    panel.append(indexStatus);
    const columns=['主题','分类','案例'].map((label,index)=>{
      const column=element('div',undefined,'cascade-column');
      const heading=element('span',label,'cascade-label');
      heading.id=(sidebar?'side-case-title-':'case-picker-title-')+index;
      column.setAttribute('role','group');
      column.setAttribute('aria-labelledby',heading.id);
      const lane=element('div',undefined,'cascade-lane');
      lane.append(heading,column);
      lanes.append(lane);
      return column;
    });
    menu.append(trigger,panel);
    const currentScene=app.tags.includes(history.state?.scenario)?history.state.scenario:app.tags[0];
    let selected=currentScene;
    function branch(name,expand) {
      const b=element('button',name+' ›');b.type='button';
      b.dataset.choice=name;
      b.onclick=()=>{expand(name);b.focus({preventScroll:true});};
      b.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse' && !b.hasAttribute('aria-current')) expand(name);});
      return b;
    }
    function markBranch(column,name) {
      for(const b of column.children) mark(b,b.dataset.choice===name);
    }
    function showTopics(section,topic) {
      selected=section;
      const candidates=pickerApps().filter(a=>a.tags.includes(section));
      const topics=[...new Set(candidates.map(a=>a.topic))];
      markBranch(columns[0],section);
      columns[1].replaceChildren(...topics.map(name=>branch(name,showApps)));
      columns[2].replaceChildren();
      if(topic)showApps(topic);
    }
    function showApps(topic) {
      markBranch(columns[1],topic);
      columns[2].replaceChildren(...pickerApps().filter(a=>a.tags.includes(selected)&&a.topic===topic).map(item=>{
        const a=link(item.name,route(item));
        if(item.id===app.id)a.setAttribute('aria-current','page');
        a.addEventListener('click',event=>{
          if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          event.preventDefault();
          history.pushState({scenario:selected},'',route(item));
          restore({focusProduct:true});
        });
        return a;
      }));
      if(!sidebar)fitPicker(menu);
    }
    let publicApps=[];
    function pickerApps() { return usersOnly ? publicApps : [...atlasCaseStore.summaries(),...publicApps]; }
    function populate() {
      const members=pickerApps();
      const names=[...new Set([...sections,...members.flatMap(item=>item.tags)])].filter(name=>
        !usersOnly || members.some(item=>item.tags.includes(name)));
      columns[0].replaceChildren(...names.map(name=>branch(name,showTopics)));
      const scene=names.includes(selected)?selected:names.includes(currentScene)?currentScene:names[0];
      const topics=members.filter(item=>item.tags.includes(scene)).map(item=>item.topic);
      showTopics(scene,topics.includes(app.topic)?app.topic:topics[0]);
    }
    let sharedReady=false,loadingShared=false;
    async function loadShared() {
      if(sharedReady || loadingShared)return;
      loadingShared=true;
      try {
        publicApps=await atlasCommunity.catalog();
        sharedReady=true;
        indexStatus.replaceChildren();
        const focused=document.activeElement;
        const lane=columns.indexOf(focused?.parentElement);
        const selectedTopic=columns[1].querySelector('[aria-current]')?.dataset.choice;
        if(usersOnly || publicApps.some(item=>!sections.includes(item.tags[0]))) populate();
        else if(publicApps.some(item=>item.tags.includes(selected))) showTopics(selected,selectedTopic);
        if(lane>=0 && !focused.isConnected) {
          const match=[...columns[lane].children].find(node=>focused.dataset.choice
            ? node.dataset.choice===focused.dataset.choice : node.getAttribute('href')===focused.getAttribute('href'));
          (match || trigger).focus({preventScroll:true});
        }
        if(usersOnly && !publicApps.length) indexStatus.textContent='暂无公开方案。';
        if(menu.open)positionOpenPicker(menu);
      } catch {showLoadError(indexStatus,'公开方案读取失败。',loadShared);}
      finally {loadingShared=false;}
    }
    populate();
    if(sidebar)columns[0].querySelector('[aria-current]')?.setAttribute('data-origin-theme','');
    menu.addEventListener('keydown',event=>{
      if(event.key==='Escape' && menu.open) {
        event.preventDefault();
        closePicker(menu,true);
        return;
      }
      const column=event.target.closest('.cascade-column');
      if(!column)return;
      const items=[...column.querySelectorAll('button:not([hidden]):not(:disabled), a[href]')];
      const rowIndex=items.indexOf(event.target);
      const columnIndex=columns.indexOf(column);
      let next;
      switch(event.key) {
        case 'ArrowDown': next=items[Math.min(items.length-1,rowIndex+1)];break;
        case 'ArrowUp': next=items[Math.max(0,rowIndex-1)];break;
        case 'Home': next=items[0];break;
        case 'End': next=items.at(-1);break;
        case 'ArrowRight': {
          const following=columns[columnIndex+1];
          if(!following)break;
          if(!event.target.hasAttribute('aria-current') || !following.childElementCount)event.target.click();
          next=following.querySelector('[aria-current], button:not([hidden]):not(:disabled), a[href]');
          break;
        }
        case 'ArrowLeft':
          if(sidebar && columnIndex===0){
            event.preventDefault();
            closePicker(menu,true);
            return;
          }
          next=columns[columnIndex-1]?.querySelector('[aria-current]') || trigger;
          break;
      }
      if(next) {
        event.preventDefault();
        next.focus();
      }
    });
    menu.addEventListener('focusout',event=>{
      if(menu.open && event.relatedTarget && !menu.contains(event.relatedTarget) && !event.relatedTarget.closest?.('#navigation-confirm, #common-more'))closePicker(menu);
    });
    trigger.addEventListener('click',()=>{
      if(menu.open)return;
      if(!usersOnly && (selected!==currentScene || columns[1].querySelector('[aria-current]')?.dataset.choice!==app.topic)){
        showTopics(currentScene,app.topic);
      }
    });
    let loadingIndex=false;
    let indexed=Boolean(atlasCaseStore.index());
    async function openIndex() {
      if (indexed || loadingIndex) return;
      loadingIndex=true;
      if (!atlasCaseStore.index()) indexStatus.textContent='正在加载案例目录…';
      try {
        await atlasCaseStore.loadIndex();
        indexed=true;
        indexStatus.replaceChildren();
        const focused=document.activeElement;
        const lane=columns.indexOf(focused?.parentElement);
        const choice=focused?.dataset.choice;
        const url=focused?.getAttribute('href');
        const topic=columns[1].querySelector('[aria-current]')?.dataset.choice;
        showTopics(selected,topic);
        if (lane>0) {
          const matching=[...columns[lane].children].find(node=>choice ? node.dataset.choice===choice : node.getAttribute('href')===url);
          (matching || trigger).focus({preventScroll:true});
        }
      } catch {
        showLoadError(indexStatus,'案例目录加载失败。',openIndex);
      } finally {
        loadingIndex=false;
        positionOpenPicker(menu);
      }
    }
    menu.addEventListener('toggle',()=>{
      if(menu.open) {
        panel.scrollTop=0;
        loadShared();
        const input=panel.querySelector('.case-source-switch input');
        if (input.checked !== usersOnly) { input.checked=usersOnly; populate(); }
      }
      positionOpenPicker(menu);
      if(menu.open && !usersOnly) openIndex();
    });
    row.append(menu);

    const catalog=link(undefined,'#apps','catalog-entry');
    catalog.append(element('span','打开案例库','case-action-label'));
    if (!sidebar) catalog.id='apps-link';
    const footer=element('div',undefined,'cascade-footer');
    footer.append(sourceSwitch(()=>{
      populate();
      if (!usersOnly) openIndex();
      if (sidebar && location.hash.startsWith('#apps')) {
        root.replaceChildren();
        directory(decodeURIComponent(location.hash.split('/')[1] || ''));
      }
      positionOpenPicker(menu);
    }));
    if (!sidebar) footer.append(confirmNavigation(catalog));
    panel.append(footer);
    return row;
  }

  function caseHeading(app,description) {
    const heading=element('div',undefined,'atlas-heading');
    const title=element('div');
    const titleRow=element('div',undefined,'atlas-title-row');
    const name=element('h1',app.name);
    name.tabIndex=-1;
    titleRow.append(name,appPicker(app),caseSocial.actions(app.id));
    title.append(titleRow,element('p',description,'atlas-decision'));
    heading.append(title);
    return heading;
  }

  function product(app,index) {
    const keys=app.directions[index][1];
    root.append(caseHeading(app,app.audience ? app.audience+' · '+app.decision : examples[app.id]?.question || actions.get(app.core).title));
    const nav=element('nav',undefined,'direction-links');
    nav.setAttribute('aria-label','软件功能');
    app.directions.forEach(([name],i)=>{
      const a=link(name,'#app/'+app.id+'/'+i);
      if(i===index)a.setAttribute('aria-current','page');
      a.onclick=event=>{
        if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if(i===index)return;
        history.pushState({scenario:history.state?.scenario},'',a.hash);
        restore();
        root.querySelector('.direction-links [aria-current]').focus({preventScroll:true});
      };
      nav.append(a);
    });
    const remixStatus=element('span',undefined,'atlas-remix-status');
    remixStatus.setAttribute('role','status');
    const remix=element('button','基于此方案魔改','atlas-remix-button');
    remix.type='button';
    remix.setAttribute('aria-controls','idea');
    remix.onclick=()=>{
      remixStatus.textContent='';
      try {
        const source=atlasCaseStore.readCase(app.id);
        if (!source) throw new Error('The selected case is unavailable');
        const id=crypto.getRandomValues(new Uint32Array(2)).join('-');
        const oldURL=location.href;
        history.pushState({atlasRemix:{id,case:source,direction:index}},'','#idea');
        window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:location.href}));
        window.scrollTo({top:0,left:0,behavior:'instant'});
      } catch {
        remixStatus.textContent='方案载入失败，请重试。';
      }
    };
    nav.append(remixStatus,remix);
    root.append(nav);
    const groups=graphGroups(app,index,keys);
    showProductGraph(app,index,groups);
    mapTools.append(browseBar);
    const section=element('section',undefined,'direction-group');
    section.append(element('h2','可执行的行动'));
    for(const key of keys) {
      const a=actions.get(key), details=element('details');
      details.dataset.action=key;
      details.append(element('summary',labels[key]));
      details.addEventListener('toggle',()=>{
        if(!details.open || details.children.length>1) return;
        const body=element('div',undefined,'action-evidence');
        evidence(a,body);
        const see=element('button','在星图查看主表','source-link');
        see.onclick=()=>focusMapSource(a.source);
        body.prepend(see);details.append(body);
      });
      section.append(details);
    }
    questions.append(section);
  }

  function show(hash) {
    byId('model-map').prepend(mapTools);
    dismissSidePicker();
    const [prefix,slug,part]=hash.split('/');
    const app=atlasCaseStore.app(prefix==='map'?'water':prefix==='app'?slug:prefix);
    displayedApp=app;
    byId('app-context').textContent=app ? [...app.tags,app.topic].join(' / ') : '';
    actionTableObserver.disconnect();
    root.replaceChildren();questions.replaceChildren();
    root.removeAttribute('aria-busy');
    root.hidden=!app && prefix!=='apps' && prefix!=='shared';
    questions.hidden=!app;
    if(app){
      const i=Number(part);
      product(app,Number.isInteger(i) && i>=0 && i<app.directions.length ? i : 0);
      return app;
    }
    if(prefix==='shared') {

      const host=element('section',undefined,'public-project');
      root.append(link('返回 APP 案例库','#apps','shared-back'),host);
      atlasCommunity.showProject(host,slug);
      return;
    }
    if(!root.hidden){
      let section='';
      try {section=decodeURIComponent(slug||'')} catch {}
      directory(section);
    }
  }

  function showLoadError(container, message, retry) {
    const status=element('p');
    status.setAttribute('role','status');
    const button=element('button','重试','source-link');
    button.type='button';
    button.onclick=retry;
    container.replaceChildren(status,button);
    status.textContent=message;
  }

  function showLoading(message, retry) {
    dismissSidePicker();
    displayedApp=null;
    actionTableObserver.disconnect();
    byId('app-context').textContent='';
    root.replaceChildren();
    root.hidden=false;
    questions.replaceChildren();
    questions.hidden=true;
    if (retry) {
      root.removeAttribute('aria-busy');
      showLoadError(root,message,retry);
    } else {
      root.setAttribute('aria-busy','true');
      root.append(element('p',message,'catalog-meta'));
    }
  }
  document.addEventListener('pointerdown',event=>{
    if(sideMenu && !sideMenu.contains(event.target) && !more.contains(event.target))dismissSidePicker();
    const menu=root.querySelector('.cascade-picker[open]');
    if(menu && !menu.contains(event.target) && !event.target.closest('#navigation-confirm'))closePicker(menu);
  });
  window.addEventListener('resize',()=>{
    if(sideMenu)positionOpenPicker(sideMenu);
    const menu=root.querySelector('.cascade-picker[open]');
    if(!menu)return;
    requestAnimationFrame(()=>positionOpenPicker(menu));
  });
  return {show,showLoading,graphGroups,caseHeading};
})();
