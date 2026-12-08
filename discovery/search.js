'use strict';
(() => {
  const finder = byId('finder'), input = byId('query'), results = byId('matches');
  const hits = byId('hits');
  const viewport = window.visualViewport;
  const isMap = () => !byId('model-map').hidden || Boolean(browseBar.closest('.public-project'));
  const oldRecords = atlasCaseStore.hosted ? [] : Object.entries(examples).flatMap(([id, example]) =>
    example.groups.flatMap((group, index) => group.sources.map(([key, short, usage]) => {
      const data = datasets[key];
      const tags = [example.name, group.name, data.region];
      const terms = [short,data.title,example.title,usage,data.provider,data.code,...tags,...data.fields];
      return {title:data.title,tags,terms:terms.join(' ').toLowerCase(),route:'#'+id+'/'+index+'/'+key};
    }))
  );
  const mapRecords=atlasCaseStore.hosted ? [] : productCatalog.apps.flatMap(app=>app.directions.flatMap(([direction,keys],i)=>
    productBrowser.graphGroups(app,i,keys).flatMap(group=>group.sources.map(([key,title,usage])=>{
      const data=datasets[key], tags=[app.name,direction,group.name];
      const themeTerms=['camping','ev-club'].includes(app.id)?'电车 电动汽车 新能源 自驾 露营':'';
      return {title,tags,pending:Boolean(data.pending),terms:[themeTerms,...tags,app.topic,title,data.title,usage,...data.fields].join(' ').toLowerCase(),
        route:'#app/'+app.id+'/'+i+'/'+encodeURIComponent(data.id)};
    }))));
  const selected = new Set();
  const facets = Object.values(atlasCaseStore.legacy).map(example => example.name);
  const filters = byId('filters');
  for (const value of facets) {
    const button = element('button',value);
    button.type='button';
    button.onclick=()=>{
      if (selected.has(value)) selected.delete(value);
      else selected.add(value);
      render();
    };
    filters.append(button);
  }

  function fitResults() {
    if (results.hidden) return;
    const {top, bottom} = finder.getBoundingClientRect();
    const {top: viewTop, bottom: viewBottom} = getContentViewport();
    const above = top - viewTop - 14;
    const below = viewBottom - bottom - 14;
    const opensUp = below < 200 && above > below;
    const room = Math.max(0, opensUp ? above : below);
    results.classList.toggle('search-above', opensUp);
    results.classList.toggle('search-compact', room < 170);
    results.style.setProperty('--search-room', room + 'px');
  }

  function render() {
    const words=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const onMap=isMap();
    if (onMap && !words.length) {
      results.hidden=true;
      hits.replaceChildren();
      return;
    }
    filters.hidden=onMap;
    const remote=atlasCaseStore.search();
    if (atlasCaseStore.hosted && !remote) {
      openSearchIndex();
      return;
    }
    const records=remote ? remote.filter(record=>onMap!==Boolean(record.legacy)) : onMap ? mapRecords : oldRecords;
    const candidates=records.filter(record=>words.every(word=>record.terms.includes(word)));
    const matches=candidates.filter(record=>onMap||!selected.size||selected.has(record.tags[0]));
    const displayed=onMap ? matches.slice(0,50) : matches;
    [...filters.children].forEach((button,i)=>{
      const value=facets[i];
      button.textContent=value+' '+candidates.filter(r=>r.tags[0]===value).length;
      button.setAttribute('aria-pressed',String(selected.has(value)));
    });
    const pendingCount=onMap ? matches.filter(record=>record.pending).length : 0;
    const count=onMap ? [`${matches.length} 条结果`] : [`${matches.length} 份数据集`];
    if(pendingCount) count.push(`${pendingCount} 条待匹配需求`);
    if(displayed.length<matches.length) count.push(`显示前 ${displayed.length} 条`);
    results.hidden=false;
    byId('match-count').textContent=count.join(' · ');
    hits.replaceChildren();
    for(const record of displayed) {
      const row=link('',record.route,'hit');
      const labels=element('span',undefined,'hit-tags');
      for(const tag of record.tags) labels.append(element('span',tag));
      row.append(element('strong',record.title));
      if(record.pending) row.append(element('small','待匹配需求','hit-pending'));
      row.append(labels);
      if(onMap && hits.childElementCount) row.tabIndex=-1;
      row.onclick=event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
        event.preventDefault();
        results.hidden=true;
        if(location.hash!==record.route) {
          if(onMap) history.pushState({scenario:history.state?.scenario},'',record.route);
          else location.hash=record.route;
        }
        restore();
        if(!onMap) plot.querySelector('[aria-current]')?.focus();
      };
      hits.append(row);
    }
    if(!matches.length) hits.append(element('p',onMap ? '没有匹配结果。试试其他 APP 名或字段。' : '没有匹配的数据集。可更换关键词或取消标签筛选。'));
    (onMap ? hits : results).scrollTop=0;
    fitResults();
  }

  let waitingForSearch=false;
  async function openSearchIndex() {
    results.hidden=false;
    if (waitingForSearch) return;
    waitingForSearch=true;
    byId('match-count').textContent='';
    hits.replaceChildren(element('p','正在加载搜索索引…'));
    fitResults();
    try {
      await atlasCaseStore.loadSearch();
      if (!results.hidden) render();
    } catch {
      byId('match-count').textContent='搜索索引加载失败。';
      const retry=element('button','重试','source-link');
      retry.type='button';
      retry.onclick=()=>{input.focus();render();};
      hits.replaceChildren(retry);
      fitResults();
    } finally {
      waitingForSearch=false;
    }
  }
  function close() {input.focus();results.hidden=true;}
  function reopen() {if(results.hidden) render();}
  input.oninput=render; input.onfocus=reopen; input.onclick=reopen;
  finder.onkeydown=event=>{
    if(event.isComposing || event.keyCode===229) return;
    if(event.key==='Escape' && !results.hidden){event.preventDefault();close();return;}
    if(results.hidden) return;
    const source=event.target;
    if(source===input && event.key==='Enter') {
      event.preventDefault();hits.querySelector('a')?.click();
      return;
    }
    if(!isMap() || !['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    const rows=[...hits.querySelectorAll('a')];
    const index=rows.indexOf(source);
    if(source!==input && index<0) return;
    let next;
    switch(event.key) {
      case 'ArrowDown': next=rows[Math.min(index+1,rows.length-1)]; break;
      case 'ArrowUp': next=source===input ? rows.at(-1) : rows[index-1] || input; break;
      case 'Home': if(index>=0) next=rows[0]; break;
      case 'End': if(index>=0) next=rows.at(-1); break;
    }
    if(!next) return;
    event.preventDefault();
    if(next!==input) {
      const previous=rows.find(row=>row.tabIndex===0);
      if(previous) previous.tabIndex=-1;
      next.tabIndex=0;
    }
    next.focus();
  };
  byId('dismiss').onclick=close;
  finder.addEventListener('focusout',event=>{if(!finder.contains(event.relatedTarget)) results.hidden=true;});
  document.addEventListener('pointerdown',event=>{if(!finder.contains(event.target)) results.hidden=true;});
  window.addEventListener('resize',fitResults);
  window.addEventListener('scroll',fitResults,{passive:true});
  viewport?.addEventListener('resize',fitResults);
  viewport?.addEventListener('scroll',fitResults,{passive:true});
})();
