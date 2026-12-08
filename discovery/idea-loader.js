'use strict';

(() => {
  const idea = document.getElementById('idea');
  const workbench = idea.querySelector('.idea-workbench');
  const loading = idea.querySelector('#idea-loading');
  const status = loading.querySelector('[role="status"]');
  const retry = loading.querySelector('button');
  const assets = new Map();
  const active = () => location.hash.slice(1).split('/')[0] === 'idea';
  let pending = null;

  function load(file) {
    if (!assets.has(file)) {
      const stylesheet = file.split('?')[0].endsWith('.css');
      const asset = document.createElement(stylesheet ? 'link' : 'script');
      if (stylesheet) {
        asset.rel = 'stylesheet';
        asset.href = file;
      } else {
        asset.src = file;
      }
      assets.set(file, new Promise((resolve, reject) => {
        asset.onload = resolve;
        asset.onerror = () => {
          asset.remove();
          assets.delete(file);
          reject(new Error('Unable to load ' + file));
        };
        document.head.append(asset);
      }));
    }
    return assets.get(file);
  }

  async function open() {
    if (!active()) return;
    const remix = history.state?.atlasRemix?.id ?? null;
    const needsIndex = atlasCaseStore.hosted && !remix && !atlasCaseStore.ideaIndex();
    if (pending?.remix === remix || (!workbench.hidden && !needsIndex)) return;
    const request = {remix};
    pending = request;
    const isCurrent = () => pending === request && active();
    workbench.hidden = true;
    loading.hidden = false;
    retry.hidden = true;
    status.textContent = '正在加载 AI 助手…';
    try {
      if (atlasCaseStore.hosted) {
        const data = [load('library-data.js')];
        if (needsIndex) data.push(atlasCaseStore.loadIdeaIndex());
        await Promise.all(data);
        if (!isCurrent()) return;
      }
      // Load independent resources together and initialize the workbench after its dependencies.
      await Promise.all([
        'idea.css?v=20261208-remix-modes', 'idea-graph.css?v=20261207-pending-surface',
        'zion-ai.js?v=20261207-format2', 'idea-engine.js?v=20261207-format2', 'idea-graph.js?v=20261207-pending-surface',
        'idea-places-data.js?v=20261206-2', 'idea-additions.js?v=20261208-remix-modes'
      ].map(load));
      if (!isCurrent()) return;
      await load('idea-places.js?v=20261207-subjects');
      if (!isCurrent()) return;
      await load('idea-assistant.js?v=20261208-leave');
      if (!isCurrent()) return;
      workbench.hidden = false;
      loading.hidden = true;
    } catch {
      if (!isCurrent()) return;
      status.textContent = 'AI 助手加载失败，请重试。';
      retry.hidden = false;
    } finally {
      if (pending === request) pending = null;
    }
  }

  retry.addEventListener('click', open);
  window.addEventListener('hashchange', open);
  window.addEventListener('popstate', open);
  open();
})();
