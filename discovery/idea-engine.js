'use strict';

window.ideaEngine = (() => {
  const referenceCatalog = () => typeof atlasCaseStore === 'undefined' ? productCatalog : atlasCaseStore.ideaIndex() || productCatalog;
  const generic = new Set([
    '一个', '一下', '可以', '如何', '想要', '想做', '开发', '项目', '产品', '系统', '平台',
    '相关', '信息', '数据', '数据集', '公开', '方向', '助手', '分析', '设计', '工具', '方案',
    '功能', '支持', '比较', '进行', '帮助', '看看', '是否', '需要', '浙江', '浙江省', 'app', 'ai',
    '知道', '哪些', '什么', '哪里', '适合', '怎么', '周末', '核对', '社区', '工程',
    '筛选', '能力', '团队', '估算', '接待', '位置', '记录', '规划', '监测', '路线',
    '管理', '统计', '查询', '清单', '需求', '情况', '跨省', '研究', '观测'
  ]);
  const aliases = [
    ['充电站', '补能', '快充站', '快充', '充电桩', '车用充电', '充电设施'],
    ['露营', '营地', '营位', '驻车'],
    ['水库', '水库信息', '水库档案', '水库工程'],
    ['水位', '水情', '水文'],
    ['末班车', '末班', '末班时刻'],
    ['找单', '采购', '招标', '招采'],
    ['会展', '展会', '策展', '展览'],
    ['场馆', '展馆', '会场'],
    ['非遗', '非物质文化遗产']
  ];
  const planningPatterns = [
    {
      applies: text => /充电|快充|补能/u.test(text) && /露营|营地|过夜/u.test(text),
      topic: '自驾露营与沿途补能',
      dataset: '路线与实时可用性', fields: ['营地与站点标识', '路线距离', '实时可用状态']
    },
    {
      applies: text => text.includes('水库') && /水位|库容|流域/u.test(text),
      topic: '水库档案与流域观测',
      dataset: '水库水位时序', fields: ['水库编码', '观测时间', '水位'],
      supplement: { when: /坐标|位置|库容/u, name: '水库位置与库容', fields: ['水库编码', '地理坐标', '总库容'] }
    },
    {
      applies: text => /展会|策展|会展/u.test(text) && /场馆|会场|展馆|接待/u.test(text),
      topic: '展会选址与接待评估',
      dataset: '场馆档期与接待容量', fields: ['场馆名称', '可用日期', '核定容量']
    }
  ];
  const dealership = /\b4\s*s/iu;
  const repairIntent = /修车|维修|售后|保养|修理|\b(?:repair|servicing|maintenance)\b/iu;
  const sitingIntent = /选址|店址|地段|\b(?:site selection|site finder)\b/iu;
  const locationIntent = /点位|\b(?:site|location)\b/iu;
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' }) : null;
  const normalize = text => text.normalize('NFKC').toLowerCase().trim();
  const compact = text => normalize(text).replace(/[^\p{L}\p{N}]+/gu, '');
  const locations = new Set(Object.values(libraryData.sources).flatMap(source => {
    const region = normalize(source.region || '');
    return [region, region.replace(/[省市县区]$/u, '')];
  }));
  const isSubstantive = term => !generic.has(term) && !locations.has(term);
  const tokens = text => {
    const normalized = normalize(text);
    const words = segmenter
      ? Array.from(segmenter.segment(normalized), part => part.isWordLike ? part.segment : '')
      : normalized.match(/[\p{L}\p{N}]+/gu) || [];
    return words.filter(word => word.length > 1 && isSubstantive(word) && !/^\p{N}+$/u.test(word));
  };
  const bigrams = text => (text.match(/\p{Script=Han}{2,}/gu) || []).flatMap(run => {
    const characters = Array.from(run);
    return characters.slice(0, -1).map((character, index) => character + characters[index + 1]);
  }).filter(isSubstantive);

  let index;
  function buildIndex(catalog) {
    const actions = new Map(libraryData.cases.map(action => [action.key, action]));
    return catalog.apps.flatMap(app => app.directions.map(([direction, keys], directionId) => {
      const entries = keys.flatMap(caseKey => {
        const action = actions.get(caseKey);
        if (!action) return [];
        const sources = [action.source, ...(action.context || [])]
          .map(id => libraryData.sources[id]).filter(Boolean);
        const text = [action.title, ...sources.flatMap(source => [source.title, source.region, ...source.columns])];
        return sources.length ? [{ caseKey, sources, title: normalize(action.title), text: normalize(text.join(' ')) }] : [];
      });
      return {
        app, direction, directionId, entries,
        heading: normalize([app.name, app.topic, direction].join(' ')),
        body: entries.map(entry => entry.text).join(' ')
      };
    })).filter(record => record.entries.length);
  }

  function similar(prompt) {
    const catalog = referenceCatalog();
    if (index?.catalog !== catalog) index = {catalog, records: buildIndex(catalog)};
    const records = index.records;
    const compactPrompt = compact(prompt);
    const queryAliases = aliases.filter(group => group.some(term => compactPrompt.includes(term)));
    const directTerms = [...new Set([...tokens(prompt), ...queryAliases.flat().filter(term => compactPrompt.includes(term))])];
    const characters = [...new Set(bigrams(prompt))];
    const termWeight = new Map(directTerms.map(term => {
      const count = records.filter(record => record.heading.includes(term) || record.body.includes(term)).length;
      return [term, Math.log((records.length + 1) / (count + 1)) + 1];
    }));
    return records.flatMap(record => {
      const matched = directTerms.filter(term => record.heading.includes(term) || record.body.includes(term));
      const fragments = characters.filter(term => record.heading.includes(term) || record.body.includes(term));
      const matchedGroups = queryAliases.filter(group =>
        group.some(term => record.heading.includes(term) || record.body.includes(term)));
      const aliasTerms = matchedGroups.flatMap(group =>
        group.filter(term => compactPrompt.includes(term) && !matched.includes(term)));
      const exactNames = [record.app.name, record.direction].filter(name => {
        const phrase = compact(name);
        return phrase.length > 1 && isSubstantive(phrase) && compactPrompt.includes(phrase);
      });
      const bodyCoverage = matched.filter(term => !matched.some(other => other !== term && other.includes(term))).length;
      const shortQuery = matched.includes(compactPrompt);
      const fallbackHeading = !segmenter && fragments.filter(term => record.heading.includes(term)).length >= 2;
      const exactSource = record.entries.some(entry => entry.sources.some(source => {
        const phrase = compact(source.title);
        return phrase.length > 2 && compactPrompt.includes(phrase);
      }));
      // A multi-term request needs substantive coverage or a specific catalog anchor.
      if (!exactNames.length && !exactSource && !matchedGroups.length && bodyCoverage < 2
        && !shortQuery && !fallbackHeading) return [];
      let score = fragments.length * .3;
      for (const term of matched) score += (record.heading.includes(term) ? 3 : 1) * termWeight.get(term);
      // Favor a direction that covers multiple independent concepts in a request.
      score += matchedGroups.length ** 2 * 5;
      // A catalog phrase must be a literal part of the request for this boost.
      score += exactNames.length * 8;
      const matchedTerms = [...new Set([...matched, ...aliasTerms, ...exactNames.map(normalize)])];
      return [{ ...record, score, matchedTerms: (matchedTerms.length ? matchedTerms : fragments).slice(0, 5) }];
    }).toSorted((left, right) => right.score - left.score || left.app.number - right.app.number);
  }

  function references(record, excluded) {
    const ranked = record.entries.flatMap(entry => entry.sources.map((source, position) => {
      const sourceTitle = normalize(source.title);
      const sourceText = normalize([source.title, source.region, ...source.columns].join(' '));
      const score = record.matchedTerms.reduce((total, term) => {
        if (sourceTitle.includes(term)) return total + 4;
        if (sourceText.includes(term)) return total + 2;
        const group = aliases.find(group => group.includes(term));
        if (group?.some(alias => sourceTitle.includes(alias))) return total + 3;
        return total + (position === 0 && entry.title.includes(term) ? 1 : 0);
      }, 0);
      return { source, caseKey: entry.caseKey, position, score };
    })).toSorted((left, right) => right.score - left.score || left.position - right.position);
    const result = [];
    const seen = new Set(excluded);
    const relevant = ranked[0].score > 0 ? ranked.filter(entry => entry.score > 0) : ranked.slice(0, 1);
    for (const { source, caseKey } of relevant) {
      if (seen.has(source.id)) continue;
      seen.add(source.id);
      const columns = [...new Set(source.columns)];
      const matchedColumns = columns.filter(column => record.matchedTerms.some(term => normalize(column).includes(term)));
      result.push({
        id: `catalog-${source.id}`, name: source.officialTitle || source.title,
        fields: [...new Set([...columns.slice(0, 1), ...matchedColumns, ...columns])].slice(0, 3), sourceId: source.id,
        provider: source.provider, caseKey
      });
      if (result.length === 2) break;
    }
    return result;
  }

  function relatedDirections(ranked, prompt) {
    const primary = ranked[0];
    if (!primary) return [];
    const primarySources = references(primary);
    const excluded = new Set(primarySources.map(source => source.sourceId));
    const topics = [...new Set(tokens(prompt))];
    function sourceCoverage(datasets) {
      const text = normalize(datasets.map(dataset => {
        const source = libraryData.sources[dataset.sourceId];
        return [source.title, ...source.columns].join(' ');
      }).join(' '));
      return topics.filter(term => text.includes(term));
    }
    const primaryCoverage = new Set(sourceCoverage(primarySources));
    const alternatives = ranked.slice(1).flatMap(record => {
      if (record.direction === primary.direction) return [];
      const datasets = references(record, excluded);
      if (!datasets.length) return [];
      const newCoverage = sourceCoverage(datasets).filter(term => !primaryCoverage.has(term)).length;
      if (!newCoverage && record.score < primary.score * .4) return [];
      return [{ name: record.direction, datasets, newCoverage, score: record.score }];
    }).toSorted((left, right) => right.newCoverage - left.newCoverage || right.score - left.score);
    const directions = [{ id: 'reference-0', name: primary.direction, datasets: primarySources }];
    const second = alternatives[0];
    if (second) directions.push({ id: 'reference-1', name: second.name, datasets: second.datasets });
    return directions;
  }

  function referenceMatches({title, subtitle}) {
    const subjects = title.split(/以及|和|与|\band\b|[、，,；;／/&]/iu)
      .map(name => datasetQuery({name}).anchors
        .filter(group => group.some(term => !referenceFormats.has(term))))
      .filter(anchors => anchors.length);
    const ranked = similar(`${title} ${subtitle}`).filter(record => {
      const titles = [record.heading, ...record.entries.flatMap(entry => [entry.title,
        ...entry.sources.map(source => source.title)])].map(compact).join(' ');
      return subjects.some(anchors => anchors.every(group => group.some(term => titles.includes(term))));
    });
    const seen = new Set();
    const results = [];
    for (const record of ranked) {
      if (record.score < ranked[0].score * .5) break;
      const key = `${record.app.id}/${record.directionId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({appId: record.app.id, directionIndex: record.directionId, name: record.direction});
      if (results.length === 5) break;
    }
    return results;
  }

  const catalogTerms = [
    {names: ['汽车维修', '机动车维修', '汽修', '车辆维修', '修车', '维修网点', '维修服务'],
      evidence: ['汽车维修', '机动车维修', '汽修', '车辆维修', '修车']},
    {names: ['儿童辅导', '校外培训', '辅导班', '少儿培训']},
    {names: ['垂钓点', '钓点', '钓鱼地点']},
    {names: ['充电站', '充电桩', '充电点位', '充电设施']},
    {names: ['水库档案', '水库信息', '水库名录', '水库工程名录']}
  ];
  const weakCatalogTerms = new Set([
    '机构', '企业', '服务', '名称', '单位', '相关', '清单', '明细', '记录', '情况', '信息', '名录',
    '订单', '名单', '资料', '对象', '研究', '核实', '待核实', '台账', '数据表', '全量', '基础', '目录', '汇总'
  ]);
  const referenceFormats = new Set(['地图', '编辑', '编辑器', '工作台', '看板', '导览', '导航', '应用', '库房', '名片']);
  const evidenceQualifiers = /预约|实时|收费|价格|可用|库存|评价|兼容|排队|开放|档期|检修|停业|备案|资质|授权|品牌|政策|许可|车型/g;
  const catalogUrl = id => `https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id=${encodeURIComponent(id)}`;
  const zhejiangCities = ['杭州', '宁波', '温州', '绍兴', '嘉兴', '湖州', '金华', '衢州', '台州', '丽水', '舟山'];
  const otherCities = ['北京', '天津', '上海', '重庆', '深圳', '广州', '苏州', '南京', '成都', '武汉', '厦门', '济南', '郑州', '合肥', '西安'];
  const cities = new Set([...zhejiangCities, ...otherCities]);
  const hangzhouDistricts = new Set(['上城区', '拱墅区', '西湖区', '滨江区', '萧山区', '余杭区', '临平区', '钱塘区', '富阳区', '临安区', '桐庐县', '淳安县', '建德']);
  const geography = [...new Set([
    '全国', ...zhejiangCities, ...Object.values(libraryData.sources).map(source => source.region),
    ...otherCities, ...hangzhouDistricts
  ].filter(Boolean).map(region => region.replace(/[市省]$/u, '')))];
  const findRegions = value => geography.filter(region => compact(value).includes(compact(region)));

  let memberIndex;
  function waitForMemberIndex() {
    if (typeof catalogMembers !== 'undefined') return memberIndex;
    return new Promise((resolve, reject) => {
      // Unblock the conversation while the single shared script request settles.
      const timeout = setTimeout(() => reject(new Error('公开目录载入超时')), 10000);
      memberIndex.then(resolve, reject).finally(() => clearTimeout(timeout));
    });
  }

  function loadMemberIndex() {
    if (memberIndex) return waitForMemberIndex();
    const indexMembers = () => Object.values(catalogMembers).flat().map(([id, name, region]) => ({
      id, name, region, normalized: compact(name)
    }));
    if (typeof catalogMembers !== 'undefined') {
      memberIndex = Promise.resolve(indexMembers());
      return memberIndex;
    }
    memberIndex = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'catalog-members.js';
      script.onload = () => {
        try {
          resolve(indexMembers());
        } catch {
          script.remove();
          reject(new Error('目录数据格式不正确'));
        }
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('公开目录载入失败'));
      };
      document.head.append(script);
    }).catch(error => {
      memberIndex = undefined;
      throw error;
    });
    return waitForMemberIndex();
  }

  let searchableTables;
  function loadSearchTables() {
    if (searchableTables) return searchableTables;
    const fieldsReady = typeof catalogFields !== 'undefined' ? Promise.resolve() : new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'catalog-fields.js';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('目录字段载入失败'));
      };
      document.head.append(script);
    });
    searchableTables = Promise.all([loadMemberIndex(), fieldsReady]).then(([members]) => {
      const samples = new Map(trustedTables().map(table => [table.id, table.columns]));
      return members.map(table => {
        const fields = [...new Set([...(samples.get(table.id) || []), ...(catalogFields[table.id] || [])])];
        return {...table, fields, terms: fields.map(compact)};
      });
    }).catch(error => {
      searchableTables = undefined;
      throw error;
    });
    return searchableTables;
  }

  async function searchCatalog(query) {
    const term = compact(query);
    if (!term) return [];
    const tables = await loadSearchTables();
    const hits = [];
    for (const table of tables) {
      const matchedFields = table.fields.filter((_, index) => table.terms[index].includes(term));
      if (!matchedFields.length && !table.normalized.includes(term)) continue;
      const score = table.normalized === term ? 0 : table.terms.includes(term) ? 1 : table.normalized.includes(term) ? 2 : 3;
      hits.push({table, matchedFields, score, url: catalogUrl(table.id)});
    }
    return hits.sort((a, b) => a.score - b.score);
  }

  function trustedTables() {
    const caseBySource = new Map();
    for (const action of libraryData.cases) {
      for (const id of [action.source, ...(action.context || [])]) {
        if (!caseBySource.has(id)) caseBySource.set(id, action.key);
      }
    }
    const tables = new Map();
    const insert = (source, columns) => {
      if (source.pending || !columns?.length || !source.rows?.length) return;
      const name = source.officialTitle || source.title;
      tables.set(source.id, {...source, name, columns, normalized: compact(name), caseKey: caseBySource.get(source.id)});
    };
    for (const source of Object.values(datasets)) insert(source, source.previewColumns);
    for (const source of Object.values(libraryData.sources)) insert(source, source.columns);
    return [...tables.values()];
  }

  function officialScope(table, required) {
    if (!required.length) return true;
    const city = (table.region || '').replace(/市$/u, '');
    const scope = compact(`${table.region || ''} ${table.name}`);
    return required.every(region => {
      if (region === '浙江') {
        return scope.includes('浙江') || table.region === '省级部门' || zhejiangCities.includes(city);
      }
      if (cities.has(region) && cities.has(city) && region !== city) return false;
      return scope.includes(compact(region));
    });
  }

  function datasetScope({name, region}, confirmed) {
    const requested = region?.trim().replace(/[市省]$/u, '') || '';
    const namedPlaces = findRegions(name);
    const declaredPlaces = findRegions(requested);
    if (!namedPlaces.length && !requested) return confirmed;
    const placeCity = place => hangzhouDistricts.has(place) ? '杭州' : cities.has(place) ? place : '';
    const namedCities = new Set(namedPlaces.map(placeCity).filter(Boolean));
    const declaredCities = declaredPlaces.map(placeCity).filter(Boolean);
    const namedDistricts = namedPlaces.filter(place => hangzhouDistricts.has(place));
    const declaredDistricts = declaredPlaces.filter(place => hangzhouDistricts.has(place));
    if (namedCities.size && declaredCities.some(city => !namedCities.has(city))) return null;
    if (namedDistricts.length && declaredDistricts.some(district => !namedDistricts.includes(district))) return null;
    // Prefer a specific branch's region within a confirmed comparison.
    const places = [...namedPlaces, ...declaredPlaces];
    const districts = places.filter(place => hangzhouDistricts.has(place));
    const comparedDistricts = confirmed.filter(place => hangzhouDistricts.has(place));
    const allowedCities = new Set(places.map(placeCity).filter(Boolean));
    const comparedCities = new Set(confirmed.map(placeCity).filter(Boolean));
    if (comparedCities.size && [...allowedCities].some(city => !comparedCities.has(city))) return null;
    if (comparedDistricts.length && districts.some(district => !comparedDistricts.includes(district))) return null;
    const retained = confirmed.filter(place => {
      const city = placeCity(place);
      if (city && allowedCities.size && !allowedCities.has(city)) return false;
      return !districts.length || !hangzhouDistricts.has(place) || districts.includes(place);
    });
    if (requested && !declaredPlaces.length) places.push(requested);
    return [...new Set([...retained, ...places])];
  }

  function fieldsFrom(columns, fields) {
    const found = fields.map(field => {
      const requested = compact(field);
      return columns.find(column => compact(column) === requested) ||
        columns.find(column => requested.length >= 2 && !weakCatalogTerms.has(requested) && compact(column).includes(requested));
    });
    return found.every(Boolean) && new Set(found).size === fields.length ? found : [];
  }

  function datasetQuery(dataset) {
    const name = compact(dataset.name);
    const qualifiers = dataset.name.match(evidenceQualifiers) || [];
    const isAnchor = term => term.length >= 2 && isSubstantive(term) && !weakCatalogTerms.has(term)
      && !qualifiers.includes(term) && !geography.includes(term.replace(/[市省]$/u, ''));
    const terms = [...new Set((dataset.terms || []).map(compact).filter(isAnchor))];
    const anchors = [];
    let remaining = normalize(dataset.name).replace(evidenceQualifiers, ' ');
    for (const group of catalogTerms) {
      const phrase = group.names.toSorted((a, b) => b.length - a.length).find(word => remaining.includes(word));
      if (!phrase) continue;
      anchors.push(group.evidence || group.names);
      remaining = remaining.replaceAll(phrase, ' ');
    }
    const parts = segmenter ? [...segmenter.segment(remaining)].map(part => part.segment) : remaining.split(/\s+/u);
    const words = new Set();
    let singleCharacterRun = '';
    for (const part of [...parts, '']) {
      if (/^\p{Script=Han}$/u.test(part)) {
        singleCharacterRun += part;
        continue;
      }
      if (isAnchor(singleCharacterRun)) words.add(singleCharacterRun);
      singleCharacterRun = '';
      const word = compact(part);
      if (isAnchor(word)) words.add(word);
    }
    for (const word of words) anchors.push([word]);
    return {name, qualifiers, anchors, terms};
  }

  function scoreTable(table, query, fields) {
    if (!query.anchors.length) return 0;
    const exact = query.name.length >= 2 && table.normalized.includes(query.name);
    const description = [table.normalized, ...fields.map(compact)].join(' ');
    if (!query.qualifiers.every(qualifier => description.includes(qualifier))) return 0;
    // Retrieval hints can rank candidates after the source establishes the dataset's actual subject.
    if (!exact && !query.anchors.every(group => group.some(term => description.includes(term)))) return 0;
    return 1 + Number(exact) * 20 + query.terms.reduce((score, term) =>
      score + (table.normalized.includes(term) ? Math.min(term.length, 8) : 0), 0);
  }

  function matchDataset(dataset, id, tables, members, regions) {
    const fields = [...new Set(dataset.fields)].slice(0, 3);
    const missing = {id, name: dataset.name, fields, sourceId: null, matchStatus: 'missing'};
    const scope = datasetScope(dataset, regions);
    if (!scope) return missing;
    const query = datasetQuery(dataset);
    let best;
    for (const table of tables) {
      if (!officialScope(table, scope)) continue;
      const preview = fieldsFrom(table.columns, fields);
      if (!preview.length) continue;
      const score = scoreTable(table, query, preview);
      if (score && score > (best?.score || 0)) best = {table, preview, score};
    }
    if (best) return {
      id, name: best.table.name, fields: best.preview, sourceId: best.table.id,
      provider: best.table.provider, region: best.table.region, caseKey: best.table.caseKey,
      catalogUrl: best.table.sourceUrl || catalogUrl(best.table.id), matchStatus: 'matched'
    };

    for (const table of members) {
      const score = scoreTable(table, query, []);
      if (score > (best?.score || 0) && officialScope(table, scope)) best = {table, score};
    }
    if (best) return {
      id, name: best.table.name, fields: [], sourceId: null, region: best.table.region,
      catalogUrl: catalogUrl(best.table.id), matchStatus: 'catalog'
    };
    return missing;
  }

  async function matchModels(models, {title, subtitle}) {
    const members = await loadMemberIndex();
    const tables = trustedTables();
    const regions = findRegions(`${title} ${subtitle}`);
    const startup = isStartupDirectory(`${title} ${subtitle}`);
    const startupSources = [
      /创业陪跑空间|创业空间|众创空间|孵化器|联合办公/u,
      /中小商贸流通企业公共服务机构|创业服务机构|产业创新服务综合体/u,
      /政府采购公告|项目招标公告|技术市场需求/u,
      /创业政策|政策文件/u
    ];
    function matchRequirement(dataset, id) {
      if (!startup) return matchDataset(dataset, id, tables, members, regions);
      const theme = startupSources.find(pattern => pattern.test(dataset.name));
      const relevant = table => theme?.test(table.name);
      return matchDataset(dataset, id, tables.filter(relevant), members.filter(relevant), regions);
    }
    return models.map((model, modelIndex) => ({
      id: `model-${modelIndex}`, name: model.name,
      datasets: model.datasets.map((dataset, index) =>
        matchRequirement(dataset, `dataset-${modelIndex}-${index}`))
    }));
  }

  function discoveryScope(request) {
    const places = findRegions([request.title, request.subtitle, request.idea].join(' '));
    const regions = places.filter(place => cities.has(place));
    const qualifiers = places.filter(place => !cities.has(place));
    return table => (!regions.length || regions.some(city => officialScope(table, [city])))
      && officialScope(table, qualifiers);
  }

  async function catalogVocabulary(request) {
    await loadMemberIndex();
    const inScope = discoveryScope(request);
    const topics = [];
    for (const topic of libraryData.topics) {
      const examples = [];
      for (const [, name, region] of catalogMembers[topic.id] || []) {
        if (inScope({name, region}) && !examples.includes(name)) examples.push(name);
        if (examples.length === 3) break;
      }
      if (examples.length) topics.push([topic.name, ...examples]);
    }
    return topics;
  }

  async function catalogCandidates(request, searchTerms) {
    const inScope = discoveryScope(request);
    const terms = [...new Set(searchTerms.filter(term => typeof term === 'string').map(compact))]
      .filter(term => term.length >= 2 && term.length <= 32 && !weakCatalogTerms.has(term)).slice(0, 16);
    const candidates = new Map();
    const tables = [...trustedTables(), ...await loadMemberIndex()];
    for (const term of terms) {
      let count = 0;
      for (const table of tables) {
        if (!table.normalized.includes(term) || !inScope(table)) continue;
        if (!candidates.has(table.id)) {
          const district = [...hangzhouDistricts].find(place => table.name.includes(place));
          const region = [table.region, district === '建德' ? '建德市' : district].filter(Boolean).join(' · ');
          candidates.set(table.id, {id: table.id, name: table.name, region,
            fields: (table.columns || []).slice(0, 12), provider: table.provider, caseKey: table.caseKey});
        }
        if (++count >= 4) break;
      }
    }
    return [...candidates.values()].slice(0, 44);
  }

  async function discoverFunctions(request, signal, modelRequest) {
    const vocabulary = await catalogVocabulary(request);
    const search = context => modelRequest('/api/discovery-search', {...request, vocabulary: vocabulary.map(([topic, example]) => [topic, example]),
      searchGuidance: '按用户目标和明确限制，从真实目录主题与表名示例中选择相关检索词，兼顾直接数据和可用于核对的上位来源。词应能出现在目录标题中。',
      ...context}, signal);
    const query = await search({});
    let proposed;
    try {
      proposed = await modelRequest('/api/idea-models', {title:request.title, subtitle:request.subtitle}, signal);
    } catch (error) {
      if (signal.aborted || error.name !== 'InvalidModelOutput') throw error;
      // The catalog classifier also receives the full idea and can work without model suggestions.
      proposed = {models: []};
    }
    const ideas = (Array.isArray(proposed.models) ? proposed.models : []).filter(model =>
      typeof model?.name === 'string' && Array.isArray(model.datasets));
    if (!Array.isArray(query.terms)) throw new Error('未收到目录检索词，请重试。');
    const terms = query.terms.filter(term => typeof term === 'string');
    let candidates = await catalogCandidates(request, terms);
    const classify = () => modelRequest('/api/discovery-classify', {...request, searchTerms: terms, ideas: ideas.map(model => model.name),
      groupingRule: '如果与 ideas 中某项属同一功能，使用该项原名并标注 ai 来源。补充由目录发现的新功能。',
      candidates: candidates.map(({name, region, fields, provider}, index) =>
        ({ref: index + 1, name, region, fields, provider}))}, signal);
    let result = await classify();
    const seen = new Set(candidates.map(table => table.id));
    async function expand(rawTerms) {
      const extra = (Array.isArray(rawTerms) ? rawTerms : []).filter(term =>
        typeof term === 'string' && term.trim() && !terms.includes(term)).slice(0, 6);
      if (!extra.length) return [];
      terms.push(...extra);
      return (await catalogCandidates(request, extra)).filter(table => !seen.has(table.id));
    }
    let more = await expand(result.extraTerms);
    const cited = resolveCategories(result.categories, candidates).some(group => group.datasets.some(table => table.catalogId));
    if (!more.length && !cited && vocabulary.length) {
      let retry;
      try {
        retry = await search({vocabulary, previousTerms: terms, unmetNeeds: ideas.map(model => model.name),
          refinement: '上一轮未引用目录。仅为仍相关的需求尝试不同的目录实体词，无合适来源可返回空列表。'});
      } catch (error) {
        // Keep an otherwise usable first classification when optional refinement is unavailable.
        if (signal.aborted || error.name === 'LoginRequired') throw error;
      }
      more = await expand(retry?.terms);
    }
    if (more.length) {
      candidates = [...candidates, ...more];
      result = await classify();
    }
    const categories = Array.isArray(result.categories) ? result.categories.slice() : [];
    for (const idea of ideas) {
      const existing = categories.find(category => category?.name === idea.name);
      if (existing) existing.origins = [...new Set([...(Array.isArray(existing.origins) ? existing.origins : []), 'ai'])];
      else categories.push({name:idea.name, origins:['ai'], datasets:idea.datasets});
    }
    const directions = resolveCategories(categories, candidates);
    if (!directions.length) throw new Error('没有可确认的功能分类，请重试或补充描述。');
    return directions;
  }

  function catalogDataset(table) {
    return {name: table.name, fields: table.fields.slice(0, 3), region: table.region,
      catalogId: table.id, sourceId: table.fields.length ? table.id : null, provider: table.provider,
      caseKey: table.caseKey, catalogUrl: catalogUrl(table.id), matchStatus: table.fields.length ? 'matched' : 'catalog'};
  }

  function resolveCategories(categories, candidates) {
    const groups = new Map();
    for (const category of Array.isArray(categories) ? categories.slice(0, 12) : []) {
      const name = typeof category?.name === 'string' && category.name.trim().slice(0, 60);
      if (!name || !Array.isArray(category.datasets)) continue;
      const group = groups.get(name) || {id: 'function-' + groups.size, name, origins: [], datasets: []};
      for (const requirement of category.datasets.slice(0, 4)) {
        if (!requirement || typeof requirement !== 'object') continue;
        const ref = Number(requirement.ref);
        const table = Number.isInteger(ref) && ref > 0 && candidates[ref - 1];
        let dataset;
        if (table) {
          dataset = catalogDataset(table);
        } else if (requirement.ref == null && typeof requirement.name === 'string' && requirement.name.trim()) {
          const fields = Array.isArray(requirement.fields) ? requirement.fields.filter(v => typeof v === 'string' && v.trim()).slice(0, 3) : [];
          if (fields.length) dataset = {name: requirement.name.trim(), fields, sourceId: null, matchStatus: 'missing'};
        }
        if (dataset && !group.datasets.some(d => d.name === dataset.name)) {
          dataset.id = group.id + '-' + group.datasets.length;
          group.datasets.push(dataset);
        }
      }
      if (!group.datasets.length) continue;
      if (category.origins?.includes('catalog') && group.datasets.some(d => d.catalogId) && !group.origins.includes('catalog')) group.origins.push('catalog');
      if ((!group.origins.length || category.origins?.includes('ai')) && !group.origins.includes('ai')) group.origins.push('ai');
      groups.set(name, group);
    }
    return [...groups.values()];
  }

  function unmatchedDirections(prompt, topic) {
    let direction, dataset, fields, verification;
    if (/路线|路径|沿途|行程/u.test(prompt)) {
      direction = '梳理出行路线';
      dataset = '路线候选';
      fields = ['起点', '终点', '距离'];
      verification = ['路段核验', '路段名称', '通行条件', '核验时间'];
    } else if (/选址|点位|观测点|适合|哪里|候选地点/u.test(prompt)) {
      direction = '整理候选点位';
      dataset = '点位候选';
      fields = ['点位名称', '位置', '使用条件'];
      verification = ['点位核验', '点位名称', '核验条件', '核验时间'];
    } else if (/监测|观测|磨损|时序|产量|湿度/u.test(prompt)) {
      direction = '整理观测数据';
      dataset = '观测记录';
      fields = ['观测对象', '观测时间', '观测值'];
      verification = ['观测指标定义', '指标名称', '计量单位', '测量方法'];
    } else if (/预测|估算|需求量/u.test(prompt)) {
      direction = '明确预测目标';
      dataset = '历史样本与预测目标';
      fields = ['统计对象', '统计周期', '实际值'];
      verification = ['样本可用性', '数据来源', '覆盖周期', '缺失情况'];
    } else {
      direction = '梳理研究对象';
      dataset = /^[\p{Script=Han}]{3,12}$/u.test(topic) ? topic + '资料清单' : '研究对象清单';
      fields = ['对象名称', '使用场景', '资料来源'];
      verification = ['待核实资料', '待验证问题', '核实来源', '记录时间'];
    }
    return [
      { id: 'subject', name: direction, datasets: [{ id: 'subject-list', name: dataset, fields, sourceId: null }] },
      { id: 'gaps', name: '补齐关键数据', datasets: [{
        id: 'needed-data', name: verification[0], fields: verification.slice(1), sourceId: null
      }] }
    ];
  }

  function repairConstraints(brief, title = '') {
    const regions = findRegions(`${title} ${brief}`).filter(region => region !== '全国');
    const districts = regions.filter(region => hangzhouDistricts.has(region));
    const mainRegions = regions.filter(region => !hangzhouDistricts.has(region));
    const area = mainRegions.length === 1 && mainRegions[0] === '杭州' && districts.length === 1
      ? `杭州${districts[0]}` : regions.join('、');
    const region = districts.length === 1 && mainRegions.every(place => place === '杭州')
      ? districts[0] : (regions.length === 1 ? regions[0] : '');
    const clauses = brief.split(/[，,。；;!?！？]/u).map(clause => clause.trim());
    const authorization = clauses.find(clause => clause.includes('授权')) || (title.includes('授权') ? title : '');
    const onlyAuthorized = /(?:只|仅)(?:查找|查询|查看|查|看|核对|核验|收录|展示|限于|限).{0,32}授权/u.test(authorization);
    let brand = authorization.split(/(?:品牌)?授权/u)[0]
      .split(/查找|查询|查看|核对|核验|筛选|确认|只看|仅限|查/u).at(-1).trim();
    for (const place of regions) brand = brand.replaceAll(`${place}市`, '').replaceAll(place, '');
    brand = brand.replace(/^(?:只|仅|在|的|针对|面向|官方|有)+\s*/u, '')
      .replace(/(?:(?:\b4\s*s\s*店?|门店|网点|经销商|品牌|官方|厂家|的)\s*)+$/iu, '').trim();
    if (!/^[\p{L}\p{N}][\p{L}\p{N}\s·-]{1,17}$/u.test(brand) ||
      /(?:维修|汽修|服务|网点|名单|渠道|和|与|以及|\b4\s*s\b)/iu.test(brand)) brand = '';
    const noBooking = /(?:不(?:做|需要|要|用|提供|支持|包含|含|考虑|纳入)|无[需须]|排除)\s*预约|预约(?:功能)?(?:不要|不做)/u.test(brief);
    return {area, region, authorization, brand, onlyAuthorized, noBooking};
  }

  function isStartupDirectory(text) {
    return /(?:\bopc\b|一人公司|独立创业者)/iu.test(text) && /集合|聚合|导航|社区|社群|资源|目录/u.test(text)
      && !/工业|协议|服务器|自动化通信|opc[ -]?(?:ua|da)\b/iu.test(text);
  }

  function localModels({title, subtitle = ''}) {
    const name = title.normalize('NFKC');
    const brief = `${name} ${subtitle.normalize('NFKC')}`;
    if (dealership.test(brief)) {
      if (sitingIntent.test(name) || (!repairIntent.test(brief) && (sitingIntent.test(brief) || locationIntent.test(brief)))) {
        return [
          {name: '门店选址', datasets: [
            {name: '汽车销售企业名录', fields: ['企业名称', '经营地址'], terms: ['汽车销售', '汽车经销']},
            {name: '商业地块与候选地址', fields: ['地块编号', '所在区域', '用地性质'], terms: ['商业地块', '用地性质']}
          ]},
          {name: '开店政策', datasets: [
            {name: '汽车经销备案政策', fields: ['政策名称', '适用地区', '生效日期'], terms: ['汽车经销', '备案政策']}
          ]}
        ];
      }
      if (repairIntent.test(brief)) {
        const constraints = repairConstraints(subtitle, title);
        const scope = constraints.region ? {region: constraints.region} : {};
        const {brand} = constraints;
        const authorization = {
          name: brand ? `${brand} 4S 店品牌授权名录` : '4S 店品牌授权名录',
          fields: ['门店名称', '授权品牌', '授权有效期'], terms: brand ? [brand, '品牌授权'] : ['4S 店', '品牌授权'], ...scope
        };
        const datasets = constraints.onlyAuthorized ? [authorization] : [
          {name: '汽车维修企业名录', fields: ['企业名称', '企业地址'], terms: ['汽车维修', '机动车维修'], ...scope},
          authorization
        ];
        const models = [{name: '维修网点', datasets}];
        if (!constraints.noBooking && !constraints.onlyAuthorized) models.push({name: '维修预约', datasets: [
          {name: '维修预约记录', fields: ['网点编号', '预约时段', '服务项目'], terms: ['汽车维修', '维修预约'], ...scope}
        ]});
        return models;
      }
    }

    if (isStartupDirectory(brief)) {
      return [
        {name: '寻找创业空间', datasets: [
          {name: '创业陪跑空间', fields: ['空间名称', '地址', '运营单位'], terms: ['创业陪跑空间']},
          {name: '创业空间入驻条件', fields: ['空间名称', '入驻费用', '可用工位'], terms: ['创业空间入驻']}
        ]},
        {name: '查找服务伙伴', datasets: [
          {name: '中小商贸流通企业公共服务机构', fields: ['机构名称', '服务类别', '地址'], terms: ['商贸流通', '公共服务机构']}
        ]},
        {name: '对接业务需求', datasets: [
          {name: '一人公司合作需求', fields: ['交付内容', '承接条件', '截止日期'], terms: ['一人公司合作需求']},
          {name: '创业者服务能力档案', fields: ['服务领域', '可交付成果', '可承接档期'], terms: ['创业者服务能力']}
        ]}
      ];
    }

    const asRequirement = ({name, fields}) => {
      const terms = [...new Set(tokens(name))].slice(0, 4);
      return {name, fields, terms: terms.length ? terms : [name]};
    };
    const pattern = planningPatterns.find(item => item.applies(brief));
    if (pattern) {
      const datasets = [asRequirement({name: pattern.dataset, fields: pattern.fields})];
      if (pattern.supplement?.when.test(brief)) datasets.push(asRequirement(pattern.supplement));
      return [{name: pattern.topic, datasets}];
    }
    if (/水库/u.test(brief)) return [{name:'查阅水库档案', datasets:[
      {name:'水库信息', fields:['水库名称', '工程类型'], terms:['水库']}
    ]}];
    return unmatchedDirections(brief, name).filter(direction =>
      direction.id !== 'gaps' && direction.name !== '梳理研究对象').map(direction => ({
      name: direction.name, datasets: direction.datasets.map(asRequirement)
    }));
  }

  function appBrief(input, chinese) {
    if (chinese) {
      return input
        .replace(/^(?:我)?(?:想知道|想了解|想(?:要)?|要|希望|打算|请(?:你)?|帮我)\s*/u, '')
        .replace(/^(?:请(?:你)?\s*)?帮我\s*/u, '')
        .replace(/^(?:怎么样|怎么|怎样|如何)(?:才能|去)?\s*/u, '')
        .replace(/(?:[，,。；;！？!?]\s*)?(?:请)?(?:帮我)?(?:搜(?:索)?|查(?:询)?|找|看看|想|整理)一下(?:吧|呀)?[。！？!?\s]*$/u, '')
        .replace(/[。！？!?；;]+\s*(?=\S)/gu, '，')
        .replace(/[，,。；;！？!?\s]+$/u, '');
    }
    return input
      .replace(/^(?:(?:I (?:want|would like|need) to|I'd like to|can you|could you|please|help me)\s+)+/iu, '')
      .replace(/(?:[,.!?;]\s*)?(?:please )?(?:(?:help me )?(?:search|look it up|find out))(?: for me)?[.?!\s]*$/iu, '')
      .replace(/[.!?;\s]+$/u, '');
  }

  function chineseAppJob(brief) {
    const build = '(?:做|搭建|建立|设计|开发|创建|制作)(?:一?[个款套])?';
    const shell = '(?:应用|APP|小程序|工具|平台)';
    const withPurpose = brief.match(new RegExp(
      `^(?:${build}\\s*)?给([^，,。]{1,16}?)(?:使用|用)的${shell}[，,]?\\s*(?:可以|能够|能|用来|用于)\\s*(.+)$`, 'iu'));
    const forAudience = brief.match(new RegExp(`^给([^，,。]{1,16}?)${build}\\s*(.+)$`, 'iu'));
    const audience = withPurpose?.[1] ?? forAudience?.[1];
    const goal = withPurpose?.[2] ?? forAudience?.[2];
    if (!goal) return null;

    const [main, ...rest] = goal.split(/[，,；;]/u).map(clause => clause.trim()).filter(Boolean);
    const mixedSpacing = text => text.replace(/(?<=\p{Script=Han})(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=\p{Script=Han})/gu, ' ');
    const audienceDescription = content => mixedSpacing(['帮助' + audience + content, ...rest].join('，'));
    const explain = main?.match(/^把(.+?)(?:讲清楚|解释清楚|说明白|讲明白)$/u);
    if (explain) {
      return { name: explain[1].replace(/的(?=\p{L})/u, '') + '解读助手', description: audienceDescription('理解' + explain[1]) };
    }
    const action = main?.match(new RegExp(
      `^(整理|追踪|比较|规划|查询|监测|分析|预测|展示)\\s*(.+?)(?:的(${shell}))?$`, 'iu'));
    if (action) {
      return { name: mixedSpacing(action[2] + action[1] + (action[3] || '助手')), description: audienceDescription(action[1] + action[2]) };
    }
    return null;
  }

  function appDescription(content, chinese) {
    const body = content.replace(/[。，,.!?；;\s]+$/u, '');
    if (body.length <= 159) return body + (chinese ? '。' : '.');

    const separator = chinese ? '，' : ', ';
    const clauses = body.split(/[，,；;]/u).map(clause => clause.trim()).filter(Boolean);
    const constraint = /^(?:(?:我(?:们)?|请|并|还|please\b|we\b)\s*)*(?:但|必须|只(?:要|接受|看|限|用|考虑|纳入)|仅(?:限|看|使用|考虑)|不(?:要|含|超过|依赖)|排除|预算|至少|最多|优先|only\b|must\b|exclude\b|at least\b|no more than\b)/iu;
    const trailing = [];
    for (const clause of clauses.slice(1)) {
      if (constraint.test(clause) && [...trailing, clause].join(separator).length <= 96) trailing.push(clause);
    }
    const occupied = trailing.length ? trailing.join(separator).length + separator.length : 0;
    const limit = 159 - occupied;
    const lead = [];
    for (const clause of clauses) {
      if (trailing.includes(clause)) continue;
      if ([...lead, clause].join(separator).length > limit) break;
      lead.push(clause);
    }
    if (!lead.length) {
      const first = clauses[0] || body;
      const words = segmenter ? Array.from(segmenter.segment(first)) : [];
      const boundary = words.filter(word => word.isWordLike && word.index + word.segment.length <= limit)
        .at(-1);
      lead.push(first.slice(0, boundary ? boundary.index + boundary.segment.length : limit)
        .replace(/[\uD800-\uDBFF]$/u, '').trimEnd());
    }
    return [...lead, ...trailing].join(separator) + (chinese ? '。' : '.');
  }

  function appNameFallback(brief, chinese, { topic, matches }) {
    const literal = name => typeof name === 'string' && name.length > 1 && name.length <= 30
      && compact(brief).includes(compact(name))
      && !/[?？。！!，,；;]|哪些|哪里|怎么|如何|需要|帮我|\b(?:how|where|what|which)\b/iu.test(name);
    const reference = (Array.isArray(matches) ? matches : []).find(match => literal(match?.name));
    if (reference) return reference.name;
    if (literal(topic) && /(?:平台|工具|地图|助手|指南|导航|社区|图谱|\b(?:app|map|tool|tracker|finder))$/iu.test(topic)) return topic;

    if (chinese) {
      const clean = brief.replace(/^(?:(?:做|搞|搭建|建立|设计|开发|创建|制作)(?:一?[个款套])?|(?:研究|查询|搜索|查找|了解|整理|找|看))\s*/u, '');
      const decision = clean.match(/^(?:用|根据|基于).+?(预测|监测|估算)([^，,。]+)$/u);
      if (decision) return decision[2] + decision[1];
      const route = clean.match(/^给.{1,12}?规划([^，,。]+?)(?:的[^，,。]+)?$/u);
      if (route) return route[1] + '规划';
      const subject = clean
        .replace(/^给.{1,12}?(?:找|查)(?=[\p{L}\p{N}])/u, '')
        .replace(/^(?:哪里|哪儿)(?:能|可以|适合|有)?\s*/u, '')
        .replace(/^(修理|维修|修复|保养)(?:我的|我们的)?([^，,。]+)$/u, '$2$1')
        .replace(/^(\S{1,12}?)(?:哪里|哪儿|有哪些?)(?:适合|可以|能|有)?(?=\p{L})/u, '$1')
        .replace(/^(?:怎么样|怎么|怎样|如何|有没有|有哪些?)\s*/u, '')
        .split(/[，,。；;]|(?=需要|有哪些|可以|用来|用于|能够|能不能|是否|(?:想|主要)解决)/u)[0]
        .replace(/(?:的|吗|吧|呢|呀)$/u, '').trim();
      if (!subject) return '数据探索工具';
      if (/(?:平台|工具|助手|导航|指南|站|社区|图谱|分析|监测|预测|查找|选址|管理|地图|推荐|系统|APP|小程序)$/iu.test(subject)) {
        return subject;
      }
      return subject.replace(/和(?=\p{L})/u, '与') + (/点位|观测点|地点|路线|保护区|哪里|哪儿/u.test(brief) ? '地图' : '助手');
    }

    const base = brief
      .replace(/^(?:(?:build|create|make|develop|design)\s+)?(?:an?\s+)?(?:(?:app|tool|map|platform|dashboard)\s+(?:for|to|of)\s+)?/iu, '')
      .replace(/^(?:find|locate|discover|track|compare|estimate|monitor|show)\s+/iu, '');
    const words = (base.split(/[,;.!?]|\s+(?:that|which|so (?:I|we)|near|around|for|to|with|on|in|during)\s+/iu)[0]
      .match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) || []).slice(0, 5);
    const title = words.map(word => word.replace(/(^|-)\p{L}/gu, letter => letter.toUpperCase())).join(' ');
    if (!title) return 'Data Explorer';
    if (/\b(?:app|tool|map|finder|tracker|planner|dashboard|atlas|platform)$/iu.test(title)) return title;
    const ending = /\bmap\b/iu.test(brief) ? 'Map' : /\b(?:track|monitor)\b/iu.test(brief) ? 'Tracker'
      : /\b(?:find|locate|discover)\b/iu.test(brief) ? 'Finder' : 'Explorer';
    return title + ' ' + ending;
  }

  function suggestApp(input, context = {}) {
    const prompt = typeof input === 'string' ? input.normalize('NFC').replace(/\s+/gu, ' ').trim() : '';
    if (!/[\p{L}\p{N}]/u.test(prompt)) {
      return { name: '数据探索工具', description: '整理要探索的对象、需求和资料。' };
    }
    const chinese = /\p{Script=Han}/u.test(prompt);
    const brief = appBrief(prompt, chinese) || prompt;
    const normalized = brief.normalize('NFKC');
    const has = pattern => pattern.test(normalized);
    let name, shortDescription;

    if (has(dealership) && has(repairIntent) && !has(sitingIntent)) {
      name = chinese ? '4S 店维修服务平台' : '4S Dealership Repair Finder';
      if (chinese) {
        const {area, authorization, brand, onlyAuthorized, noBooking} = repairConstraints(brief);
        const target = `${area ? `${area}的` : ''}${brand} 4S 店`;
        const summary = [onlyAuthorized ? `只核对${target}品牌授权` : `帮车主查找${target}的维修服务`];
        if (authorization && !onlyAuthorized) summary.push('核对品牌授权');
        if (noBooking) summary.push('不需要预约');
        shortDescription = summary.join('，');
      } else {
        shortDescription = 'Find repair services at 4S dealerships.';
      }
    } else if (has(/\b4\s*s\s*(?:店|dealership)/iu)) {
      const siting = has(sitingIntent) || has(locationIntent);
      name = chinese ? (siting ? '4S 店选址平台' : '4S 店开店助手') : (siting ? '4S Dealership Site Finder' : '4S Dealership Planner');
      if (has(/^(?:做(?:一?个)?\s*)?4\s*s\s*店需要哪些政策(?:以及|和|、)哪些选址$/iu)) {
        shortDescription = '查找开设 4S 店的相关政策和候选地点。';
      }
    } else if (has(/儿童辅导|儿童培训|(?:儿童|孩子|少儿|小学生).{0,12}(?:辅导|培训|补习|兴趣班)|辅导班|\b(?:children'?s tutoring|kids'? tutoring|tutoring (?:centers|centres))\b/iu)) {
      name = chinese ? '儿童辅导平台' : 'Tutoring Finder';
      if (has(/^儿童辅导(?:平台)?$/u)) shortDescription = '查找儿童辅导机构。';
    } else if (has(/\bOPC\b/iu) && has(/^OPC$|社区|社群|\bcommunity\b/iu)) {
      name = chinese ? 'OPC 社区' : 'OPC Community';
      if (has(/^OPC\s*社区$/iu)) shortDescription = '探索面向 OPC 的社区服务。';
    } else if (has(/钓鱼|钓点|垂钓|夜钓|\bfishing\b/iu)) {
      name = chinese ? (has(/夜钓/u) ? '夜钓地图' : '附近钓点地图') : 'Fishing Spots Map';
      if (has(/^(?:钓鱼|垂钓)$/u)) shortDescription = '查找附近的垂钓点。';
      if (has(/^夜钓$/u)) shortDescription = '查找附近可夜间垂钓的点位。';
    } else if (has(/露营|营地|\bcamping\b/iu)) {
      name = chinese ? (has(/电车|充电|快充|补能/u) ? '电车露营助手' : '自驾露营助手') : 'Camping Planner';
    } else if (has(/策展|会展|展会|\bexhibition\b/iu)) {
      name = chinese ? (has(/工业|制造/u) ? '工业策展人' : '会展策展助手') : 'Exhibition Planner';
    } else if (has(/水库|\breservoirs?\b/iu)) {
      name = chinese ? (has(/流域|水位|水情/u) ? '水库与流域观测' : '水库档案助手') : 'Reservoir Atlas';
    } else {
      const job = chinese ? chineseAppJob(brief) : null;
      name = job?.name || appNameFallback(brief, chinese, context || {});
      shortDescription = job?.description;
    }

    if (!shortDescription) {
      const content = chinese
        ? brief.replace(/^(?:做(?:一?[个款套])?|搭建|创建|开发)\s*/u, '设计')
          .replace(/^查一下/u, '查询').replace(/^([\p{Script=Han}]{2,8})有哪些([^，。]+)$/u, '查找$1的$2')
        : brief.charAt(0).toUpperCase() + brief.slice(1);
      shortDescription = content || (chinese ? '整理要探索的对象、需求和资料。' : 'Explore the subject, requirements, and available data.');
    }
    return {
      name: name.slice(0, 48).replace(/[\uD800-\uDBFF]$/u, '').trimEnd(),
      description: appDescription(shortDescription, chinese)
    };
  }

  function plan(input) {
    const prompt = typeof input === 'string' ? input.trim() : '';
    if (!prompt || prompt.length > 600) throw new RangeError('请输入 1–600 字的想法');
    const title = prompt.replace(/^(我想(?:要|知道)?|我要|请帮我|帮我)(?:做一个|做个|设计一个|设计)?/, '').trim();
    const pattern = planningPatterns.find(pattern => pattern.applies(prompt));
    const firstClause = (title || prompt).split(/[。！？!?，,；;\n]/u)[0];
    const topic = pattern?.topic || Array.from(firstClause).slice(0, 36).join('').trim() || '新的数据探索';
    const ranked = similar(prompt);
    if (!ranked.length) return { prompt, topic, directions: unmatchedDirections(prompt, topic), matches: [] };
    const candidates = ranked.filter(record => record.score >= ranked[0].score * .5);
    const matches = [];
    const seenApps = new Set();
    const directions = relatedDirections(ranked, prompt);
    for (const record of candidates) {
      if (seenApps.has(record.app.id)) continue;
      const sources = references(record);
      matches.push({
        appId: record.app.id, name: record.app.name, topic: record.app.topic,
        directionId: record.directionId, direction: record.direction,
        href: `#app/${encodeURIComponent(record.app.id)}/${record.directionId}`,
        caseKey: sources[0].caseKey, matchedTerms: record.matchedTerms
      });
      seenApps.add(record.app.id);
      if (matches.length === 3) break;
    }
    const leadCase = matches[0]?.caseKey;
    const requirement = leadCase ? referenceCatalog().requirements[leadCase]?.[0] : null;
    const gaps = [{
      id: 'needed-data', name: pattern?.dataset || requirement?.name || '待核实资料',
      fields: (pattern?.fields || requirement?.fields || ['待验证问题', '核实来源', '记录时间']).slice(0, 3),
      sourceId: null
    }];
    const supplement = pattern?.supplement;
    if (supplement?.when.test(prompt)) gaps.push({
      id: 'additional-data', name: supplement.name, fields: [...supplement.fields], sourceId: null
    });
    directions.push({
      id: 'gaps', name: '补齐关键数据',
      datasets: gaps
    });
    return { prompt, topic, directions, matches };
  }

  return {searchCatalog, discoverFunctions, catalogVocabulary, catalogCandidates, resolveCategories, isStartupDirectory, plan, suggestApp, referenceMatches, localModels, matchModels};
})();
