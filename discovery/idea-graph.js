'use strict';

window.ideaGraph = (() => {
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function list(className) {
    const node = element('ul', className);
    node.setAttribute('role', 'list');
    return node;
  }

  const officialCatalog = id => 'https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id=' + encodeURIComponent(id);

  function sourceLink(href, text) {
    const node = element('a', 'idea-graph-source-link', text + ' ↗');
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    node.setAttribute('aria-label', text + '（在新标签页打开）');
    return node;
  }

  function datasetLabel(dataset, origin, state) {
    const label = element('span', 'idea-graph-dataset-label');
    const tags = element('span', 'idea-graph-tags');
    const manual = dataset.addedFromCatalog || dataset.kind === 'model';
    const recommendation = manual ? dataset.recommendation : origin;
    if (manual) tags.append(element('span', 'idea-graph-origin', '人工添加'));
    if (!dataset.externalSource && ['glm', 'local'].includes(recommendation)) {
      tags.append(element('span', 'idea-graph-origin', recommendation === 'glm' ? 'AI 推荐' : '本地建议'));
    }
    tags.append(element('span', 'idea-graph-status', state));
    const region = dataset.region || dataset.externalSource?.scope;
    if (region) tags.append(element('span', 'idea-graph-status', region));
    label.append(element('span', 'idea-graph-dataset-name', dataset.name), tags);
    return label;
  }

  function renderDataset(dataset, open, origin) {
    const item = element('li', 'idea-graph-dataset');
    if (dataset.kind === 'model') {
      item.dataset.pending = 'true';
      const label = element('p', 'idea-graph-summary idea-graph-model');
      label.append(datasetLabel(dataset, origin, '待匹配'));
      item.append(label);
      return item;
    }
    const details = element('details', 'idea-graph-disclosure');
    const summary = element('summary', 'idea-graph-summary');
    const source = dataset.sourceId && Object.hasOwn(libraryData.sources, dataset.sourceId)
      ? libraryData.sources[dataset.sourceId]
      : null;
    const external = dataset.externalSource;
    const hasCase = source && libraryData.cases.some(entry =>
      entry.key === dataset.caseKey && (entry.source === dataset.sourceId || entry.context?.includes(dataset.sourceId)));

    const matched = Boolean(source || external || dataset.matchStatus === 'matched');
    const catalogOnly = dataset.matchStatus === 'catalog';
    if (!catalogOnly && !matched && !dataset.verificationPending) item.dataset.pending = 'true';
    const state = catalogOnly ? '字段待核对' : matched ? '已匹配' : dataset.verificationPending ? '待验证' : '待匹配';
    summary.append(datasetLabel(dataset, origin, state));
    details.append(summary);
    details.open = open;

    const info = element('div', 'idea-graph-fields');
    if (!catalogOnly) {
      info.append(element('p', 'idea-graph-fields-label', dataset.addedFromCatalog ? (dataset.matchedFields?.length ? '命中字段' : '目录字段') : matched ? '预览字段' : '建议字段'));
      const fields = list('idea-graph-field-list');
      for (const field of dataset.matchedFields?.length ? dataset.matchedFields : dataset.fields) fields.append(element('li', '', field));
      info.append(fields);
    }
    const attribution = [source?.provider || dataset.provider, source?.region || dataset.region].filter(Boolean);
    if (attribution.length) info.append(element('p', 'idea-graph-source', attribution.join(' · ')));

    if (hasCase) {
      info.append(sourceLink('library.html#case/' + encodeURIComponent(dataset.caseKey), '查看目录证据'));
    } else if (dataset.catalogUrl?.startsWith('https://')) {
      info.append(sourceLink(dataset.catalogUrl, '查看原始目录'));
    } else if (source) {
      const url = source.sourceUrl?.startsWith('https://') ? source.sourceUrl : officialCatalog(dataset.sourceId);
      info.append(sourceLink(url, '查看原始目录'));
    }
    if (external?.url?.startsWith('https://')) {
      info.append(element('p', 'idea-graph-source', '探索范围 · ' + external.scope),
        element('p', 'idea-graph-source', external.detail), sourceLink(external.url, '查看公开来源 · ' + external.name));
    }
    details.append(info);
    item.append(details);
    return item;
  }

  function reference(match) {
    const app = productCatalog.apps.find(app => app.id === match.appId);
    const direction = app?.directions[match.directionIndex];
    if (!direction) return null;
    const [name, actions] = direction;
    const groups = productBrowser.graphGroups(app, match.directionIndex, actions);
    return {
      topic: name,
      directions: groups.map(group => ({
        name: group.name,
        datasets: group.sources.map(([key, label]) => {
          const table = datasets[key];
          const source = libraryData.sources[table.id];
          const action = source && libraryData.cases.find(entry => actions.includes(entry.key) &&
            (entry.source === source.id || entry.context?.includes(source.id)));
          return {
            name: label,
            fields: table.previewColumns,
            sourceId: source?.id ?? null,
            provider: table.pending ? undefined : table.provider,
            region: table.region,
            matchStatus: table.pending ? 'missing' : 'matched',
            caseKey: action?.key,
            catalogUrl: table.pending || !table.id ? undefined :
              table.sourceUrl?.startsWith('https://') ? table.sourceUrl : officialCatalog(table.id)
          };
        })
      }))
    };
  }

  function render(container, proposal, {reference = false, addTo} = {}) {
    if (!proposal) {
      container.replaceChildren();
      return;
    }
    const tree = element('div', 'idea-graph-tree');
    const labels = element('div', 'idea-graph-labels');
    labels.setAttribute('aria-hidden', 'true');
    labels.append(...[reference ? '软件功能' : '灵感', '数据分类', '数据集与字段'].map(label => element('span', '', label)));
    const body = element('div', 'idea-graph-body');
    body.append(element('p', 'idea-graph-root', proposal.app?.name ?? proposal.topic));
    const directions = list('idea-graph-directions');
    proposal.directions.forEach((direction, index) => {
      const branch = element('li', 'idea-graph-direction');
      branch.dataset.directionId = direction.id ?? String(index);
      const slot = index % 6;
      branch.style.setProperty('--idea-graph-edge', `var(--node-edge-${slot}, var(--violet))`);
      branch.style.setProperty('--idea-graph-fill', `var(--node-fill-${slot}, var(--accent))`);
      const datasets = list('idea-graph-datasets');
      datasets.append(...direction.datasets.map(dataset => renderDataset(dataset, reference, proposal.origin)));
      const heading = element('p', 'idea-graph-direction-label', direction.name);
      const manual = direction.origins?.includes('manual');
      if (manual || direction.renamed) heading.append(element('small', 'idea-category-origin', manual ? '人工输入' : '人工修改'));
      if (addTo) {
        const add = element('button', 'idea-text-button', '添加数据集');
        add.type = 'button';
        add.setAttribute('aria-label', '添加数据集至' + direction.name);
        add.addEventListener('click', () => addTo(direction, add));
        heading.append(add);
      }
      branch.append(heading);
      if (direction.datasets.length) branch.append(datasets);
      else branch.classList.add('idea-graph-empty-category');
      directions.append(branch);
    });
    body.append(directions);
    tree.append(labels, body);
    container.replaceChildren(tree);
  }

  return { reference, render };
})();
