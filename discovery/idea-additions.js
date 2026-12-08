'use strict';

window.ideaAdditions = (() => {
  const key = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
  const clean = value => value.trim().replace(/\s+/gu, ' ');

  function appendNode(items, name, kind) {
    const node = {id: crypto.randomUUID(), name};
    if (kind === 'category') node.datasets = [];
    else Object.assign(node, {kind: 'model', sourceId: null, fields: []});
    items.push(node);
    return node;
  }

  function mount(root, {getRecord, request, focus, onActive, onCommit}) {
    let draft = null;
    let controller = null;
    let trigger = null;
    const get = id => root.querySelector('#' + id);
    const menu = get('idea-add-menu');
    const form = get('idea-add-form');
    const heading = get('idea-add-heading');
    const context = get('idea-add-context');
    const categoryStep = get('idea-add-category-step');
    const categories = get('idea-add-categories');
    const nameStep = get('idea-add-name-step');
    const input = get('idea-add-name');
    const label = get('idea-add-name-label');
    const suggestions = get('idea-add-suggestions');
    const suggestionStatus = get('idea-add-suggestion-status');
    const retry = get('idea-add-retry');
    const preview = get('idea-add-preview');
    const previewPath = get('idea-add-preview-path');
    const previewName = get('idea-add-preview-name');
    const next = get('idea-add-next');
    const back = get('idea-add-back');
    const feedback = get('idea-add-feedback');

    function element(tag, text, className) {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (className) node.className = className;
      return node;
    }

    function stop() {
      controller?.abort();
      controller = null;
    }

    const hits = get('idea-catalog-hits');
    const status = get('idea-catalog-status');
    let searchVersion = 0;
    function clearHits() {
      searchVersion++;
      hits.replaceChildren();
      status.textContent = '';
    }

    async function search() {
      clearHits();
      const version = searchVersion;
      if (draft?.kind !== 'dataset' || draft.step !== 'name' || !input.value.trim()) return;
      status.textContent = '正在查找目录…';
      try {
        const results = await window.ideaEngine.searchCatalog(input.value);
        if (version !== searchVersion) return;
        status.textContent = results.length ? '找到 ' + results.length + ' 张表' : '没有匹配的表或字段';
        let shown = 0;
        function more() {
          const batch = results.slice(shown, shown + 12);
          shown += batch.length;
          for (const {table, matchedFields, url} of batch) {
            const row = element('article', undefined, 'idea-catalog-result');
            const title = element('strong', table.name);
            const link = element('a', '查看原表 ↗');
            link.setAttribute('aria-label', '查看原表：' + table.name);
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            const add = element('button', '加入当前模型');
            add.type = 'button';
            const exists = siblings().some(item => [item.catalogId, item.sourceId].includes(table.id));
            add.setAttribute('aria-label', (exists ? '已加入' : '加入当前模型') + '：' + table.name);
            add.disabled = exists;
            if (exists) add.textContent = '已加入';
            add.addEventListener('click', () => {
              if (version !== searchVersion || getRecord() !== draft?.record) return;
              const fields = (matchedFields.length ? matchedFields : table.fields).slice(0, 3);
              siblings().push({id: crypto.randomUUID(), name: table.name, fields, matchedFields,
                sourceId: table.id, catalogId: table.id, catalogUrl: url, region: table.region,
                addedFromCatalog: true, matchStatus: fields.length ? 'matched' : 'catalog'});
              finish('已添加数据集「' + table.name + '」', true);
            });
            row.append(title, element('small', table.region));
            if (matchedFields.length) row.append(element('p', '命中字段：' + matchedFields.join('、')));
            const actions = element('div', undefined, 'idea-bubble-actions');
            actions.append(link, add);
            row.append(actions);
            hits.append(row);
          }
          if (shown < results.length) {
            const button = element('button', '显示更多结果');
            button.type = 'button';
            button.onclick = () => { button.remove(); more(); };
            hits.append(button);
          }
        }
        more();
      } catch {
        if (version !== searchVersion) return;
        status.textContent = '目录载入失败';
        const retrySearch = element('button', '重新查找');
        retrySearch.type = 'button';
        retrySearch.onclick = search;
        hits.append(retrySearch);
      }
    }

    function finish(message, saveToAccount = false) {
      reset();
      onCommit(saveToAccount);
      feedback.textContent = message;
      focus(trigger?.isConnected ? trigger : menu.querySelector('[data-add-kind="dataset"]'));
    }

    function reset() {
      clearHits();
      stop();
      draft = null;
      form.hidden = true;
      menu.hidden = false;
      feedback.textContent = '';
      onActive(false);
    }

    function clearError() {
      input.setCustomValidity('');
      input.setAttribute('aria-invalid', 'false');
      input.removeAttribute('aria-describedby');
      feedback.textContent = '';
    }

    function fail(message, target = input) {
      feedback.textContent = message;
      if (target === input) {
        input.setCustomValidity(message);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', feedback.id);
      }
      focus(target);
    }

    function siblings() {
      return draft.kind === 'category' ? draft.record.proposal.directions : draft.category.datasets;
    }

    function namesFrom(models) {
      if (!Array.isArray(models)) return [];
      return draft.kind === 'category' ? models.map(model => model?.name) :
        models.flatMap(model => (model?.datasets || []).map(dataset => dataset?.name));
    }

    function renderSuggestions(names, source) {
      const existing = new Set(siblings().map(item => key(item.name)));
      const unique = [];
      for (const name of names) {
        if (typeof name !== 'string' || !clean(name) || name.length > input.maxLength || existing.has(key(name))) continue;
        if (/^(?:待核实资料|补齐关键数据)$/u.test(clean(name))) continue;
        existing.add(key(name));
        unique.push(clean(name));
        if (unique.length === 4) break;
      }
      suggestions.replaceChildren();
      suggestions.hidden = !unique.length;
      if (!unique.length) return false;
      suggestions.append(element('legend', source === 'glm' ? 'AI 推荐' : '本地建议'));
      unique.forEach((name, index) => {
        const row = element('div', undefined, 'idea-add-choice');
        const radio = element('input');
        radio.type = 'radio';
        radio.name = 'suggested-name';
        radio.id = 'idea-add-suggestion-' + index;
        radio.value = name;
        radio.checked = draft.recommendation === source && key(input.value) === key(name);
        const choice = element('label', name);
        choice.htmlFor = radio.id;
        radio.addEventListener('change', () => {
          input.value = name;
          draft.name = name;
          draft.recommendation = source;
          clearError();
          search();
        });
        row.append(radio, choice);
        suggestions.append(row);
      });
      return true;
    }

    async function recommend() {
      stop();
      const pending = draft;
      const token = new AbortController();
      controller = token;
      retry.hidden = true;
      suggestionStatus.textContent = '正在推荐名称…';
      const app = pending.record.proposal.app;
      const title = pending.kind === 'category' ? app.name : pending.category.name.slice(0, 48);
      const subtitle = (pending.kind === 'category' ?
        `为灵感补充数据分类，避开已有分类：${pending.record.proposal.directions.map(item => item.name).join('、')}。${app.description}` :
        `为「${pending.category.name}」分类构思数据集。灵感：${app.name}。${app.description}`).slice(0, 160);
      const payload = {title, subtitle};
      try {
        const response = await request('/api/idea-models', payload, token.signal);
        if (controller !== token || draft !== pending || getRecord() !== pending.record) return;
        const available = renderSuggestions(namesFrom(response.models), 'glm');
        suggestionStatus.textContent = available ? '' : '暂时没有新的推荐，可以直接输入名称';
      } catch {
        if (controller !== token || draft !== pending || getRecord() !== pending.record) return;
        const available = renderSuggestions(namesFrom(window.ideaEngine.localModels(payload)), 'local');
        suggestionStatus.textContent = available ? 'AI 暂时不可用，先提供本地建议，也可以自己命名' :
          'AI 暂时不可用，可以直接输入名称';
        retry.hidden = false;
      } finally {
        if (controller === token) controller = null;
      }
    }

    function render() {
      const selecting = draft.step === 'category';
      const previewing = draft.step === 'preview';
      const category = draft.kind === 'category';
      form.hidden = false;
      menu.hidden = true;
      categoryStep.hidden = !selecting;
      nameStep.hidden = selecting || previewing;
      preview.hidden = !previewing;
      input.required = !selecting && !previewing;
      heading.textContent = selecting ? '添加到哪个数据分类？' : previewing ? '确认要添加的内容' :
        category ? '想添加什么数据分类？' : '想添加什么数据集？';
      context.textContent = draft.record.proposal.app.name +
        (!category && draft.category ? ' / ' + draft.category.name : '');
      label.textContent = category ? '数据分类名称' : '搜索表名或字段名';
      input.maxLength = category ? 60 : 80;
      input.placeholder = category ? '选择推荐，或自己输入名称' : '例如：泊位总数，也可输入自定义名称';
      input.value = draft.name;
      next.textContent = selecting ? '下一步' : previewing ? '确认添加' : '预览添加';
      back.hidden = selecting || (category && !previewing);
      back.textContent = previewing ? '返回修改' : '返回选分类';
      if (previewing) {
        previewPath.textContent = context.textContent;
        previewName.textContent = draft.name;
        get('idea-add-preview-label').textContent = category ? '新增数据分类' : '新增数据集';
      }
      clearError();
      search();
      focus(heading);
    }

    function start(kind, button, targetCategory) {
      const record = getRecord();
      if (!record?.proposal.app || draft) return;
      trigger = button;
      draft = {kind, record, category: targetCategory, name: '', step: kind === 'dataset' && !targetCategory ? 'category' : 'name'};
      suggestions.replaceChildren();
      suggestions.hidden = true;
      categories.replaceChildren();
      record.proposal.directions.forEach((direction, index) => {
        const row = element('div', undefined, 'idea-add-choice');
        const radio = element('input');
        radio.type = 'radio';
        radio.name = 'target-category';
        radio.id = 'idea-add-category-' + index;
        const choice = element('label', direction.name);
        choice.htmlFor = radio.id;
        radio.addEventListener('change', () => { draft.category = direction; feedback.textContent = ''; });
        row.append(radio, choice);
        categories.append(row);
      });
      onActive(true);
      render();
      if (draft.step === 'name') recommend();
    }

    for (const button of menu.querySelectorAll('[data-add-kind]')) {
      button.addEventListener('click', event => {
        if (event.detail > 1) return;
        start(button.dataset.addKind, button);
      });
    }
    input.addEventListener('input', () => {
      if (!draft) return;
      draft.name = input.value;
      search();
      draft.recommendation = null;
      clearError();
      for (const radio of suggestions.querySelectorAll('input')) radio.checked = false;
    });
    input.addEventListener('invalid', event => {
      event.preventDefault();
      fail('请填写名称');
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.isComposing || event.keyCode === 229)) event.preventDefault();
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!draft || getRecord() !== draft.record) { reset(); return; }
      if (draft.step === 'category') {
        if (!draft.category) { fail('请先选择所属数据分类', categories.querySelector('input')); return; }
        draft.step = 'name';
        render();
        recommend();
        return;
      }
      const name = clean(draft.step === 'preview' ? draft.name : input.value);
      if (!name || name.length > input.maxLength) { fail('请填写 ' + input.maxLength + ' 字以内的名称'); return; }
      if (siblings().some(item => key(item.name) === key(name))) {
        draft.step = 'name';
        render();
        fail(draft.kind === 'category' ? '已有同名分类，请换一个名称' : '这个分类里已有同名数据集，请换一个名称');
        return;
      }
      if (draft.step === 'name') {
        draft.name = name;
        draft.step = 'preview';
        stop();
        render();
        return;
      }
      const node = appendNode(siblings(), name, draft.kind);
      if (draft.kind === 'dataset' && draft.recommendation) node.recommendation = draft.recommendation;
      const message = `已添加${draft.kind === 'category' ? '数据分类' : '数据集'}「${name}」`;
      finish(message);
    });

    back.addEventListener('click', () => {
      stop();
      if (draft.step === 'preview') draft.step = 'name';
      else { draft.name = input.value; draft.recommendation = null; draft.step = 'category'; }
      render();
      if (draft.step === 'name') recommend();
    });
    get('idea-add-cancel').addEventListener('click', () => { reset(); focus(trigger); });
    retry.addEventListener('click', recommend);
    reset();
    return {reset, start, addTo: (category, trigger) => start('dataset', trigger, category), active: () => Boolean(draft)};
  }

  return {mount, appendNode, nameKey: key};
})();
