(() => {
  'use strict';

  const byId = id => document.getElementById(`idea-places${id ? '-' + id : ''}`);
  const panel = byId('');
  if (!panel) return;

  const title = byId('title');
  const district = byId('district');
  const filter = byId('text');
  const locate = byId('locate');
  const locationStatus = byId('location');
  const glm = byId('glm');
  const expand = byId('expand');
  const suggestions = byId('terms');
  const modelStatus = byId('model');
  const list = byId('list');
  const more = byId('more');
  const districts = ['上城区', '拱墅区', '西湖区', '滨江区', '萧山区', '余杭区', '临平区', '钱塘区', '富阳区', '临安区', '桐庐县', '淳安县', '建德市'];
  const categories = {
    tutoring: {
      name: '儿童辅导',
      query: '查找杭州市儿童辅导班和校外培训机构',
      official: '查全市合规机构 ↗',
      coverage: '本站收录部分公开机构记录。课程和当前合规状态以官方平台为准。',
      pattern: /儿童(?:辅导|培训)(?:班|机构)?|辅导班|校外培训(?:班|机构)?|补习班|兴趣班/,
    },
    fishing: {
      name: '钓鱼点',
      query: '查找杭州市附近的公开垂钓点',
      official: '打开官方点位查询 ↗',
      coverage: '本站收录部分公开垂钓点。完整点位及开放情况以官方入口和现场标识为准。',
      pattern: /钓鱼(?:地点|点)?|垂钓点?|钓点/,
    },
  };
  const pageSize = 12;
  const distanceFormat = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 1});
  let active;

  district.add(new Option('全市', ''));
  districts.forEach(name => district.add(new Option(name, name)));

  function itemText(item, tag, value, className) {
    if (!value) return;
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    item.append(element);
  }

  function sourceLink(item, name, value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    const link = document.createElement('a');
    link.href = url.href;
    link.textContent = name;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    item.append(link);
  }

  function distanceTo(place, position) {
    if (!position || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) return null;
    const radians = Math.PI / 180;
    const latitudeDelta = (place.latitude - position.latitude) * radians;
    const longitudeDelta = (place.longitude - position.longitude) * radians;
    const a = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(position.latitude * radians) *
      Math.cos(place.latitude * radians) * Math.sin(longitudeDelta / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function matches(place, words) {
    const value = [place.name, place.area, place.address, place.note].join(' ').toLowerCase();
    return words.filter(word => {
      const searchable = /^学科类?$/.test(word) ? value.replaceAll('非学科类', '') : value;
      return searchable.includes(word);
    }).length;
  }

  function renderPlaces() {
    const words = filter.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = (active.outsideCity ? [] : active.data.places).filter(place => !district.value || district.value === place.area)
      .filter(place => matches(place, words) === words.length)
      .map(place => ({place, distance: distanceTo(place, active.position), relevance: matches(place, active.terms)}));
    if (active.position) rows.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    else if (active.terms.length) rows.sort((a, b) => b.relevance - a.relevance);

    const shown = rows.slice(0, active.limit);
    const snapshot = active.data.coverageText || active.data.sources[0]?.collectedAt;
    const countLabel = snapshot ? '目录记录' : '本站样本';
    let count = `${countLabel}内无匹配。可以调整筛选条件，或打开官方入口继续查。`;
    if (active.outsideCity) count = '本站收录范围为杭州市。';
    else if (rows.length) {
      count = `${countLabel} ${rows.length.toLocaleString('zh-CN')} 条`;
      if (shown.length < rows.length) count += ` · 已显示 ${shown.length} 条`;
    }
    byId('status').textContent = count;
    list.replaceChildren(...shown.map(({place, distance}) => {
      const li = document.createElement('li');
      itemText(li, 'h3', place.name);
      itemText(li, 'p', [place.area, place.address, distance != null && `直线距离约 ${distanceFormat.format(distance)} 公里`]
        .filter(Boolean).join(' · '), 'idea-note');
      itemText(li, 'p', place.note, 'idea-note');
      sourceLink(li, place.sourceName || '查看来源', place.sourceUrl);
      return li;
    }));
    more.hidden = shown.length >= rows.length;
  }

  async function checkModel(search) {
    if (window.AtlasZionAI?.hosted) {
      if (active === search) glm.hidden = false;
      return;
    }
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const status = await fetch('/api/idea-search/status', {signal: search.controller.signal, cache: 'no-store'});
      if (!status.ok) return;
      const {available} = await status.json();
      if (active === search) glm.hidden = !available;
    } catch {
      // The public dataset search is also usable on a static host.
    }
  }

  async function expandQuery() {
    const search = active;
    expand.disabled = true;
    modelStatus.textContent = 'GLM 正在提取检索词…';
    try {
      const payload = {query: search.query.slice(0, 200), category: search.category, city: '杭州', district: district.value};
      let terms;
      if (window.AtlasZionAI?.hosted) {
        ({terms} = await window.AtlasZionAI.generate('QUERY_PROMPT', payload, search.controller.signal));
      } else {
        const response = await fetch('/api/idea-search', {
          signal: search.controller.signal,
          method: 'POST',
          headers: {'Content-Type': 'application/json', ...window.atlasSms.headers()},
          body: JSON.stringify(payload),
        });
        if (response.status === 429 && active === search) {
          modelStatus.textContent = 'GLM 暂时限流，可以稍后重试。下方公开记录仍可查看。';
          return;
        }
        if (!response.ok) throw new Error('Search unavailable');
        ({terms} = await response.json());
      }
      if (active !== search) return;
      if (!Array.isArray(terms)) throw new Error('Invalid search terms');
      search.terms = terms.filter(term => typeof term === 'string' && term.trim()).slice(0, 4)
        .map(term => term.trim().toLowerCase());
      if (!search.terms.length) throw new Error('Empty search terms');
      suggestions.replaceChildren(...search.terms.map(term => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = term;
        button.addEventListener('click', () => {
          filter.value = term;
          applyFilters();
          filter.focus();
        });
        return button;
      }));
      suggestions.hidden = false;
      modelStatus.textContent = '可点击建议检索词更新筛选。';
      if (!list.contains(document.activeElement)) renderPlaces();
    } catch {
      if (active === search && !search.controller.signal.aborted) {
        modelStatus.textContent = 'GLM 检索暂不可用，已显示本地公开记录。';
      }
    } finally {
      if (active === search) expand.disabled = false;
    }
  }

  function queryFilters(query, category) {
    const area = districts.find(name => query.includes(name) || query.includes(name.slice(0, -1))) ?? '';
    const place = query.replace(/杭州市?|浙江省?/g, '').replace(area, '').replace(area.slice(0, -1), '');
    const outsideCity = !query.includes('杭州') && !area && (/^(?:帮我)?(?:查找|搜索|找|查)?\s*[\u4e00-\u9fa5]{2,4}市(?:的|内|哪里|.*附近)/.test(query)
      || /上海|北京|天津|重庆|宁波|温州|苏州|南京|深圳|广州|成都|绍兴|湖州|嘉兴|金华/.test(query));
    const nouns = new RegExp(categories[category].pattern.source, 'g');
    const term = place.replace(nouns, '')
      .replace(/帮我|查找|查询|寻找|搜索|我想|看看|有哪些|哪儿|哪里|可以|能|附近的?|全市|周边|地方|公开|所有|全部|名录|名单|的|找|查|和|[，。！？,.!?]/g, ' ')
      .trim().replace(/\s+/g, ' ');
    return {area, term: query === categories[category].query ? '' : term, outsideCity};
  }

  function open(category, query = categories[category].query, trigger = null) {
    active?.controller.abort();
    const data = window.ideaPlaceData?.[category] ?? {places: [], sources: []};
    const {area, term, outsideCity} = queryFilters(query, category);
    active = {category, query, data, trigger, outsideCity, limit: pageSize, terms: [], controller: new AbortController()};
    district.value = area;
    filter.value = term;
    title.textContent = outsideCity ? '查询地区超出杭州' : `杭州 · ${categories[category].name}`;
    const mainSource = data.sources[0];
    const sourceCoverage = mainSource?.collectedAt ? mainSource.detail : categories[category].coverage;
    byId('coverage').textContent = data.coverageText || sourceCoverage;
    const official = byId('official');
    official.replaceChildren();
    if (mainSource) sourceLink(official, categories[category].official, mainSource.url);
    locationStatus.textContent = '';
    modelStatus.textContent = '';
    glm.hidden = true;
    suggestions.hidden = true;
    suggestions.replaceChildren();
    expand.disabled = false;
    byId('controls').hidden = outsideCity;
    byId('plan').hidden = outsideCity;
    locate.hidden = outsideCity || category !== 'fishing' || !data.places.some(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
    locate.disabled = false;
    locate.textContent = '按距离排序';
    byId('sources').replaceChildren(...data.sources.map(source => {
      const item = document.createElement('li');
      sourceLink(item, source.name, source.url);
      itemText(item, 'p', source.detail, 'idea-note');
      if (source.downloadUrl) sourceLink(item, '下载目录原表 ↗', source.downloadUrl);
      return item;
    }));
    panel.hidden = false;
    renderPlaces();
    title.focus({preventScroll: true});
    const search = active;
    queueMicrotask(() => {
      if (active !== search || panel.hidden) return;
      const viewport = panel.closest('#idea-chat-viewport');
      if (viewport) viewport.scrollTop += title.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 8;
    });
    if (!outsideCity) void checkModel(active);
  }

  function close() {
    active?.controller.abort();
    active = null;
    panel.hidden = true;
  }

  function placeCategory(query) {
    return Object.keys(categories).find(key => categories[key].pattern.test(query))
      ?? (query.includes('夜钓') ? 'fishing' : null);
  }

  function categoryFor(query) {
    return /方案|数据模型|字段|原型|开发|设计|\bapp\b|(?:做|建|搭).*(?:平台|应用|社区|助手|地图)/i.test(query)
      ? null : placeCategory(query);
  }

  function searchPrompt(query, trigger) {
    const category = categoryFor(query);
    if (category) open(category, query, trigger);
  }

  function planRequest() {
    if (!active || active.outsideCity) return null;
    const context = {category: active.category, area: district.value, term: filter.value.trim()};
    const scope = [context.area, context.term].filter(Boolean).join('、');
    return {prompt: scope ? active.query + '。限定范围为' + scope : active.query, context};
  }

  function proposalSources({title, subtitle}, context) {
    const intent = title + ' ' + subtitle;
    const category = placeCategory(intent);
    if (!category) return [];
    const {area, outsideCity} = queryFilters(intent, category);
    if (outsideCity) return [];
    const selected = context?.category === category && (!area || area === context.area) ? context : null;
    const placeArea = area || selected?.area || '';
    const term = selected?.term || '';
    return modelDirections(category, placeArea, term);
  }

  function modelDirections(category, placeArea = '', term = '') {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    const data = window.ideaPlaceData[category];
    const tutoring = category === 'tutoring';
    const specs = tutoring
      ? [['机构目录', ['机构名称', '区县', '培训类别'], data.sources[0]]]
      : [
        ['城市河道垂钓点', ['点位名称', '经纬度', '钓位数量'], data.sources[1]],
        ['青山水库指定垂钓区', ['垂钓区名称', '划定岸段', '公告有效期'], data.sources[2]]
      ];
    const scope = [placeArea || '杭州市', term].filter(Boolean).join(' · ');
    const datasets = specs.flatMap(([name, fields, source], index) => {
      if (!source) return [];
      if ((placeArea || term) && !data.places.some(place => place.sourceUrl === source.url &&
        (!placeArea || place.area === placeArea) && matches(place, words) === words.length)) return [];
      return [{id: `public-places-${index}`, name, fields, sourceId: null,
        externalSource: {name: source.name, url: source.url, detail: source.detail, scope}}];
    });
    const directions = datasets.length ? [{
      id: 'public-directory', name: tutoring ? '辅导机构' : '垂钓点位', datasets
    }] : [];
    if (tutoring) {
      const subjects = [];
      if (!placeArea || placeArea === '萧山区') {
        subjects.push({
          id: 'subject-lessons', name: '教共体直播学科样本', sourceId: null,
          fields: ['所属学科', '所属学科名称', '所属年级名称'],
          externalSource: {
            name: '萧山区教育局 · 市归集_教共体直播基础信息', scope: '杭州市萧山区',
            detail: '公开预览可核对初一语文、初二语文和初二数学。样本来自学校课堂，机构开课情况需另行核实。',
            url: 'https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id=hAF9mP9m91cybI4oK0FYFw%3D%3D'
          }
        });
      }
      subjects.push({
        id: 'subject-classification', name: '学科分类数据集', sourceId: null,
        matchStatus: 'missing', verificationPending: true,
        fields: ['学科编码', '学科名称', '适用学段']
      });
      directions.push({id: 'tutoring-subjects', name: '学科分类', datasets: subjects});
    }
    return directions;
  }

  expand.addEventListener('click', expandQuery);
  byId('close').addEventListener('click', () => {
    const trigger = active?.trigger;
    close();
    const summary = trigger?.closest('details:not([open])')?.querySelector('summary');
    (summary ?? trigger)?.focus();
  });
  function applyFilters() {
    active.limit = pageSize;
    renderPlaces();
  }
  district.addEventListener('change', applyFilters);
  filter.addEventListener('input', applyFilters);
  more.addEventListener('click', () => {
    const firstNewIndex = active.limit;
    active.limit += pageSize;
    renderPlaces();
    list.children[firstNewIndex]?.querySelector('a')?.focus();
  });
  locate.addEventListener('click', () => {
    const search = active;
    if (!navigator.geolocation) {
      locationStatus.textContent = '当前浏览器无法定位，可以选择区县。';
      return;
    }
    locate.disabled = true;
    locationStatus.textContent = '正在定位…';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (active !== search) return;
      search.position = {latitude: coords.latitude, longitude: coords.longitude};
      locate.disabled = false;
      locate.textContent = '更新位置';
      locationStatus.textContent = '已按有坐标点位的直线距离排序。定位仅在当前页面使用。';
      applyFilters();
    }, () => {
      if (active !== search) return;
      locate.disabled = false;
      locationStatus.textContent = '未获取到位置，可以选择区县。';
    }, {timeout: 8000, maximumAge: 60000});
  });

  window.ideaPlaces = {categoryFor, searchPrompt, close, planRequest, proposalSources, modelDirections};
})();
