'use strict';

/*!
 * Lucide Sparkles and Signpost (ISC License), https://lucide.dev/icons/
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */

const commonCases = document.getElementById('common-cases');
const commonLinks = commonCases?.querySelectorAll('a') ?? [];

function setCommonCaseSelection(route, onMap) {
  for (const link of commonLinks) {
    const current = onMap && link.hash === route;
    if (onMap) link.toggleAttribute('data-selected', current);
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

const setPrimaryNavigation = (() => {
  const nav = document.querySelector('.sections');
  const library = nav.classList.contains('library-dock');
  const atlasPath = library ? 'index.html' : '';
  const archivePath = library ? '' : 'library.html';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'atlas.primary-navigation';

  nav.innerHTML = `
    <span class="desktop-marker" aria-hidden="true" hidden></span>
    <div class="nav-tabs">
      <span class="nav-bubble" aria-hidden="true"></span>
      <a id="atlas-link" href="${atlasPath}#map" data-tab="0">
        <svg class="nav-mobile" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 6.5C9.4 4.7 6.5 4.5 3 5.5V19c3.5-1 6.4-.8 9 1 2.6-1.8 5.5-2 9-1V5.5c-3.5-1-6.4-.8-9 1Zm0 0V20M6 9l3 .5M15 9.5l3-.5"/>
        </svg>
        <svg class="nav-desktop" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/></svg><span class="nav-desktop">数据星图</span><span class="nav-mobile">图册</span>
      </a>
      <a id="cases-nav-link" class="nav-mobile" href="${atlasPath}#apps" data-tab="1">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
          <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.5"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.5"/>
          <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.5"/><rect x="14" y="14" width="6.5" height="6.5" rx="1.5"/>
        </svg><span>案例</span>
      </a>
      <a id="archive-nav-link" class="nav-mobile" href="${archivePath}#topics" data-tab="2">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 13v8"/><path d="M12 3v3"/>
          <path d="M2.354 10.354a1.207 1.207 0 0 1 0-1.708l2.06-2.06A2 2 0 0 1 5.828 6h12.344a2 2 0 0 1 1.414.586l2.06 2.06a1.207 1.207 0 0 1 0 1.708l-2.06 2.06a2 2 0 0 1-1.414.586H5.828a2 2 0 0 1-1.414-.586z"/>
        </svg><span>主题</span>
      </a>
      <a id="mine-nav-link" href="${atlasPath}#mine" data-tab="3">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c.6-4.2 3.3-6.5 7.5-6.5s6.9 2.3 7.5 6.5"/>
        </svg><span>我的</span>
      </a>
    </div>
    <a id="idea-link" href="${atlasPath}#idea">
      <svg class="nav-mobile" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>
        <path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>
      </svg>
        <svg class="nav-desktop" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM7 7h10M7 11h7"/></svg><span class="nav-desktop">AI 助手</span><span class="nav-ask-label">问 AI</span>
    </a>`;

  const marker = nav.querySelector('.desktop-marker');
  const tabs = nav.querySelector('.nav-tabs');
  const mineLink = nav.querySelector('#mine-nav-link');
  const bubble = nav.querySelector('.nav-bubble');
  const assistant = document.getElementById('idea');
  const findLink = id => [...nav.querySelectorAll('a')].find(link => link.id === id);
  const compact = () => getComputedStyle(nav).position === 'fixed';
  let selected;

  function lastSelection() {
    try { return sessionStorage.getItem(storageKey); } catch { return null; }
  }

  function rememberSelection(id) {
    try {
      if (id) sessionStorage.setItem(storageKey, id);
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }

  function placeBubble(id) {
    const tab = findLink(id)?.dataset.tab;
    if (tab !== undefined) tabs.style.setProperty('--nav-tab', tab);
    tabs.toggleAttribute('data-selected', tab !== undefined);
  }

  function renderSelection(id, from, acrossDocuments = false) {
    const mobile = compact();
    const mineParent = mobile ? tabs : nav;
    if (mineLink.parentElement !== mineParent) mineParent.append(mineLink);
    const previous = nav.querySelector('[aria-current]');
    const target = findLink(!mobile && id === 'cases-nav-link' ? 'atlas-link' : id);
    if (previous !== target) {
      previous?.removeAttribute('aria-current');
      target?.setAttribute('aria-current', 'page');
    }
    if (mobile && acrossDocuments && findLink(from) && from !== id && !reduceMotion.matches) {
      tabs.removeAttribute('data-ready');
      placeBubble(from);
      // Establish the previous page's bubble position before transitioning to this page.
      bubble.getBoundingClientRect();
    }
    marker.hidden = mobile || !target || !target.offsetHeight;
    if (!marker.hidden) {
      marker.style.translate = `0 ${target.offsetTop}px`;
      marker.style.height = `${target.offsetHeight}px`;
    }
    tabs.setAttribute('data-ready', '');
    placeBubble(id);
  }

  function select(id) {
    if (selected === id) return;
    const previous = selected === undefined ? lastSelection() : selected;
    renderSelection(id, previous, selected === undefined);
    assistant?.toggleAttribute('data-dock-enter', Boolean(compact() && previous && id === 'idea-link'));
    selected = id;
    rememberSelection(id);
  }

  // Same-document navigation should update history without scrolling to a fragment target.
  function followLocalNavigation(event) {
    const link = event.target.closest('a');
    if (!link || !link.getAttribute('href').startsWith('#') || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const oldURL = location.href;
    if (location.hash !== link.hash) {
      history.pushState(null, '', link.hash);
      window.dispatchEvent(new HashChangeEvent('hashchange', {oldURL, newURL: location.href}));
    }
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
  }
  nav.addEventListener('click', followLocalNavigation);
  commonCases?.addEventListener('click', followLocalNavigation);

  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--mobile-nav-height', `${nav.getBoundingClientRect().height}px`);
    renderSelection(selected);
  }).observe(nav, {box: 'border-box'});

  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    renderSelection(selected, lastSelection(), true);
    rememberSelection(selected);
  });

  if (library) select('archive-nav-link');
  return select;
})();
