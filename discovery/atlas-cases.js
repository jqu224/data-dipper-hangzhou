'use strict';

const atlasCaseStore = (() => {
  const hosted = typeof atlasSeed !== 'undefined';
  const endpoint = 'https://zion-app.functorz.com/zero/RZJyj4e9Vdl/api/graphql-v2';
  const actions = new Map(hosted ? [] : libraryData.cases.map(action => [action.key, action]));
  const sources = hosted ? Object.create(null) : libraryData.sources;
  const datasetSchemas = hosted ? atlasSeed.datasetSchemas : Object.fromEntries(Object.values(datasets).map(dataset => [dataset.id, dataset]));
  const originalDatasets = hosted ? null : {...datasets};
  const loaded = new Map(productCatalog.apps.map(app => [app.id, app]));
  const caseRows = new Map();
  const requests = new Map();
  const legacy = hosted ? atlasSeed.legacy : Object.fromEntries(Object.entries(examples).map(([id, example]) => [id, {
    name: example.name, route: '#' + id + '/0/' + example.groups[0].sources[0][0]
  }]));
  const asSummary = app => ({...app, actionKeys: app.directions.flatMap(([, keys]) => keys)});
  let index = hosted ? null : productCatalog.apps.map(asSummary);
  let search = null;
  let ideaIndex = null;

  function install(row) {
    const {case_key: key, payload} = row;
    if (payload?.schema_version !== 1 || payload.app?.id !== key || !payload.app.directions?.length ||
      !payload.actions || !payload.sources || !payload.labels || !payload.models || !payload.requirements ||
      (Object.hasOwn(legacy, key) && (!payload.example || !payload.example_datasets))) {
      throw new Error('Invalid atlas case payload');
    }
    for (const [id, action] of Object.entries(payload.actions)) actions.set(id, action);
    Object.assign(sources, payload.sources);
    Object.assign(productCatalog.labels, payload.labels);
    Object.assign(productCatalog.models, payload.models);
    Object.assign(productCatalog.requirements, payload.requirements);
    if (payload.example) {
      examples[key] = payload.example;
      Object.assign(datasets, payload.example_datasets);
    }
    loaded.set(key, payload.app);
    caseRows.set(key, {...atlasCaseRow(payload), ...row});
    return payload.app;
  }

  function readCase(key) {
    if (hosted) return caseRows.get(key);
    const app = loaded.get(key);
    if (!app) return undefined;
    return atlasCaseRow(atlasCasePayload(app, productCatalog, actions, sources, examples, originalDatasets));
  }

  async function query(query, variables) {
    const options = {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query, variables}), signal: AbortSignal.timeout(12000)
    };
    let response = await fetch(endpoint, options);
    if (response.status === 429) {
      const serverDelay = Number(response.headers.get('Retry-After')) * 1000;
      await new Promise(resolve => setTimeout(resolve, Math.max(1500, Math.min(5000, serverDelay || 0))));
      response = await fetch(endpoint, options);
    }
    if (!response.ok) throw new Error('Atlas request failed');
    const result = await response.json();
    if (result.errors?.length || !Array.isArray(result.data?.atlas_case)) throw new Error('Invalid atlas response');
    return result.data.atlas_case;
  }

  function once(key, run) {
    if (!requests.has(key)) requests.set(key, run().finally(() => requests.delete(key)));
    return requests.get(key);
  }

  async function pages(operation, fields) {
    const limit = 250;
    const statement = `query ${operation}($offset:Int!){atlas_case(limit:${limit},offset:$offset,order_by:{sort_order:asc}){${fields}}}`;
    const rows = [];
    for (let offset = 0;; offset += limit) {
      const batch = await query(statement, {offset});
      rows.push(...batch);
      if (batch.length < limit) return rows;
    }
  }

  function loadIndex() {
    if (index) return Promise.resolve(index);
    return once('index', async () => {
      const rows = await pages('AtlasCaseIndex', 'case_key title topic sort_order tags action_keys');
      if (!rows.length || rows.some(row => !row.case_key || !row.title || !row.topic || !Array.isArray(row.tags) || !Array.isArray(row.action_keys))) {
        throw new Error('Invalid atlas case index');
      }
      index = rows.map(row => ({id: row.case_key, name: row.title, number: Number(row.sort_order),
        topic: row.topic, tags: row.tags, actionKeys: row.action_keys}));
      return index;
    });
  }

  function loadCase(key) {
    return once('case:' + key, async () => {
      const rows = await query('query AtlasCaseDetails($caseKey:String!){atlas_case(limit:1,where:{_eq:{text_operand:{left_operand:{column:case_key},right_operand:{literal:$caseKey}}}}){case_key title topic sort_order tags action_keys payload}}', {caseKey:key});
      if (!rows.length) return null;
      if (rows[0].case_key !== key) throw new Error('Atlas case key mismatch');
      return install(rows[0]);
    });
  }

  function loadSearch() {
    if (search) return Promise.resolve(search);
    return once('search', async () => {
      const rows = await pages('AtlasCaseSearch', 'case_key search_records');
      if (!rows.length || rows.some(row => !Array.isArray(row.search_records))) throw new Error('Invalid atlas search index');
      search = rows.flatMap(row => row.search_records);
      return search;
    });
  }

  function loadIdeaIndex() {
    if (ideaIndex) return Promise.resolve(ideaIndex);
    return once('idea-index', async () => {
      const rows = await pages('AtlasCaseIdeaIndex', 'case_key title topic sort_order idea_index');
      if (!rows.length || rows.some(row => !Array.isArray(row.idea_index?.directions) || !row.idea_index.requirements)) {
        throw new Error('Invalid idea reference index');
      }
      ideaIndex = {
        apps: rows.map(row => ({id: row.case_key, name: row.title, number: Number(row.sort_order),
          topic: row.topic, directions: row.idea_index.directions})),
        requirements: Object.assign(Object.create(null), ...rows.map(row => row.idea_index.requirements))
      };
      return ideaIndex;
    });
  }

  if (hosted) atlasSeed.rows.forEach(install);

  return {
    hosted, actions, sources, datasetSchemas, legacy, loadIndex, loadCase, loadSearch, loadIdeaIndex, readCase,
    app: key => loaded.get(key), index: () => index,
    summaries: () => index || [...loaded.values()].map(asSummary),
    search: () => search, ideaIndex: () => ideaIndex
  };
})();
