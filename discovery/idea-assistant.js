'use strict';

(() => {
  const section = document.querySelector('#idea');
  const find = id => section.querySelector('#' + id);
  const form = find('idea-form');
  const prompt = find('direction');
  const send = find('idea-generate');
  const assistEdit = document.createElement('button');
  assistEdit.type = 'submit';
  assistEdit.formNoValidate = true;
  assistEdit.hidden = true;
  assistEdit.id = 'idea-assist-edit';
  send.after(assistEdit);
  const promptLabel = find('idea-question');
  const composerHint = find('idea-composer-hint');
  const viewport = find('idea-chat-viewport');
  const shortcuts = find('idea-shortcuts');
  const shortcutTrigger = shortcuts.querySelector('summary');
  const notebook = find('idea-notebook');
  const places = find('idea-places');
  const thread = find('idea-thread');
  const userMessage = find('idea-user-message');
  const userText = find('idea-user-text');
  const proposalMessage = find('idea-proposal-message');
  const analysisStatus = find('idea-analysis-status');
  const analysisActions = find('idea-analysis-actions');
  const localProposal = find('idea-local-proposal');
  const appFields = find('idea-app-fields');
  const proposedDescription = find('idea-proposed-description');
  const reviewActions = find('idea-review-actions');
  const confirm = find('idea-confirm');
  const references = find('idea-references');
  const referencesTitle = find('idea-references-title');
  const fromScratch = find('idea-from-scratch');
  const localGraph = find('idea-local-graph');
  const openPlaces = find('idea-reference-places');
  const referenceGeneration = {
    button: fromScratch, fallback: localGraph, status: find('idea-generation-status')
  };
  const regenerateActions = find('idea-regenerate-actions');
  const savedGeneration = {
    button: find('idea-regenerate'),
    fallback: find('idea-regenerate-local'),
    status: find('idea-regenerate-status')
  };
  const result = find('idea-result');
  const resultDetails = find('idea-result-details');
  const resultTitle = find('idea-result-title');
  const appReview = find('idea-app-review');
  const reviewTitle = find('idea-app-review-title');
  const appName = find('idea-app-name');
  const appDescription = find('idea-app-description');
  const appFeedback = find('idea-app-feedback');
  const appEdit = find('idea-app-edit');
  const resultEdit = find('idea-result-edit');
  const appCancel = find('idea-app-cancel');
  const actions = find('idea-actions');
  const editor = find('idea-editor');
  const graph = find('idea-graph');
  const matches = find('idea-matches');
  const history = find('idea-history');
  const status = find('idea-status');
  const saveState = find('idea-save-state');
  const saveFeedback = find('idea-save-feedback');
  const description = find('idea-description-label');
  const resultOrigin = find('idea-result-origin');
  const save = find('idea-save');
  const submit = find('idea-submit');
  const newIdea = find('idea-new');
  const storageKey = 'discovery.idea-library.v1';
  let current = null;
  let conversation = null;
  let requestController = null;
  let proposing = false;
  let dirty = false;
  let discardRequested = false;
  const remixSessions = new Map();
  let remix = null;
  let pendingRemix = null;
  const additionsRoot = find('idea-additions');
  const additions = window.ideaAdditions.mount(additionsRoot, {
    getRecord: () => current,
    request: modelRequest,
    focus: focusField,
    onActive: active => {
      resultDetails.inert = active;
      if (remix) {
        additionsRoot.hidden = !active;
        remixMessage.inert = active;
        if (active) requestAnimationFrame(() => scrollMessageIntoView(find('idea-add-heading')));
      }
      form.inert = active;
      composerHint.textContent = active ? '请在对话中预览并确认添加' : '方案保存在个人账户';
    },
    onCommit: saveToAccount => {
      dirty = true;
      showEditor(current.proposal);
      drawGraph();
      showSaveState();
      if (remix) renderRemixOptions();
      if (saveToAccount) persist(false);
    }
  });

  function canRevise() {
    return Boolean(conversation?.draft && !conversation.confirmed && !current);
  }

  function updateComposer() {
    const method = riskActive() ? null : remix?.method;
    assistEdit.hidden = !method;
    assistEdit.disabled = proposing;
    if (method) assistEdit.textContent = proposing ? '正在拟稿…' : method.assistLabel;
    if (riskActive()) {
      promptLabel.textContent = '继续追问风险';
      prompt.placeholder = '追问某项风险或需要核实的数据';
      prompt.maxLength = 2000;
      shortcuts.hidden = true;
      send.textContent = '发送';
      prompt.disabled = send.disabled = proposing || Boolean(riskRequest);

      return;
    }
    if (remix) {
      modes.disabled = proposing;
      const locked = !remix.selected?.size;
      promptLabel.textContent = locked ? '先选一个主题，然后再来描述改法。' : '描述所选主题的改法';
      prompt.placeholder = locked ? promptLabel.textContent : remix.method?.hint ?? '描述你想怎么改';
      prompt.maxLength = 2000;
      send.textContent = method?.directLabel ?? (proposing ? '正在思考…' : '发送');
      prompt.disabled = send.disabled = remixRisk.disabled = find('idea-risk-button').disabled = locked || proposing;
      shortcuts.hidden = true;
      composerHint.textContent = '按 Enter 发送';
      return;
    }
    const revising = canRevise();
    prompt.disabled = false;
    shortcuts.hidden = false;
    promptLabel.textContent = revising ? '你想怎么修改？' : '你想探索什么？';
    prompt.placeholder = revising ? '告诉助手怎么改，例如只比较杭州的维修网点' :
      thread.hidden ? '输入你想查的数据，或描述想做的 APP' : '继续提问';
    prompt.maxLength = revising ? 240 : 600;
    send.textContent = revising ? '让 GLM 修改' : '用 GLM 生成';
    send.disabled = proposing;
    composerHint.textContent = revising ? '修改后再确认' : '方案保存在个人账户';
  }

  function updateChatLayout() {
    const chatting = !thread.hidden;
    const active = chatting || !places.hidden;
    const layoutChanged = active !== section.classList.contains('idea-chat-active');
    section.classList.toggle('idea-chat-active', active);
    if (active && layoutChanged && !section.hidden) window.scrollTo({top: 0, behavior: 'instant'});
    updateVisibleHeight();
    viewport.tabIndex = active ? 0 : -1;
    newIdea.hidden = !active;
    if (!active) viewport.scrollTop = 0;
    updateComposer();
  }

  const visualViewport = window.visualViewport;
  function updateVisibleHeight() {
    if (visualViewport?.scale === 1 && window.innerHeight - visualViewport.height > 100) {
      const {top, bottom} = getContentViewport();
      section.style.setProperty('--idea-visible-height', Math.max(0, bottom - top) + 'px');
    } else {
      section.style.removeProperty('--idea-visible-height');
    }
  }

  function positionShortcuts() {
    if (!shortcuts.open || section.hidden) return;
    const anchor = shortcutTrigger.getBoundingClientRect();
    const {top, bottom} = getContentViewport();
    const above = Math.max(0, anchor.top - top - 8);
    const below = Math.max(0, bottom - anchor.bottom - 8);
    const openBelow = above < 124 && below > above;
    const room = Math.floor(openBelow ? below : above);
    shortcuts.toggleAttribute('data-open-below', openBelow);
    shortcuts.toggleAttribute('data-short-room', room < 90);
    shortcuts.style.setProperty('--idea-menu-room', room + 'px');
  }

  visualViewport?.addEventListener('resize', () => {
    updateVisibleHeight();
    positionShortcuts();
  });
  visualViewport?.addEventListener('scroll', () => {
    updateVisibleHeight();
    positionShortcuts();
  });
  window.addEventListener('scroll', positionShortcuts, {passive: true});
  window.addEventListener('resize', positionShortcuts);
  const layoutObserver = new MutationObserver(updateChatLayout);
  for (const target of [thread, places]) {
    layoutObserver.observe(target, {attributes: true, attributeFilter: ['hidden']});
  }

  section.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const disclosure = event.target.closest('#idea-notebook[open], #idea-shortcuts[open]');
    if (!disclosure) return;
    disclosure.open = false;
    disclosure.querySelector('summary').focus();
  });

  for (const disclosure of [notebook, shortcuts]) {
    disclosure.addEventListener('toggle', () => {
      if (!disclosure.open) return;
      (disclosure === notebook ? shortcuts : notebook).open = false;
      if (disclosure === shortcuts) positionShortcuts();
    });
    section.addEventListener('pointerdown', event => {
      if (disclosure.open && !disclosure.contains(event.target)) disclosure.open = false;
    });
  }

  shortcuts.addEventListener('click', event => {
    if (event.target.closest('button')) shortcuts.open = false;
  });

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  const validText = value => typeof value === 'string' && !!value.trim();
  const validApp = app => validText(app?.name) && app.name.length <= appName.maxLength &&
    validText(app.description) && app.description.length <= appDescription.maxLength;
  const isPublicUrl = url => typeof url === 'string' && url.startsWith('https://');
  const validExternalSource = source => validText(source?.name) && validText(source?.scope) &&
    validText(source?.detail) && typeof source?.url === 'string' && isPublicUrl(source.url);
  const validDataset = dataset => validText(dataset?.name) &&
    (dataset.sourceId === null || validText(dataset.sourceId)) &&
    (dataset.externalSource === undefined || validExternalSource(dataset.externalSource)) &&
    (dataset.kind === undefined || dataset.kind === 'model') &&
    (dataset.matchStatus === undefined || ['matched', 'catalog', 'missing'].includes(dataset.matchStatus)) &&
    (dataset.catalogUrl === undefined || isPublicUrl(dataset.catalogUrl)) &&
    Array.isArray(dataset.fields) && (dataset.fields.length > 0 || dataset.matchStatus === 'catalog' || dataset.kind === 'model') &&
    dataset.fields.length <= 3 && dataset.fields.every(validText);
  const validDirection = direction => validText(direction?.name) &&
    Array.isArray(direction.datasets) &&
    direction.datasets.every(validDataset);
  const validMatch = match => validText(match?.appId) && validText(match.name) &&
    validText(match.direction) && Number.isInteger(match.directionId) && match.directionId >= 0 &&
    Array.isArray(match.matchedTerms) && match.matchedTerms.every(validText);
  const validProposal = proposal => validText(proposal?.prompt) && validText(proposal.topic) &&
    (proposal.app === undefined || validApp(proposal.app)) &&
    Array.isArray(proposal.directions) && proposal.directions.length > 0 &&
    proposal.directions.every(validDirection) && Array.isArray(proposal.matches) &&
    proposal.matches.every(validMatch);

  const remixMessage = element('div', undefined, 'idea-message idea-message-assistant');
  remixMessage.hidden = true;
  const remixCard = element('section', undefined, 'idea-bubble idea-remix');
  remixCard.id = 'idea-remix';
  remixCard.setAttribute('aria-labelledby', 'idea-remix-title');
  const remixTitle = element('h2');
  remixTitle.id = 'idea-remix-title';
  const remixDirection = element('p', undefined, 'idea-remix-direction idea-note');
  const remixOptions = element('div', undefined, 'idea-remix-options');
  remixOptions.id = 'idea-remix-options';
  remixOptions.setAttribute('role', 'group');
  remixOptions.setAttribute('aria-label', '可修改的内容');
  const remixMethods = element('div', undefined, 'idea-remix-options');
  remixMethods.id = 'idea-remix-methods';
  remixMethods.setAttribute('role', 'group');
  remixMethods.setAttribute('aria-label', '改法提示');
  const compactMethodField = element('div', undefined, 'section-filter idea-remix-method-field');
  const compactMethod = element('select');
  compactMethodField.append(compactMethod);
  compactMethod.id = 'idea-remix-method-picker';
  compactMethod.setAttribute('aria-label', '选择改法');
  compactMethod.addEventListener('change', () => {
    if (compactMethod.value === 'merge') { mergeSelectedGroups(); return; }
    remixMethods.children[compactMethod.selectedIndex - 1]?.click();
    if (!compactMethod.selectedIndex) {
      switchRemixMethod(null);
      for (const button of remixMethods.children) button.setAttribute('aria-pressed', 'false');
      updateComposer();
      focusField(prompt);
    }
  });
  const resultHome = document.createComment('Current proposal');
  result.before(resultHome);
  const remixLog = element('div');
  remixLog.id = 'idea-remix-log';
  remixLog.setAttribute('role', 'log');
  const riskQuestion = '请分析当前方案的风险，并说明还需要核实哪些数据。';
  const riskBack = element('button', '返回方案', 'idea-text-button');
  riskBack.type = 'button';
  riskBack.hidden = true;
  const draftStatus = element('span', '', 'idea-note');
  draftStatus.id = 'idea-working-state';
  find('idea-toolbar').prepend(draftStatus);
  const riskTitle = element('strong', '', 'risk-chat-title');
  find('idea-toolbar').prepend(riskTitle, riskBack);
  let riskTrigger;
  let priorPrompt = '';
  const riskDrafts = new Map();
  const riskActive = () => !riskBack.hidden;

  function openRiskChat(trigger) {
    riskTrigger = trigger;
    priorPrompt = prompt.value;
    prompt.value = riskDrafts.get(current.id) || '';
    section.classList.add('risk-chat');
    riskBack.hidden = false;
    riskTitle.textContent = '风险分析 · ' + current.proposal.topic;
    focusField(riskBack);
    updateComposer();
  }

  function closeRiskChat() {
    if (riskActive()) {
      if (current) riskDrafts.set(current.id, prompt.value);
      prompt.value = priorPrompt;
    }
    section.classList.remove('risk-chat');
    riskBack.hidden = true;
    riskTitle.textContent = '';
  }

  riskBack.addEventListener('click', () => {
    riskRequest?.abort();
    riskRequest = null;
    if (proposing) {
      requestController?.abort();
      requestController = null;
      proposing = false;
    }
    closeRiskChat();
    if (remix) renderRemixOptions();
    else find('idea-risk-button').disabled = false;
    updateComposer();
    focusField(riskTrigger);
  });

  function chatMessage(speaker, text) {
    const row = element('div', undefined, 'idea-message idea-message-' + speaker);
    row.dataset.speaker = speaker;
    const bubble = element('div', undefined, 'idea-bubble');
    const label = speaker === 'user' ? '你' : 'AI 助手';
    row.append(element('span', label, 'idea-speaker'), bubble);
    const lines = speaker === 'user' ? [text] : text.split(/\n+|(?<=[：:；;。])\s*(?=\d+[）)])/u);
    for (const line of lines.filter(line => line.trim())) bubble.append(element('p', line.trim()));
    return row;
  }

  const remixRisk = element('button', '继续分析风险');
  remixRisk.type = 'button';
  remixRisk.addEventListener('click', () => { openRiskChat(remixRisk); sendRemix(riskQuestion, false); });
  remixCard.append(remixTitle, remixDirection, remixOptions, remixRisk, remixMethods, compactMethodField);
  const modes = element('fieldset',undefined,'remix-modes');
  modes.append(element('legend','方案操作'));
  const addChoices = element('div',undefined,'remix-add-choices');
  for (const [kind,label] of [['dataset','添加数据集'],['category','添加数据分类']]) {
    const choice = element('button',label);
    choice.type = 'button';
    choice.onclick = () => additions.start(kind,choice);
    addChoices.append(choice);
  }
  function selectMode(mode) {
    remix.mode = mode;
    addChoices.hidden = mode !== 'add';
    remixCard.hidden = mode !== 'edit';
    for (const control of modes.querySelectorAll('input')) control.checked = control.value === mode;
  }
  for (const [mode,text] of [['add','添加'],['edit','修改']]) {
    const label = element('label');
    const radio = element('input');
    radio.type = 'radio';
    radio.name = 'remix-operation';
    radio.value = mode;
    radio.onchange = () => selectMode(mode);
    label.append(radio,element('span',text));
    modes.append(label);
  }
  remixMessage.append(modes,addChoices,remixCard);
  find('idea-chat-composer').prepend(remixMessage);
  thread.append(remixLog);

  const remixConflict = element('section', undefined, 'idea-bubble idea-remix-conflict');
  remixConflict.id = 'idea-remix-conflict';
  remixConflict.hidden = true;
  const remixConflictTitle = element('h2', '当前方案还有未保存的输入');
  remixConflictTitle.id = 'idea-remix-conflict-title';
  remixConflict.setAttribute('aria-labelledby', remixConflictTitle.id);
  const remixConflictActions = element('div', undefined, 'idea-bubble-actions');
  const remixKeep = element('button', '保留当前方案');
  remixKeep.type = 'button';
  const remixReplace = element('button', '放弃改动并载入');
  remixReplace.type = 'button';
  remixConflictActions.append(remixKeep, remixReplace);
  remixConflict.append(remixConflictTitle, element('p', '可以先保存当前草稿，再载入刚选中的方案。', 'idea-note'), remixConflictActions);
  viewport.insertBefore(remixConflict, places);

  function remixDirections(payload) {
    const {app, actions, models, requirements, sources, example, example_datasets: originals} = payload;
    return app.directions.flatMap(([direction, keys], index) => {
      const categories = new Map();
      const category = name => {
        if (!categories.has(name)) {
          categories.set(name, {id: index + '-' + categories.size, direction, directionIndex: index, name, datasets: []});
        }
        return categories.get(name);
      };
      const add = (name, dataset) => {
        const items = category(name).datasets;
        if (!dataset.sourceId || !items.some(item => item.sourceId === dataset.sourceId)) items.push(dataset);
      };
      const addSource = (name, key, label, actionKey) => {
        const table = sources[key] ?? originals?.[key];
        if (!table) return;
        const fields = (table.columns ?? table.fields ?? []).filter(validText).slice(0, 3);
        const catalogUrl = isPublicUrl(table.sourceUrl) ? table.sourceUrl :
          'https://data.zjzwfw.gov.cn/dopServer/#/dataCatalogDatapreview?id=' + encodeURIComponent(table.id);
        add(name, {name: label, fields, sourceId: table.id, provider: table.provider, region: table.region,
          matchStatus: fields.length ? 'matched' : 'catalog', caseKey: actionKey, catalogUrl});
      };
      const legacyGroups = app.id === 'water' && index === 0 ? example?.groups :
        app.id === 'venture' ? example?.groups?.slice(index, index + 1) : [];
      for (const group of legacyGroups ?? []) {
        for (const [key, name] of group.sources) addSource(group.name, key, name);
      }
      for (const key of keys) {
        const action = actions[key];
        for (const id of [action.source, ...(action.context ?? [])]) {
          addSource(id === action.source ? models[key] ?? direction : '关联资料', id, sources[id]?.officialTitle ?? action.title, key);
        }
        for (const item of requirements[key] ?? []) {
          const fields = item.fields.filter(validText).slice(0, 3);
          add(item.model, {name: item.name, fields, sourceId: null, matchStatus: 'missing',
            ...(fields.length ? {} : {kind: 'model'})});
        }
      }
      if (!categories.size) category(direction);
      return [...categories.values()];
    });
  }

  function newRemixRecord(handoff) {
    const {case: source} = handoff;
    if (source.proposal) {
      return {id:crypto.randomUUID(),status:'draft',updatedAt:null,proposal:structuredClone(source.proposal),
        atlasRemix:structuredClone(handoff)};
    }
    const payload = source.payload;
    const {app, example, actions} = payload;
    const name = [payload.title, app.title, source.title, app.name].find(validText).slice(0, appName.maxLength);
    const text = [source.description, payload.description, app.description, source.subtitle,
      payload.subtitle, app.subtitle, app.decision, example?.question, actions[app.core]?.title, name]
      .find(validText).slice(0, appDescription.maxLength);
    const proposal = {prompt: text, topic: name, app: {name, description: text},
      directions: remixDirections(source.payload), matches: []};
    return {id: crypto.randomUUID(), status: 'draft', updatedAt: null, proposal, atlasRemix: structuredClone(handoff)};
  }

  function renderRemixOptions() {
    remixMessage.hidden = !remix;
    if (!remix) return;
    selectMode(remix.mode || 'edit');
    remix.selected ??= new Set();
    remixTitle.textContent = '想改「' + current.proposal.app.name + '」的哪些地方？';

    const groups = current.proposal.directions;
    const topics = groups.map((group, index) => ({
      id: group.id ?? String(index), active: current.atlasRemix.direction != null && group.directionIndex === current.atlasRemix.direction,
      label: groups.some(other => other !== group && other.name === group.name)
        ? group.name + ' · ' + (group.direction || String(index + 1)) : group.name
    })).sort((a, b) => Number(b.active) - Number(a.active));
    for (const id of remix.selected) if (!topics.some(topic => topic.id === id)) remix.selected.delete(id);
    remixOptions.replaceChildren(...topics.map(topic => {
      const button = element('button', topic.label);
      const id = topic.id;
      button.type = 'button';
      button.disabled = proposing;
      button.setAttribute('aria-pressed', String(remix.selected.has(id)));
      button.addEventListener('click', () => {
        if (remix.selected.has(id)) remix.selected.delete(id);
        else remix.selected.add(id);
        button.setAttribute('aria-pressed', String(remix.selected.has(id)));
        switchRemixMethod(null);
        showRemixMethods(topics);
        updateRemixHighlight(id);
        if (!prompt.disabled) focusField(prompt);
      });
      return button;
    }));
    updateRemixHighlight();
    showRemixMethods(topics);
    renderRemixThread();
    updateComposer();
  }

  function proposalVersion(proposal, number, active) {
    const card = element('section', undefined, 'idea-version');
    card.dataset.version = number;
    card.dataset.state = active ? 'current' : 'readonly';
    const title = '版本 ' + number + (active ? ' · 当前草稿' : ' · 已替代，只读');
    card.setAttribute('aria-label', title);
    card.append(element('h3', title));
    if (active) card.append(result);
    else {
      card.append(element('strong', proposal.app?.name ?? proposal.topic),
        element('p', proposal.app?.description ?? proposal.prompt));
      const snapshot = element('div');
      window.ideaGraph.render(snapshot, proposal);
      card.append(snapshot);
    }
    const json = element('details');
    json.append(element('summary', '查看方案 JSON'), element('pre', JSON.stringify(proposal, null, 2)));
    card.firstElementChild.after(json);
    return card;
  }

  function restoreResultPosition() {
    resultHome.after(result);
    resultHome.parentElement.querySelector(':scope > .idea-original-version')?.remove();
  }

  let renderedRecordId;
  function renderRemixThread() {
    const openJson = new Set();
    if (renderedRecordId === current.id) {
      for (const details of thread.querySelectorAll('.idea-version > details[open]')) {
        openJson.add(details.parentElement.dataset.version);
      }
    }
    renderedRecordId = current.id;
    restoreResultPosition();
    const turns = current.remixChat ?? [];
    const latest = turns.findLast(turn => turn.proposal);
    let version = 1;
    if (latest && current.initialProposal) {
      const original = proposalVersion(current.initialProposal, version, false);
      original.classList.add('idea-original-version');
      resultHome.after(original);
    }
    const rows = document.createDocumentFragment();
    for (const turn of turns) {
      const reply = chatMessage('assistant', turn.answer);
      if (turn.proposal) {
        const active = turn === latest;
        reply.querySelector('.idea-bubble').append(proposalVersion(active ? current.proposal : turn.proposal, ++version, active));
      }
      rows.append(chatMessage('user', turn.question), reply);
    }
    remixLog.replaceChildren(rows);
    for (const details of thread.querySelectorAll('.idea-version > details')) {
      details.open = openJson.has(details.parentElement.dataset.version);
    }
  }

  function appendRevisionTurn(question, selected, answer, proposal) {
    current.initialProposal ??= structuredClone(current.proposal);
    (current.remixChat ??= []).push({question, selected, answer, proposal:structuredClone(proposal)});
    current.proposal = proposal;
  }

  function switchRemixMethod(method) {
    const drafts = remix.editDrafts ??= new Map();
    drafts.set(remix.method?.key ?? '', prompt.value);
    remix.method = method;
    prompt.value = remix.text = drafts.get(method?.key ?? '') ?? method?.initial ?? '';
  }

  function showRemixMethods(topics) {
    const selected = topics.filter(topic => remix.selected.has(topic.id));
    remixMethods.hidden = compactMethodField.hidden = !selected.length;
    compactMethod.disabled = proposing;
    remixDirection.textContent = selected.length ? '可继续选主题，再选一种改法或自行描述。' : '先选一个主题，然后再来描述改法。';
    const scope = selected.length === 1 ? '「' + selected[0].label + '」' : '所选主题';
    const methods = [
      {op: 'title', label: '改方案标题', hint: '输入新标题', limit: appName.maxLength, initial: current.proposal.app.name},
      {op: 'description', label: '改方案说明', hint: '输入新的方案说明', limit: appDescription.maxLength, initial: current.proposal.app.description},
      {op: 'renameGroup', label: '改' + scope + '分类名称', hint: '输入新的分类名称', limit: 80,
        initial: current.proposal.directions.find((g, i) => (g.id ?? String(i)) === selected[0]?.id)?.name, unavailable: selected.length !== 1},
      {op: 'addDataset', label: '给' + scope + '加数据集', hint: '输入要加入所选分类的数据集名称', limit: 80,
        directLabel: '直接添加', assistLabel: 'AI 推荐数据集'},
      {op: 'addGroup', label: '加数据分类', hint: '输入新分类名称', limit: 80,
        directLabel: '直接添加', assistLabel: 'AI 建议分类'}
    ];
    compactMethod.replaceChildren(new Option('选择改法', ''), ...methods.map(method => {
      const choice = new Option(method.label, method.label);
      choice.disabled = Boolean(method.unavailable);
      return choice;
    }));
    if (selected.length > 1) compactMethod.add(new Option('合并所选分类', 'merge'));
    compactMethod.value = remix.method?.label ?? '';
    remixMethods.replaceChildren(...(selected.length ? methods : []).map(method => {
      const button = element('button', method.label);
      button.type = 'button';
      button.disabled = proposing || Boolean(method.unavailable);
      if (method.unavailable) button.title = '请选择一个分类再改名';
      button.setAttribute('aria-pressed', String(remix.method?.label === method.label));
      button.addEventListener('click', () => {
        const scoped = method.op === 'renameGroup' || method.op === 'addDataset';
        const key = JSON.stringify([method.op, ...(scoped ? [...remix.selected].sort() : [])]);
        switchRemixMethod(remix.method?.key === key ? null :
          {key, directLabel: '直接修改', assistLabel: 'AI 美化', ...method});
        compactMethod.value = remix.method?.label ?? '';
        for (const choice of remixMethods.children) {
          choice.setAttribute('aria-pressed', String(choice === button && Boolean(remix.method)));
        }
        updateComposer();
        focusField(prompt);
        if (prompt.value && prompt.value === remix.method?.initial) prompt.select();
      });
      return button;
    }));
    if (selected.length > 1) {
      const merge = element('button', '合并所选分类');
      merge.type = 'button';
      merge.disabled = proposing;
      merge.addEventListener('click', () => mergeSelectedGroups());
      remixMethods.append(merge);
    }
    updateComposer();
  }

  function mergeSelectedGroups(name, question = '合并所选分类') {
    const selected = selectedRemixGroups();
    if (selected.length < 2) return;
    const proposal = structuredClone(current.proposal);
    const indexes = new Set(selected.map(topic => topic.group));
    const groups = proposal.directions.filter((_, index) => indexes.has(index));
    const target = groups[0];
    const names = groups.map(group => group.name);
    target.name = validText(name) ? name.trim() : names.join('、');
    target.renamed = true;
    const seen = new Set();
    target.datasets = groups.flatMap(group => group.datasets).filter(dataset => {
      const signature = JSON.stringify(dataset);
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    target.origins = [...new Set(groups.flatMap(group => group.origins ?? []))];
    proposal.directions = proposal.directions.filter((group, index) => group === target || !indexes.has(index));
    target.id = crypto.randomUUID();
    appendRevisionTurn(question, selected, '已将' + names.map(name => '「' + name + '」').join('和') +
      '合并为「' + target.name + '」，保留 ' + target.datasets.length + ' 项数据。', proposal);
    remix.selected = new Set([target.id ?? String(selected[0].group)]);
    remix.method = null;
    prompt.value = remix.text = '';
    dirty = true;
    showEditor(proposal);
    showConfirmedApp();
    renderRemixOptions();
    showSaveState();
    scrollMessageIntoView(remixLog.lastElementChild, 'start');
    announce('分类已合并，当前方案未保存。');
    focusField(prompt);
  }

  function revisedProposal(original, changes, selected, origin = 'ai') {
    const proposal = structuredClone(original);
    for (const change of changes) {
      const {op, group, dataset, value} = change;
      if (['renameGroup', 'addDataset', 'setFields'].includes(op) &&
          group < original.directions.length && !selected.some(topic => topic.group === group)) {
        throw new Error('回复涉及未选中的主题，请重新描述改法。');
      }
      const category = Number.isInteger(group) ? proposal.directions[group] : null;
      const table = Number.isInteger(dataset) ? category?.datasets[dataset] : null;
      if (op === 'title') proposal.topic = proposal.app.name = value;
      else if (op === 'description') proposal.app.description = value;
      else if (op === 'renameGroup' && category) category.name = value;
      else if (op === 'addGroup' && validText(value)) {
        proposal.directions.push({id: crypto.randomUUID(), name: value, datasets: [], origins: [origin]});
      } else if (op === 'addDataset' && category && validText(value)) {
        const fields = change.fields ?? [];
        category.datasets.push({name: value, sourceId: null, matchStatus: 'missing', fields,
          ...(fields.length ? {} : {kind: 'model'})});
      } else if (op === 'setFields' && table) {
        if (table.sourceId || table.externalSource || table.catalogUrl || table.matchStatus !== 'missing') {
          throw new Error('目录字段是来源证据。如需补充，请添加一个待匹配的数据集。');
        }
        if (!Array.isArray(value) || !value.length) throw new Error('请至少保留一个建议字段。');
        table.fields = value;
        delete table.kind;
      } else throw new Error('助手返回的改动无法应用，请重新发送。');
    }
    if (!validProposal(proposal)) throw new Error('助手返回的方案格式有误，请重新发送。');
    return proposal;
  }

  function applyRemixEdit(value) {
    const method = remix.method;
    const selected = selectedRemixGroups();
    if (value.length > method.limit) {
      markInvalid(prompt, '请将内容控制在 ' + method.limit + ' 字以内。');
      return;
    }
    const scoped = ['renameGroup', 'addDataset'].includes(method.op);
    const changes = scoped ? selected.map(({group}) => ({op: method.op, group, value})) : [{op: method.op, value}];
    try {
      const proposal = current.proposal;
      if (['renameGroup', 'addGroup'].includes(method.op) && proposal.directions.some((item, index) =>
        item.name === value && !(method.op === 'renameGroup' && selected[0].group === index))) {
        throw new Error('已有同名分类，请换一个名称。');
      }
      if (method.op === 'addDataset' && selected.some(({group}) =>
        proposal.directions[group].datasets.some(item => item.name === value))) {
        throw new Error('所选分类中已有同名数据集。');
      }
      const next = revisedProposal(proposal, changes, selected, 'manual');
      appendRevisionTurn(method.label + '：' + value, selected, '已更新' + (next.app?.name ?? next.topic) + '。', next);
      dirty = true;
      switchRemixMethod(null);
      remix.editDrafts.delete(method.key);
      showEditor(current.proposal);
      showConfirmedApp();
      showSaveState();
      renderRemixOptions();
      scrollMessageIntoView(remixLog.lastElementChild, 'start');
      announce('已更新草稿：' + value);
      focusField(prompt);
    } catch (error) {
      markInvalid(prompt, error.message);
    }
  }

  function selectedRemixGroups() {
    return current.proposal.directions.flatMap((group, index) =>
      remix.selected.has(group.id ?? String(index)) ? [{group: index, name: group.name, direction: group.direction}] : []);
  }

  async function sendRemix(question, fromComposer = true, suggestion = null) {
    if (!remix?.selected?.size || proposing) return;
    const session = remix;
    const analyzingRisk = riskActive();
    const controller = new AbortController();
    requestController = controller;
    proposing = true;
    renderRemixOptions();
    let failure;
    if (!suggestion) {
      remixLog.append(chatMessage('user', question), chatMessage('assistant', '正在分析…'));
      scrollMessageIntoView(remixLog.lastElementChild);
    }
    announce('助手正在思考…');
    const selected = selectedRemixGroups();
    try {
      const reply = await window.AtlasZionAI.generate('atlas-remix', {
        instruction: suggestion ? '为「' + suggestion.label + '」拟定一条可直接使用的文本，最多 ' + suggestion.limit +
          ' 字。保留用户原意，结合所选主题。answer 仅返回名称或说明正文，不加引号、前缀或解释。changes 返回空数组。' : '根据 case 的完整原始资料和 proposal 当前草稿，回答 message，用中文。selected 是用户已选的一个或多个主题。围绕所选主题理解改法；分类改名及已有分类的数据集改动限定在选中的分类。只回答问题或分析风险时 changes 为空。明确要求修改时直接生成必要改动。只输出 JSON 对象 {answer:简短回答,changes:数组}。每个改动含 op 和 value。要求合并时只返回一个 mergeGroups 操作，value 为合并后的分类名；它会合并全部已选分类并移除原分组。支持 title（最多 48 字）、description（最多 160 字）、renameGroup、addGroup、addDataset（可含 fields 字符串数组最多 3 项）、setFields（仅限待匹配数据集，value 为最多 3 项的非空字段数组，已有目录来源的字段应保留）。group 和 dataset 使用 proposal 对应数组从零开始的整数下标。例如 {"answer":"已修改标题并增加观测表","changes":[{"op":"title","value":"观测方案"},{"op":"addDataset","group":0,"value":"观测表","fields":["日期"]}]}。不要使用 JSON Patch 或其他操作名。不能执行的改动在回答里说明，不得声称已执行。不要编造来源或计算结果。',
        case: current.atlasRemix.case, direction: current.atlasRemix.direction, proposal: current.proposal,
        selected, history: (current.remixChat ?? []).map(({question, selected, answer}) => ({question, selected, answer})), message: question
      }, controller.signal);
      if (controller.signal.aborted || remix !== session) return;
      if (!validText(reply?.answer) || !Array.isArray(reply.changes)) throw new Error('未收到完整回复，请重试。');
      if (suggestion) {
        const value = reply.answer.trim();
        if (value.length > suggestion.limit) throw new Error('AI 建议超过字数限制，请重试或直接输入。');
        prompt.value = session.text = value;
        announce('建议已填入，可编辑后点击「' + suggestion.directLabel + '」。');
        return;
      }
      const changes = fromComposer && !analyzingRisk ? reply.changes : [];
      if (changes.some(change => change.op === 'mergeGroups')) {
        if (selected.length < 2 || changes.length !== 1) throw new Error('请选中至少两个分类，单独发送合并请求。');
        mergeSelectedGroups(changes[0].value, question);
        return;
      }
      const next = changes.length ? revisedProposal(current.proposal, changes, selected) : current.proposal;
      if (changes.length) appendRevisionTurn(question, selected, reply.answer, next);
      else (current.remixChat ??= []).push({question, selected, answer: reply.answer});
      dirty = true;
      if (fromComposer) {
        prompt.value = '';
        if (!analyzingRisk) {
          session.text = '';
          session.method = null;
        }
      }
      if (changes.length) {
        showEditor(next);
        showConfirmedApp();
      }
      showSaveState();
      announce('');
    } catch (error) {
      if (!controller.signal.aborted && remix === session) {
        failure = error.message + ' 可以再次发送。';
        if (!analyzingRisk) announce(failure, true);
      }
    } finally {
      if (requestController === controller) {
        requestController = null;
        proposing = false;
        renderRemixOptions();
        if (failure && analyzingRisk) {
          remixLog.append(chatMessage('user', question), chatMessage('assistant', failure));
          focusField(prompt);
        }
        if (!suggestion && remixLog.lastElementChild) scrollMessageIntoView(remixLog.lastElementChild);
        if (section.contains(document.activeElement) || document.activeElement === document.body) focusField(prompt);
      }
    }
  }

  function hasRemixConflict() {
    return hasUnsavedChanges() || proposing || Boolean(prompt.value.trim() || requestController ||
      conversation && !current || section.querySelector('.idea-function-review'));
  }

  function setPendingRemix(handoff) {
    pendingRemix = handoff;
    remixConflict.hidden = !handoff;
    if (handoff) {
      const conflict = hasRemixConflict();
      remixConflictTitle.textContent = conflict ? '当前方案还有未保存的输入' : '可以载入新方案';
      remixReplace.textContent = conflict ? '放弃改动并载入' : '载入新方案';
    }
  }

  function stashRemix() {
    if (!remix) return;
    remix.record = current;
    remix.dirty = dirty;
  }

  function openRemix(session) {
    stashRemix();
    resetConversation();
    window.ideaPlaces?.close();
    notebook.open = false;
    setPendingRemix(null);
    remix = session;
    remixMessage.inert = false;
    prompt.value = remix.text;
    openRecord(remix.record, remix.dirty, {keepPrompt: true});
    userMessage.hidden = true;
    renderRemixOptions();
    announce('');
    requestAnimationFrame(() => {
      if (!section.hidden && remix === session && document.activeElement === document.body) reveal(remixTitle);
    });
  }

  function useRemix(handoff) {
    let readFailed = false;
    if (!remixSessions.has(handoff.id)) {
      let saved;
      try {
        saved = readLibrary().records.findLast(record => record.proposal.app &&
          record.atlasRemix?.id === handoff.id && record.atlasRemix.case?.case_key === handoff.case.case_key);
      } catch {
        readFailed = true;
      }
      const record = saved ? {...saved, atlasRemix: structuredClone(handoff)} : newRemixRecord(handoff);
      const savedRecord = saved ? structuredClone(record) : null;
      const cached = readDraft(handoff.id);
      remixSessions.set(handoff.id, {record:cached ? {...cached.record, atlasRemix:structuredClone(handoff)} : record,
        savedRecord, dirty:cached?.dirty ?? Boolean(!saved && handoff.case.proposal), text:cached?.text ?? '', selected:new Set(cached?.selected),
        method:cached?.method ?? null, route:true});
    }
    openRemix(remixSessions.get(handoff.id));
    if (readFailed) announce('无法读取本地方案。请检查浏览器的存储设置。', true);
  }

  function restoreRemix() {
    if (location.hash !== '#idea') return;
    signingIn = false;
    const openKey = accountCases.takeOpenKey();
    if (openKey) {
      if (hasUnsavedChanges() || proposing) { warnUnsaved(); return; }
      const saved = accountCases.records.get(openKey.copy || openKey)?.record;
      if (openKey.copy && saved && validProposal(saved.proposal)) {
        const handoff = {id:crypto.randomUUID(),case:{case_key:openKey.copy,proposal:structuredClone(saved.proposal)}};
        replaceRemixHandoff(handoff);
        useRemix(handoff);
        focusResult();
      } else if (saved && validProposal(saved.proposal)) openSavedRecord(structuredClone(saved));
      else announce('无法打开此方案。', true);
      return;
    }
    const handoff = window.history.state?.atlasRemix;
    if (!handoff) {
      if (!current) {
        const cached = readDraft(window.history.state?.workingDraft);
        if (cached) openRecord(cached.record, cached.dirty);
      }
      if (remix?.route && !hasUnsavedChanges()) resetAssistant();
      setPendingRemix(null);
      return;
    }
    if (handoff.id === remix?.record.atlasRemix.id) {
      setPendingRemix(null);
      return;
    }
    if (hasRemixConflict()) {
      if (pendingRemix?.id === handoff.id) return;
      setPendingRemix(handoff);
      reveal(remixConflictTitle);
      return;
    }
    useRemix(handoff);
  }

  function replaceRemixHandoff(handoff) {
    const state = {...window.history.state};
    if (handoff) state.atlasRemix = handoff;
    else delete state.atlasRemix;
    window.history.replaceState(state, '');
  }

  function refreshAssistantRoute() {
    window.dispatchEvent(new HashChangeEvent('hashchange', {oldURL: location.href, newURL: location.href}));
  }

  remixKeep.addEventListener('click', () => {
    if (!pendingRemix) return;
    replaceRemixHandoff(remix?.route ? remix.record.atlasRemix : null);
    setPendingRemix(null);
    if (remix && !remix.text) reveal(remixTitle);
    else focusField(prompt);
    refreshAssistantRoute();
  });
  remixReplace.addEventListener('click', () => {
    const next = pendingRemix;
    if (!next) return;
    if (hasRemixConflict() && remix) {
      forgetDraft();
      const id = remix.record.atlasRemix.id;
      if (remix.savedRecord && remix.route) {
        remixSessions.set(id, {record: remix.savedRecord, savedRecord: structuredClone(remix.savedRecord),
          dirty: false, text: '', route: true});
      } else {
        remixSessions.delete(id);
      }
      remix = null;
    }
    useRemix(next);
  });

  function readLibrary() {
    if (accountCases.signedIn) return {records:[...accountCases.records.values()].map(item => structuredClone(item.record))};
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return {version: 1, active: null, records: []};
    const library = JSON.parse(raw);
    if (library?.version !== 1 || !Array.isArray(library.records) ||
      !library.records.every(record => validText(record?.id) &&
        validText(record.updatedAt) && ['draft', 'submitted'].includes(record.status) &&
        validProposal(record.proposal))) {
      throw new Error('Invalid local idea library');
    }
    return library;
  }

  function announce(message, error = false, region = status) {
    region.textContent = message;
    region.dataset.error = String(error);
  }

  function resetNewButton() {
    discardRequested = false;
    newIdea.textContent = '新建方案';
  }

  function hasUnsavedChanges() {
    return additions.active() || dirty || Boolean(remix?.text.trim() && remix.text !== remix.method?.initial) ||
      (!appReview.hidden && !appFields.hidden && (appName.value !== appName.defaultValue ||
      appDescription.value !== appDescription.defaultValue));
  }

  const reloadSlot = performance.getEntriesByType('navigation')[0]?.type === 'reload'
    ? window.history.state?.draftSlot : null;
  const writerId = typeof reloadSlot === 'string' && /^[a-f0-9-]{36}\./i.test(reloadSlot)
    ? reloadSlot.split('.')[0] : crypto.randomUUID();
  const recoveryKeys = new Set();

  function cacheKey(slot) {
    return 'discovery.working-draft.v1.' + (accountCases.accountId ?? 'guest') + '.' + slot;
  }

  function cacheDraft() {
    if (!current || location.hash !== '#idea') return;
    const identity = current.atlasRemix?.id ?? current.id;
    const slot = writerId + '.' + current.id;
    const key = cacheKey(slot);
    try {
      if (dirty || (remix?.text && remix.text !== remix.method?.initial)) {
        const {atlasRemix, ...record} = current;
        localStorage.setItem(key, JSON.stringify({identity, record, dirty, text:remix?.text ?? '',
          selected:[...(remix?.selected ?? [])], method:remix?.method ?? null}));
        recoveryKeys.add(key);
        if (accountCases.accountId) {
          const guestKey = 'discovery.working-draft.v1.guest.' + slot;
          if (recoveryKeys.has(guestKey)) {
            localStorage.removeItem(guestKey);
            recoveryKeys.delete(guestKey);
          }
        }
        if (window.history.state?.draftSlot !== slot) {
          const state = {...window.history.state, workingDraft:identity, draftSlot:slot};
          if (atlasRemix) state.atlasRemix = atlasRemix;
          else delete state.atlasRemix;
          window.history.replaceState(state, '');
        }
      } else if (recoveryKeys.has(key)) {
        localStorage.removeItem(key);
        recoveryKeys.delete(key);
      }
    } catch {
      announce('浏览器无法缓存临时草稿，请在离开前保存方案。', true, saveFeedback);
    }
  }

  function readDraft(identity) {
    const slot = window.history.state?.draftSlot;
    if (!identity || !slot) return null;
    try {
      const key = cacheKey(slot);
      const draft = JSON.parse(localStorage.getItem(key));
      if (draft?.identity !== identity || !validProposal(draft.record?.proposal) || !validText(draft.record.id)) return null;
      return draft;
    } catch { return null; }
  }

  function forgetDraft() {
    try {
      for (const key of recoveryKeys) {
        if (!key.endsWith('.' + current?.id)) continue;
        localStorage.removeItem(key);
        recoveryKeys.delete(key);
      }
    } catch { announce('无法清理临时缓存。', true); }
  }

  function showSaveState() {
    cacheDraft();
    resetNewButton();
    draftStatus.textContent = dirty ? '未保存' : '';
    if (saveState) saveState.textContent = dirty ? '有未保存的改动' :
      current && !current.updatedAt ? '尚未保存草稿' :
      current?.status === 'submitted' ? (accountCases.signedIn ? '已提交到账户' : '已提交到本地库') : '已保存草稿';
    submit.disabled = current?.status === 'submitted' && !dirty;
    const canRegenerate = Boolean(current?.updatedAt && current.proposal.app && !remix);
    regenerateActions.hidden = !canRegenerate;
    submit.classList.toggle('idea-primary', !canRegenerate);
  }

  function openSavedRecord(next) {
    const state = {...window.history.state};
    delete state.draftSlot;
    delete state.workingDraft;
    if (next.atlasRemix) state.atlasRemix = next.atlasRemix;
    else delete state.atlasRemix;
    window.history.replaceState(state, '');
    notebook.open = false;
    if (next.atlasRemix) {
      openRemix({record: next, savedRecord: structuredClone(next), dirty: false, text: ''});
    } else {
      stashRemix();
      remix = null;
      remixMessage.hidden = true;
      resetConversation();
      openRecord(next, false, {keepPrompt: true});
    }
    showHistory(readLibrary());
    focusResult();
  }

  function showHistory(library) {
    history.replaceChildren();
    const records = library.records.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (!records.length) history.append(element('p', '保存后可在这里继续编辑。', 'idea-note'));
    for (const record of records) {
      const button = element('button', undefined, 'idea-history-item');
      button.type = 'button';
      button.append(element('strong', record.proposal.app?.name ?? record.proposal.topic),
        element('span', record.status === 'submitted' ? '已提交' : '草稿', 'idea-note'));
      if (record.id === current?.id) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => {
        if (hasUnsavedChanges()) {
          warnUnsaved();
          return;
        }
        try {
          const latest = readLibrary();
          const next = latest.records.find(item => item.id === record.id);
          if (!next) {
            showHistory(latest);
            announce('这份方案已不在本地库中。', true);
            return;
          }
          openSavedRecord(next);
        } catch {
          announce('无法读取本地方案。请检查浏览器的存储设置。', true);
        }
      });
      history.append(button);
    }
  }

  function updateRemixHighlight(revealId) {
    if (!remix) return;
    for (const branch of graph.querySelectorAll('[data-direction-id]')) {
      const id = branch.dataset.directionId;
      const selected = Boolean(remix.selected?.has(id));
      branch.classList.toggle('idea-graph-selected', selected);
      if (selected && id === revealId) scrollMessageIntoView(branch, 'start');
    }
  }

  function drawGraph() {
    graph.classList.toggle('idea-remix-graph', Boolean(remix));
    window.ideaGraph.render(graph, current.proposal, {addTo: remix ? undefined : additions.addTo});
    updateRemixHighlight();
    updateMapSummary();
  }

  function editField(parent, label, value, maxLength, commit) {
    const wrapper = element('label');
    const input = element('input');
    input.type = 'text';
    input.value = value;
    input.maxLength = maxLength;
    input.required = true;
    wrapper.append(element('span', label), input);
    input.addEventListener('input', () => {
      const text = input.value.trim();
      input.setCustomValidity(text ? '' : '请填写' + label);
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      if (saveFeedback) saveFeedback.textContent = '';
      dirty = true;
      showSaveState();
      if (text) {
        commit(text);
        drawGraph();
        cacheDraft();
      }
    });
    parent.append(wrapper);
  }

  function showEditor(proposal) {
    editor.replaceChildren();
    proposal.directions.forEach((direction, index) => {
      const group = element('fieldset', undefined, 'idea-editor-group');
      group.append(element('legend', '分类 ' + (index + 1)));
      editField(group, '数据分类名称', direction.name, 60, value => { direction.name = value; });
      for (const dataset of direction.datasets) {
        if (dataset.sourceId || dataset.externalSource || dataset.matchStatus === 'catalog') {
          group.append(element('p', '目录来源 · ' + dataset.name, 'idea-note'));
          continue;
        }
        const fields = element('div', undefined, 'idea-editor-fields');
        editField(group, dataset.kind === 'model' ? '数据集名称' : '建议数据集', dataset.name, 80, value => { dataset.name = value; });
        dataset.fields.forEach((field, position) => {
          editField(fields, '字段 ' + (position + 1), field, 48, value => { dataset.fields[position] = value; });
        });
        group.append(fields);
      }
      editor.append(group);
    });
  }

  function showMatches(proposal) {
    matches.replaceChildren();
    matches.parentElement.hidden = !proposal.matches.length;
    for (const match of proposal.matches) {
      const row = element('div', undefined, 'idea-match');
      const title = element('a', match.name + ' · ' + match.direction);
      title.href = /^#app\/[\w-]+\/\d+$/.test(match.href) ? match.href :
        '#app/' + encodeURIComponent(match.appId) + '/' + Number(match.directionId);
      row.append(confirmNavigation(title));
      if (match.matchedTerms?.length) row.append(element('p', '相关词 · ' + match.matchedTerms.join('、'), 'idea-match-meta'));
      matches.append(row);
    }
  }

  function openRecord(record, unsaved = false, {keepPrompt = false} = {}) {
    stopRequest();
    additions.reset();
    current = record;
    dirty = unsaved;
    thread.hidden = userMessage.hidden = false;
    updateChatLayout();
    userText.textContent = record.proposal.prompt;
    if (!conversation && !keepPrompt) prompt.value = '';
    resultTitle.textContent = record.proposal.app?.name ?? record.proposal.topic;
    resultOrigin.hidden = record.proposal.origin !== 'local';
    description.textContent = record.proposal.app?.description ?? record.proposal.prompt;
    if (saveFeedback) saveFeedback.textContent = '';
    const editDetails = find('idea-edit-details');
    editDetails.open = false;
    editDetails.hidden = Boolean(remix);
    showEditor(record.proposal);
    showMatches(record.proposal);
    drawGraph();
    result.hidden = false;
    showSaveState();
    if (record.proposal.app) showConfirmedApp();
    else showReview();
  }

  function focusResult() {
    const heading = actions.hidden ? reviewTitle : resultTitle;
    heading.focus({preventScroll: true});
    scrollMessageIntoView(heading, 'start');
  }

  function markInvalid(input, message, region = status) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', region.id);
    announce(message, true, region);
    focusField(input);
  }

  function setIdentity(app, editing = false) {
    const name = app?.name || '';
    const text = app?.description || '';
    appName.value = appName.defaultValue = name;
    appDescription.value = appDescription.defaultValue = text;
    reviewTitle.textContent = name || '填写 APP 信息';
    proposedDescription.textContent = text;
    appFields.hidden = !editing;
    appName.required = appDescription.required = editing;
    appEdit.hidden = editing;
    appCancel.hidden = !editing || !app;
    confirm.textContent = '确认 App 名称';
    appReview.hidden = false;
    updateComposer();
    for (const input of [appName, appDescription]) {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
    announce('', false, appFeedback);
  }

  function showReview() {
    additions.reset();
    additionsRoot.hidden = true;
    const {proposal} = current;
    thread.hidden = proposalMessage.hidden = false;
    setIdentity(proposal.app ?? window.ideaEngine.suggestApp(proposal.prompt, proposal), true);
    result.hidden = !proposal.app && !current.updatedAt;
    resultDetails.hidden = result.hidden;
    actions.hidden = resultEdit.hidden = regenerateActions.hidden = true;
    reviewActions.hidden = false;
  }

  function showConfirmedApp() {
    additionsRoot.hidden = Boolean(remix);
    const {app} = current.proposal;
    resultTitle.textContent = app.name;
    description.textContent = app.description;
    appReview.hidden = true;
    result.hidden = resultDetails.hidden = actions.hidden = false;
    resultEdit.hidden = Boolean(remix);
    regenerateActions.hidden = Boolean(remix) || !current.updatedAt;
    proposalMessage.hidden = !conversation;
    if (conversation) {
      reviewTitle.textContent = app.name;
      proposedDescription.textContent = app.description;
      reviewActions.hidden = appFields.hidden = true;
      appReview.hidden = false;
    }
    drawGraph();
  }

  function scrollMessageIntoView(target, block = 'nearest') {
    if (!viewport.contains(target)) return;
    const pane = viewport.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const inset = 8;
    const top = rect.top - pane.top - inset;
    const bottom = rect.bottom - pane.bottom + inset;
    if (block === 'start' || top < 0) viewport.scrollTop += top;
    else if (bottom > 0) viewport.scrollTop += Math.min(top, bottom);
  }

  function focusField(target) {
    target.focus({preventScroll: true});
    scrollMessageIntoView(target);
  }

  function reveal(target) {
    if (section.hidden) return;
    if (target.getAttribute('tabindex') !== '-1') target.setAttribute('tabindex', '-1');
    focusField(target);
  }

  function revealReply(target, trigger) {
    const active = document.activeElement;
    if (active === prompt && prompt.value.trim()) return;
    if (active === trigger || active === document.body || active === section) reveal(target);
  }

  function stopRequest() {
    section.querySelector('.idea-function-review')?.remove();
    riskRequest?.abort();
    requestController?.abort();
    requestController = null;
  }

  async function modelRequest(path, payload, signal) {
    if (window.AtlasZionAI?.hosted) {
      const task = path.startsWith('/api/discovery-') ? path.slice(5) : path === '/api/idea-proposal' ? 'PROPOSAL_PROMPT' : 'MODELS_PROMPT';
      return window.AtlasZionAI.generate(task, payload, signal);
    }
    const response = await fetch(path, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', ...window.atlasSms.headers()},
      body: JSON.stringify(payload),
      signal: AbortSignal.any([signal, AbortSignal.timeout(path.startsWith('/api/discovery-') ? 65000 : 30000)])
    });
    if (!response.ok) {
      if (response.status === 401) {
        window.atlasSms.open();
        const error = new Error('请先短信登录');
        error.name = 'LoginRequired';
        throw error;
      }
      const errorBody = await response.json().catch(() => null);
      if (errorBody?.error?.message) throw new Error(errorBody.error.message);
      if (response.status === 405 || response.status === 404) {
        throw new Error('当前站点的 AI 接口未接通，可使用本地建议或手动填写。');
      }
      throw new Error('AI 接口请求失败（HTTP ' + response.status + '），请稍后重试。');
    }
    const json = await response.json();
    return json;
  }

  async function waitForGeneration(region, initial, controller, limit, work) {
    const {signal} = controller;
    const start = Date.now();
    const message = element('span',initial);
    const elapsed = element('span');
    elapsed.setAttribute('aria-hidden','true');
    region.replaceChildren(message,elapsed);
    region.dataset.error = 'false';
    region.dataset.pending = 'true';
    const tick = setInterval(() => {
      const seconds = Math.floor((Date.now()-start)/1000);
      if (seconds >= 5) elapsed.textContent = ' · '+(seconds >= 15 ? '无需重复提交，已等待 ' : '已等待 ')+seconds+' 秒';
    },1000);
    const deadline = setTimeout(() => controller.abort(new DOMException('请求超时','TimeoutError')),limit);
    let onAbort;
    const cancelled = new Promise((_,reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort',onAbort,{once:true});
    });
    try {
      return await Promise.race([cancelled,work(text => {
        signal.throwIfAborted();
        message.textContent = text;
      })]);
    } finally {
      clearInterval(tick);
      clearTimeout(deadline);
      signal.removeEventListener('abort',onAbort);
      if (message.parentNode === region) {
        region.replaceChildren();
        delete region.dataset.pending;
      }
    }
  }

  function resetGeneration({button, fallback, status}) {
    button.hidden = button.disabled = fallback.disabled = false;
    fallback.hidden = true;
    announce('', false, status);
    delete status.dataset.pending;
  }

  function resetConversation() {
    restoreResultPosition();
    closeRiskChat();
    riskRequest?.abort();
    riskRequest = null;
    additions.reset();
    stopRequest();
    proposing = false;
    conversation = null;
    shortcuts.open = false;
    thread.querySelectorAll('.idea-message-snapshot').forEach(node => node.remove());
    userMessage.hidden = proposalMessage.hidden = references.hidden = true;
    appReview.hidden = analysisActions.hidden = true;
    analysisStatus.textContent = '';
    delete analysisStatus.dataset.pending;
    reviewActions.hidden = false;
    resetGeneration(referenceGeneration);
    resetGeneration(savedGeneration);
  }

  function appendRevision(state, instruction) {
    if (!appReview.hidden || !analysisActions.hidden) {
      const preceding = element('div', undefined, 'idea-message idea-message-assistant idea-message-snapshot');
      preceding.dataset.speaker = 'assistant';
      const bubble = element('div', undefined, 'idea-bubble');
      if (appReview.hidden) bubble.append(element('p', analysisStatus.textContent));
      else bubble.append(element('strong', state.draft.name), element('p', state.draft.description));
      preceding.append(element('p', 'AI 助手', 'idea-speaker'), bubble);
      thread.insertBefore(preceding, proposalMessage);
    }
    const message = element('div', undefined, 'idea-message idea-message-user idea-message-snapshot');
    message.dataset.speaker = 'user';
    message.append(element('p', '你', 'idea-speaker'), element('p', instruction, 'idea-bubble'));
    thread.insertBefore(message, proposalMessage);
  }

  async function requestProposal(state, instruction = '') {
    stopRequest();
    const trigger = document.activeElement;
    const controller = new AbortController();
    requestController = controller;
    proposing = true;
    updateComposer();
    state.lastRevision = instruction;
    const payload = {prompt: state.prompt};
    if (instruction) Object.assign(payload, {
      revision: instruction, title: state.draft.name, subtitle: state.draft.description
    });
    proposalMessage.hidden = false;
    appReview.hidden = analysisActions.hidden = true;

    try {
      const response = await waitForGeneration(analysisStatus,instruction ? '正在根据补充说明修改应用方向…' : '正在整理应用名称和简介…',controller,90000,() => {
        scrollMessageIntoView(analysisStatus);
        return modelRequest('/api/idea-proposal',payload,controller.signal);
      });
      if (requestController !== controller) return;
      const app = {name: response.title, description: response.subtitle};
      if (!validApp(app)) throw new Error('GLM 返回的名称或描述不完整。');
      state.initialDraft ??= app;
      state.draft = app;
      announce('', false, analysisStatus);
      setIdentity(app);
      revealReply(reviewTitle, trigger);
    } catch (error) {
      if (requestController !== controller) return;
      if (error.name === 'LoginRequired' && !prompt.value) prompt.value = instruction || state.prompt;
      const message = error.name === 'TimeoutError' ? '解析超时，请重试或手动填写。' :
        error instanceof SyntaxError || error instanceof TypeError ? '暂时无法连接 GLM，请重试或手动填写。' :
        error.message;
      announce(message, true, analysisStatus);
      localProposal.hidden = Boolean(instruction);
      analysisActions.hidden = false;
      revealReply(analysisStatus, trigger);
    } finally {
      if (requestController === controller) {
        requestController = null;
        proposing = false;
        updateComposer();
        delete analysisStatus.dataset.pending;
      }
    }
  }

  function startConversation(request, context = null) {
    if (hasUnsavedChanges()) {
      warnUnsaved();
      return;
    }
    resetConversation();
    current = null;
    dirty = false;
    result.hidden = true;
    history.querySelector('[aria-current]')?.removeAttribute('aria-current');
    window.ideaPlaces?.close();
    conversation = {prompt: request, context};
    userText.textContent = request;
    thread.hidden = userMessage.hidden = false;
    prompt.value = '';
    updateChatLayout();
    announce('');
    requestProposal(conversation);
  }

  function warnUnsaved() {
    announce('当前方案还有未保存的改动。请先保存草稿，或选择「新建方案」。', true);
  }

  function showReferences(state) {
    references.hidden = false;
    const {draft, initialDraft} = state;
    state.placeQuery = draft.name === initialDraft?.name && draft.description === initialDraft?.description
      ? state.prompt : draft.description;
    openPlaces.hidden = !window.ideaPlaces?.categoryFor(state.placeQuery);
  }

  function makeRecord(state, models, origin, placeDirections) {
    const fromPlaces = placeDirections ?? window.ideaPlaces?.proposalSources({
      title: state.draft.name, subtitle: state.draft.description
    }, state.context) ?? [];
    const proposal = {
      prompt: state.prompt, topic: state.draft.name, app: {...state.draft}, origin,
      directions: [...fromPlaces, ...models], matches: []
    };
    if (!validProposal(proposal)) throw new Error('返回的模型或数据集不完整，请重试。');
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    return {id, status: 'draft', updatedAt: null, proposal};
  }

  openPlaces.addEventListener('click', () => {
    if (conversation) window.ideaPlaces?.searchPrompt(conversation.placeQuery, openPlaces);
  });

  function reviewFunctions(record, sourceRecord, feedback) {
    const form = element('form', undefined, 'idea-function-review');
    const choices = element('fieldset');
    choices.append(element('legend', '需要哪些功能？'));
    form.setAttribute('aria-label', '确认功能分类');
    const inputs = [];
    const rows = element('div');
    const submit = element('button', '确认提交', 'idea-primary');
    submit.type = 'submit';
    function updateSubmit() {
      const editing = rows.querySelector('.idea-class-editor');
      submit.disabled = Boolean(editing || addField.value.trim() || !inputs.some(input => input.checked));
    }

    function editor(direction, commit, cancel) {
      const line = element('div', undefined, 'idea-class-editor');
      const field = element('input');
      field.type = 'text';
      field.maxLength = 60;
      field.value = direction?.name || '';
      field.placeholder = '点击输入自定义分类';
      field.setAttribute('aria-label', direction ? '编辑分类名称' : '自定义分类名称');
      const ok = element('button', '确认');
      ok.type = 'button';
      ok.disabled = !field.value.trim();
      function accept() {
        const name = field.value.trim();
        const key = value => value.normalize('NFKC').trim().toLowerCase();
        if (!name || record.proposal.directions.some(item => item !== direction && key(item.name) === key(name))) {
          field.setCustomValidity(name ? '已有同名分类，请换一个名称。' : '请输入分类名称。');
          field.reportValidity();
          return;
        }
        field.setCustomValidity('');
        commit(name);
        updateSubmit();
      }
      ok.addEventListener('click', accept);
      field.addEventListener('input', () => {
        field.setCustomValidity('');
        ok.disabled = !field.value.trim();
        updateSubmit();
      });
      field.addEventListener('keydown', event => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter') { event.preventDefault(); accept(); }
        if (event.key === 'Escape' && cancel) { event.preventDefault(); cancel(); }
      });
      line.append(field, ok);
      if (cancel) {
        const back = element('button', '取消');
        back.type = 'button';
        back.addEventListener('click', cancel);
        line.append(back);
      }
      return {line, field};
    }

    function appendChoice(direction) {
      const row = element('div', undefined, 'idea-class-row');
      const label = element('label');
      const input = element('input');
      input.type = 'checkbox';
      input.checked = true;
      inputs.push(input);
      const name = element('span', direction.name);
      label.append(input, name);
      const origins = direction.origins || (direction.id === 'public-directory' ? ['catalog'] : ['local']);
      for (const origin of origins) label.append(element('small', {ai:'AI 构思', catalog:'数据集归纳', local:'本地建议', manual:'人工输入'}[origin]));
      const pen = element('button');
      pen.type = 'button';
      pen.dataset.icon = 'pen';
      function restore() {
        pen.setAttribute('aria-label', '编辑分类：' + direction.name);
        pen.title = '编辑分类名称';
        row.replaceChildren(label, pen);
      }
      pen.addEventListener('click', () => {
        const finish = () => { restore(); updateSubmit(); pen.focus(); };
        const edit = editor(direction, value => {
          if (direction.name !== value && !origins.includes('manual') && !direction.renamed) {
            direction.renamed = true;
            label.append(element('small', '人工修改'));
          }
          direction.name = name.textContent = value;
          finish();
        }, finish);
        row.replaceChildren(edit.line);
        updateSubmit();
        edit.field.focus();
        edit.field.select();
      });
      restore();
      rows.append(row);
    }
    record.proposal.directions.forEach(appendChoice);
    const {line: addLine, field: addField} = editor(null, name => {
      const direction = {id:crypto.randomUUID(), name, origins:['manual'], datasets:[]};
      record.proposal.directions.push(direction);
      appendChoice(direction);
      addField.value = '';
      addField.dispatchEvent(new Event('input'));
      addField.focus();
    });
    choices.append(rows, addLine);
    form.append(choices, submit);
    form.addEventListener('change', updateSubmit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (current !== sourceRecord || submit.disabled) return;
      if (sourceRecord && hasUnsavedChanges()) { announce('请先保存改动，再重新生成。', true, feedback); return; }
      record.proposal.directions = record.proposal.directions.filter((_, index) => inputs[index].checked);
      if (sourceRecord) resetConversation();
      form.remove();
      openRecord(record, true, {keepPrompt: Boolean(sourceRecord)});
      references.hidden = true;
      reveal(resultTitle);
    });
    feedback.after(form);
    announce('', false, feedback);
    reveal(choices);
  }

  let riskRequest;
  const report = find('idea-risk-result');
  thread.append(report);
  report.setAttribute('role', 'log');
  report.setAttribute('aria-label', '方案风险对话');
  function updateMapSummary() {
    riskRequest?.abort();
    riskRequest = null;
    const button = find('idea-risk-button');
    report.replaceChildren();
    for (const turn of current.riskChat ?? []) {
      report.append(chatMessage('user', turn.question), chatMessage('assistant', turn.answer));
    }
    button.disabled = Boolean(remix && (!remix.selected?.size || proposing));
    const groups = current.proposal.directions;
    const tables = groups.flatMap(group => group.datasets);
    const missing = tables.filter(t => !t.sourceId && !t.externalSource && !t.catalogUrl).length;
    find('idea-map-summary').textContent = '已生成 · ' + groups.map(g => g.name).join('、') +
      '。共 ' + tables.length + ' 项数据需求，' + missing + ' 项待匹配。';
  }

  find('idea-risk-button').addEventListener('click', async event => {
    if (!remix) updateMapSummary();
    openRiskChat(event.currentTarget);
    if (remix) await sendRemix(riskQuestion, false);
    else await sendRisk(riskQuestion);
  });

  async function sendRisk(question, fromComposer = false) {
    const button = find('idea-risk-button');
    const record = current;
    const controller = new AbortController();
    riskRequest?.abort();
    riskRequest = controller;
    button.disabled = true;
    updateComposer();
    const previous = report.innerText.slice(-6000);
    const response = chatMessage('assistant', '正在分析所选功能和数据依据…');
    report.append(chatMessage('user', question), response);
    const bubble = response.querySelector('.idea-bubble');
    scrollMessageIntoView(response);
    try {
      const proposal = record.proposal;
      const categories = proposal.directions.map((group, index) => ({id: 'c' + index, name: group.name,
        datasets: group.datasets.map(t => ({name:t.name, fields:t.fields, region:t.region || t.externalSource?.scope,
          status:t.matchStatus || (t.sourceId || t.externalSource ? 'matched' : 'missing')}))}));
      const reply = await modelRequest('/api/discovery-risk', {idea:proposal.prompt, title:proposal.topic,
        subtitle:proposal.app?.description || proposal.topic, categories, question, history:previous,
        instruction: '结合前文直接回答本轮 question，按 risks 数组逐项给出相关依据及核实方法。'}, controller.signal);
      if (controller.signal.aborted || current !== record) return;
      if (!Array.isArray(reply.risks)) throw new Error('风险结果格式异常，请重试。');
      const items = [];
      for (const risk of reply.risks.slice(0, 6)) {
        const group = categories.find(g => g.id === risk?.categoryId);
        if (!group || typeof risk.tag !== 'string' || typeof risk.detail !== 'string') continue;
        const item = element('div', undefined, 'idea-risk-item');
        item.append(element('small', risk.tag), element('strong', group.name), element('p', risk.detail));
        items.push(item);
      }
      if (reply.risks.length && !items.length) throw new Error('风险未关联到所选分类，请重试。');
      bubble.replaceChildren(...items);
      if (!items.length) bubble.textContent = '基于当前目录信息，未识别出具体风险。';
      if (fromComposer) prompt.value = '';
      (record.riskChat ??= []).push({question, answer: bubble.innerText});
      dirty = true;
      showSaveState();
    } catch (error) {
      if (!controller.signal.aborted && current === record) {
        bubble.textContent = error.message + ' 可以再次发送。';
        if (question !== riskQuestion) prompt.value = question;
      }
    } finally {
      if (riskRequest === controller) {
        riskRequest = null;
        button.disabled = false;
        updateComposer();
        if (riskActive()) {
          scrollMessageIntoView(response, 'start');
          if (document.activeElement === riskBack) focusField(prompt);
        }
      }
    }
  }

  async function generateGraph(state, generation, {useLocal = false, sourceRecord = null} = {}) {
    const {button, fallback, status: feedback} = generation;
    if (!state?.draft || button.disabled || current !== sourceRecord) return;
    if (sourceRecord && hasUnsavedChanges()) {
      announce('请先保存当前改动，再重新生成。', true, feedback);
      return;
    }

    const trigger = document.activeElement;
    stopRequest();
    const controller = new AbortController();
    requestController = controller;
    button.disabled = fallback.disabled = true;
    fallback.hidden = true;
    let needsModel = !useLocal;
    try {
      const request = {title: state.draft.name, subtitle: state.draft.description, idea: state.prompt};
      const directions = await waitForGeneration(feedback,'正在读取本地数据目录…',controller,180000,stage => {
        if (useLocal) return window.ideaEngine.matchModels(window.ideaEngine.localModels(request),request);
        return window.ideaEngine.discoverFunctions(request,controller.signal,(path,payload,signal) => {
          const labels = {
            '/api/discovery-search':'正在为这个方案查找目录检索词…',
            '/api/idea-models':'正在整理方案需要的功能和数据…',
            '/api/discovery-classify':'正在核对候选数据集并整理功能分类…'
          };
          stage(labels[path] || '正在整理功能分类…');
          return modelRequest(path,payload,signal);
        });
      });
      if (requestController !== controller) return;
      if (!directions.length) throw new Error('本地目录暂无适用的分类，请补充具体功能后重试。');
      needsModel = false;
      const record = makeRecord(state, directions, useLocal ? 'local' : 'glm');
      reviewFunctions(record, sourceRecord, feedback);
    } catch (error) {
      if (requestController !== controller) return;
      fallback.hidden = !(needsModel || useLocal);
      announce(error.name === 'TimeoutError' ? '等待超时。可以重新检索，或使用本地目录继续。' :
        error instanceof SyntaxError || error instanceof TypeError ? '暂时无法生成星图，请重试。' :
        error.message, true, feedback);
    } finally {
      if (requestController === controller) {
        requestController = null;
        button.disabled = fallback.disabled = false;
        delete feedback.dataset.pending;
      }
    }
  }

  function regenerateGraph(useLocal) {
    if (!current?.updatedAt || !validApp(current.proposal.app)) return;
    const state = {prompt: current.proposal.prompt, draft: {...current.proposal.app}};
    generateGraph(state, savedGeneration, {useLocal, sourceRecord: current});
  }

  fromScratch.addEventListener('click', () => generateGraph(conversation, referenceGeneration));
  localGraph.addEventListener('click', () => generateGraph(conversation, referenceGeneration, {useLocal: true}));
  savedGeneration.button.addEventListener('click', () => regenerateGraph(false));
  savedGeneration.fallback.addEventListener('click', () => regenerateGraph(true));

  for (const [input, message] of [[appName, '请填写 APP 名称。'], [appDescription, '请填写一句话描述。']]) {
    input.addEventListener('invalid', () => markInvalid(input, message, appFeedback));
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      announce('', false, appFeedback);
      resetNewButton();
    });
  }

  appReview.addEventListener('submit', event => {
    event.preventDefault();
    if (appReview.hidden || (!current && !conversation)) return;
    const app = {name: appName.value.trim(), description: appDescription.value.trim().replace(/\s+/g, ' ')};
    if (!validText(app.name) || app.name.length > appName.maxLength) {
      markInvalid(appName, '请填写 48 字以内的 APP 名称。', appFeedback);
      return;
    }
    if (!validText(app.description) || app.description.length > appDescription.maxLength) {
      markInvalid(appDescription, '请填写 160 字以内的描述。', appFeedback);
      return;
    }
    if (current) {
      const previous = current.proposal.app;
      dirty ||= app.name !== previous?.name || app.description !== previous?.description;
      current.proposal.app = app;
      if (conversation) conversation.draft = app;
      showSaveState();
      showConfirmedApp();
      reveal(resultTitle);
      return;
    }
    conversation.draft = app;
    conversation.confirmed = true;
    setIdentity(app);
    reviewActions.hidden = true;
    showReferences(conversation);
    reveal(referencesTitle);
    generateGraph(conversation, referenceGeneration);
  });

  appEdit.addEventListener('click', () => {
    setIdentity(conversation.draft, true);
    focusField(appName);
  });
  resultEdit.addEventListener('click', () => {
    if (savedGeneration.button.disabled) stopRequest();
    resetGeneration(savedGeneration);
    showReview();
    focusField(appName);
  });
  appCancel.addEventListener('click', () => {
    if (current) {
      showConfirmedApp();
      focusField(resultEdit);
    } else {
      setIdentity(conversation.draft);
      focusField(appEdit);
    }
  });

  find('idea-retry').addEventListener('click', () => {
    if (conversation) requestProposal(conversation, conversation.lastRevision);
  });
  localProposal.addEventListener('click', () => {
    if (!conversation) return;
    conversation.draft = window.ideaEngine.suggestApp(conversation.prompt);
    conversation.initialDraft ??= conversation.draft;
    analysisActions.hidden = true;
    announce('已为你整理本地建议，可以修改后确认。', false, analysisStatus);
    setIdentity(conversation.draft);
    reveal(reviewTitle);
  });
  find('idea-manual').addEventListener('click', () => {
    analysisActions.hidden = true;
    announce('', false, analysisStatus);
    setIdentity(conversation?.draft, true);
    focusField(appName);
  });
  let checkingLogin = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (checkingLogin || proposing || additions.active() || (remix && !remix.selected?.size)) return;
    const suggest = event.submitter === assistEdit && remix?.method && !riskActive();
    const request = prompt.value.trim() || (suggest ? '根据当前方案' + remix.method.label : '');
    if (!request || request.length > prompt.maxLength) {
      markInvalid(prompt, '请填写 ' + prompt.maxLength + ' 字以内的内容。');
      return;
    }
    if (riskActive()) {
      if (riskRequest) return;
      if (remix) {
        sendRemix(request, true);
      } else {
        sendRisk(request, true);
      }
      return;
    }
    if (remix) {
      if (!remix.method && /^(?:请|帮我|请帮我)?(?:把|将)?(?:这两个|这几个|这些|所选|选中|选中的)?(?:分类|主题|分组)?(?:合在一起|合并在一起|合并到一起|合并成一个|合为一个|合并)(?:分类|主题|分组)?[吧。！!]?$/u.test(request.trim())) {
        if (remix.selected.size < 2) announce('请先选中至少两个分类，再合并。', true);
        else mergeSelectedGroups(undefined, request);
      } else if (!remix.method) sendRemix(request);
      else if (event.submitter === assistEdit) sendRemix(request, true, remix.method);
      else applyRemixEdit(request);
      return;
    }
    checkingLogin = true;
    send.disabled = true;
    try {
      if (!await window.atlasSms.ready()) return;
    } catch (error) {
      announce(error.message,true);
      return;
    } finally {
      checkingLogin = false;
      updateComposer();
    }
    if (prompt.value.trim() !== request || section.hidden) return;
    if (!canRevise()) {
      startConversation(request);
      return;
    }
    if (hasUnsavedChanges()) {
      announce('请先完成名称和描述的编辑，再继续对话。', true);
      return;
    }
    appendRevision(conversation, request);
    prompt.value = '';
    announce('');
    requestProposal(conversation, request);
  });

  prompt.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
        event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!proposing && prompt.value.trim()) form.requestSubmit(send);
  });

  const shortcutModels = {
    tutoring: {name: '儿童辅导平台', description: '查看杭州儿童辅导机构的区县与培训类别。'},
    fishing: {name: '附近钓点地图', description: '查看杭州垂钓点的位置、钓位与指定岸段。'}
  };
  for (const button of shortcuts.querySelectorAll('[data-idea-model]')) {
    button.addEventListener('click', () => {
      if (hasUnsavedChanges()) {
        warnUnsaved();
        shortcuts.querySelector('summary').focus();
        return;
      }
      const category = button.dataset.ideaModel;
      const draft = shortcutModels[category];
      const directions = window.ideaPlaces.modelDirections(category);
      const record = makeRecord({prompt: draft.description, draft: {...draft}}, [], 'local', directions);
      resetConversation();
      window.ideaPlaces.close();
      history.querySelector('[aria-current]')?.removeAttribute('aria-current');
      announce('');
      openRecord(record, false, {keepPrompt: true});
      const heading = find('idea-map-title');
      heading.focus({preventScroll: true});
      scrollMessageIntoView(heading, 'start');
    });
  }

  find('idea-places-plan').addEventListener('click', () => {
    const request = window.ideaPlaces?.planRequest();
    if (request) startConversation(request.prompt, request.context);
  });

  prompt.addEventListener('invalid', () => markInvalid(prompt, '请先写下你想探索的数据问题。'));
  prompt.addEventListener('input', () => {
    prompt.removeAttribute('aria-invalid');
    prompt.removeAttribute('aria-describedby');
    if (remix && !riskActive()) { remix.text = prompt.value; cacheDraft(); }
  });
  section.querySelectorAll('[data-idea-example]').forEach(button => {
    button.addEventListener('click', () => {
      prompt.value = button.dataset.ideaExample || button.textContent.trim();
      prompt.dispatchEvent(new Event('input'));
      prompt.focus();
    });
  });

  function resetAssistant() {
    stashRemix();
    remix = null;
    remixMessage.hidden = true;
    resetNewButton();
    draftStatus.textContent = '';
    resetConversation();
    window.ideaPlaces?.close();
    current = null;
    dirty = false;
    prompt.value = '';
    prompt.dispatchEvent(new Event('input'));
    notebook.open = false;
    thread.hidden = result.hidden = true;
    updateChatLayout();
    history.querySelector('[aria-current]')?.removeAttribute('aria-current');
    announce('');
  }

  newIdea.addEventListener('click', () => {
    if (hasUnsavedChanges() && !discardRequested) {
      discardRequested = true;
      newIdea.textContent = '放弃改动并新建';
      announce('当前方案尚未保存。可以先确认并保存，或再次点击以放弃改动。', true);
      return;
    }
    forgetDraft();
    const handoff = window.history.state?.atlasRemix;
    if (handoff) {
      remixSessions.delete(handoff.id);
      remix = null;
      replaceRemixHandoff(null);
    }
    setPendingRemix(null);
    resetAssistant();
    prompt.focus();
    if (handoff) refreshAssistantRoute();
  });

  async function persist(submitting) {
    if (section.inert) return;
    if (!current || actions.hidden || !validApp(current.proposal.app)) return;
    const invalid = [...editor.querySelectorAll('input')].find(input => !input.value.trim());
    if (invalid) {
      const disclosure = invalid.closest('details');
      if (disclosure) disclosure.open = true;
      markInvalid(invalid, '请填写方案中的空白名称或字段。', saveFeedback);
      return;
    }
    if (!accountCases.signedIn) {
      signingIn = true;
      accountCases.signInToSave();
      return;
    }
    try {
      const library = readLibrary();
      const existing = library.records.find(record => record.id === current.id);
      if (existing && existing.updatedAt !== current.updatedAt && !accountCases.hasUnconfirmed(current.id)) {
        announce('这份方案已在另一标签页更新。当前改动尚未保存。', true, saveFeedback);
        return;
      }
      const editingRecord = current;
      const record = {
        ...editingRecord,
        status: submitting ? 'submitted' : dirty ? 'draft' : current.status,
        updatedAt: new Date().toISOString()
      };
      const records = [...library.records.filter(item => item.id !== record.id), record];
      const focusSavedState = submitting && document.activeElement === submit;
      section.inert = true;
      announce('正在保存到账户…', false, saveFeedback);
      record.updatedAt = await accountCases.save(structuredClone(record), accountCases.records.get(record.id)?.revision || 0);
      if (current !== editingRecord) {
        showHistory(readLibrary());
        return;
      }
      forgetDraft();
      current = record;
      dirty = false;
      if (remix) {
        stashRemix();
        remix.savedRecord = structuredClone(record);
      }
      section.inert = false;
      showHistory({records});
      showSaveState();
      if (pendingRemix) setPendingRemix(pendingRemix);
      if (focusSavedState) {
        announce('', false, saveFeedback);
        saveState.focus({preventScroll:true});
      } else {
        announce('方案已保存，可在「我的」中查看。', false, saveFeedback);
      }
    } catch (error) {
      announce('账户保存失败。' + error.message, true, saveFeedback);
    } finally { section.inert = false; }
  }

  const leaveDialog = element('dialog');
  leaveDialog.id = 'idea-unsaved-dialog';
  leaveDialog.setAttribute('aria-labelledby', 'idea-unsaved-title');
  const leaveTitle = element('h2', '当前方案未保存');
  leaveTitle.id = 'idea-unsaved-title';
  const keepEditing = element('button', '继续编辑');
  keepEditing.autofocus = true;
  const saveBeforeLeaving = element('button', '保存草稿');
  const leaveActions = element('div', undefined, 'idea-bubble-actions');
  const discardAndLeave = element('button', '放弃更改并离开');
  leaveActions.append(keepEditing, saveBeforeLeaving, discardAndLeave);
  leaveDialog.append(leaveTitle, element('p', '请先保存方案，再切换页面。'), leaveActions);
  document.body.append(leaveDialog);
  keepEditing.onclick = () => leaveDialog.close();
  saveBeforeLeaving.onclick = () => { leaveDialog.close(); persist(false); };

  let requestedNavigation;
  discardAndLeave.onclick = () => {
    const navigate = requestedNavigation;
    if (!navigate) return;
    leaveDialog.close();
    forgetDraft();
    if (remix) remixSessions.delete(remix.record.atlasRemix.id);
    remix = null;
    setPendingRemix(null);
    resetAssistant();
    const state = {...window.history.state};
    delete state.atlasRemix;
    delete state.workingDraft;
    delete state.draftSlot;
    window.history.replaceState(state,'');
    editorRouteActive = false;
    navigate();
  };
  leaveDialog.addEventListener('close',() => { if (!leaveDialog.open) requestedNavigation = null; });

  let signingIn = false;
  let editorRouteActive = location.hash === '#idea';
  function guardActive() {
    return !signingIn && !section.hidden && hasUnsavedChanges();
  }
  function promptToStay(navigate) {
    if (leaveDialog.open) return;
    requestedNavigation = navigate;
    const unfinished = !current || actions.hidden || additions.active() ||
      Boolean(remix?.text.trim() && remix.text !== remix.method?.initial);
    saveBeforeLeaving.hidden = unfinished;
    leaveDialog.querySelector('p').textContent = '离开后，本次未保存的更改将丢失。';
    if (!leaveDialog.open) leaveDialog.showModal();
  }
  window.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!guardActive() || !link || link.target === '_blank' || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.href === location.href) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const url = link.href;
    promptToStay(() => location.assign(url));
  }, true);
  window.addEventListener('beforeunload', event => {
    if (guardActive()) { cacheDraft(); event.preventDefault(); event.returnValue = ''; }
  });
  function guardHistory(event) {
    if (location.hash === '#idea') { editorRouteActive = true; return; }
    if (!editorRouteActive || signingIn || !hasUnsavedChanges()) {
      editorRouteActive = false;
      return;
    }
    event.stopImmediatePropagation();
    const state = current ? {workingDraft:current.atlasRemix?.id ?? current.id, draftSlot:writerId + '.' + current.id} : {};
    if (current?.atlasRemix) state.atlasRemix = current.atlasRemix;
    window.history.pushState(state, '', '#idea');
    refreshAssistantRoute();
    promptToStay(() => window.history.back());
  }
  window.navigation?.addEventListener('navigate', event => {
    if (!guardActive() || !event.cancelable || !event.destination.sameDocument ||
        new URL(event.destination.url).hash === '#idea') return;
    event.preventDefault();
    const {url,key} = event.destination;
    const type = event.navigationType;
    promptToStay(() => {
      if (type === 'traverse' && key) window.navigation.traverseTo(key);
      else if (type === 'replace') location.replace(url);
      else location.assign(url);
    });
  });
  window.addEventListener('popstate', guardHistory, true);
  window.addEventListener('hashchange', guardHistory, true);

  save.addEventListener('click', () => persist(false));
  submit.addEventListener('click', () => persist(true));

  updateChatLayout();
  try {
    showHistory(readLibrary());
  } catch {
    announce('无法读取本地方案。请检查浏览器的存储设置。', true);
  }
  async function refreshHistory() {
    if (!accountCases.signedIn) return;
    try {
      await accountCases.loadHistory();
      showHistory(readLibrary());
    } catch (error) {
      announce('账户记录读取失败。' + error.message, true);
    }
  }
  notebook.addEventListener('toggle', () => { if (notebook.open) refreshHistory(); });
  window.addEventListener('atlas-account-change', () => {
    const handoff = window.history.state?.atlasRemix;
    if (accountCases.signedIn && remix?.route && !dirty && !remix.text && handoff && location.hash === '#idea') {
      const cached = readDraft(handoff.id);
      if (cached && cached.record.id !== current.id) {
        remixSessions.delete(handoff.id);
        useRemix(handoff);
      }
    }
    cacheDraft();
    refreshHistory();
    updateChatLayout();
  });
  window.addEventListener('atlas-history-change', () => showHistory(readLibrary()));
  window.addEventListener('hashchange', restoreRemix);
  window.addEventListener('popstate', restoreRemix);
  if (accountCases.signedIn) refreshHistory().finally(restoreRemix).catch(() => announce('无法读取账户记录，请稍后重试。', true));
  else restoreRemix();
})();
