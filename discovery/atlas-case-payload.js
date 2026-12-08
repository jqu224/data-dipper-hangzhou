'use strict';

function atlasCasePayload(app, catalog, libraryActions, librarySources, examples, datasets) {
  const actions = new Map();
  const labels = new Map();
  const models = new Map();
  const requirements = new Map();
  const sources = new Map();
  const actionKeys = new Set(app.directions.flatMap(([, keys]) => keys));
  const lookup = (entries, key, description) => {
    if (!Object.hasOwn(entries, key)) throw new Error(`${description} is missing ${key}`);
    return entries[key];
  };
  for (const key of actionKeys) {
    const action = libraryActions.get(key);
    if (!action) throw new Error(`Unknown action ${key} in ${app.id}`);
    actions.set(key, action);
    labels.set(key, lookup(catalog.labels, key, 'Action labels'));
    models.set(key, lookup(catalog.models, key, 'Action models'));
    if (Object.hasOwn(catalog.requirements, key)) requirements.set(key, catalog.requirements[key]);
    for (const id of [action.source, ...(action.context || [])]) {
      const source = lookup(librarySources, id, `Sources for action ${key}`);
      if (source.id !== id) throw new Error(`Source ID does not match its key: ${id}`);
      sources.set(id, source);
    }
  }

  const example = Object.hasOwn(examples, app.id) ? examples[app.id] : null;
  const exampleDatasets = new Map();
  for (const group of example?.groups || []) {
    for (const [alias] of group.sources) {
      const dataset = lookup(datasets, alias, `Datasets for built-in example ${app.id}`);
      exampleDatasets.set(alias, dataset);
      if (Object.hasOwn(librarySources, dataset.id)) sources.set(dataset.id, librarySources[dataset.id]);
    }
  }
  return {
    schema_version: 1,
    app,
    actions: Object.fromEntries(actions),
    labels: Object.fromEntries(labels),
    models: Object.fromEntries(models),
    requirements: Object.fromEntries(requirements),
    sources: Object.fromEntries(sources),
    example,
    example_datasets: Object.fromEntries(exampleDatasets),
  };
}

function atlasCaseRow(payload) {
  const {app} = payload;
  return {
    case_key: app.id,
    title: app.name,
    topic: app.topic,
    sort_order: app.number,
    tags: app.tags,
    action_keys: [...new Set(app.directions.flatMap(([, keys]) => keys))],
    payload,
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = {atlasCasePayload, atlasCaseRow};
