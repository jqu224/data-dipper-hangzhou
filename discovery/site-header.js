'use strict';
const siteHeader=document.currentScript.parentElement;
siteHeader.innerHTML=`
  <a class="skip-content" href="#main">跳到正文</a>
  <a class="brand" href="index.html#welcome"><svg class="brand-mark" width="37" height="37" aria-hidden="true" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M 55.28 48.32 C 58.16 47.15, 54.36 25.02, 53.95 17.26 A 3.80 3.80 0 0 1 61.54 16.86 C 61.94 24.45, 62.43 45.88, 65.24 47.02 C 67.51 47.93, 80.21 36.37, 84.67 32.21 A 3.50 3.50 0 0 1 89.45 37.33 C 84.91 41.55, 71.00 52.64, 71.97 54.92 C 73.05 57.48, 92.81 54.48, 99.75 54.11 A 3.80 3.80 0 0 1 100.14 61.70 C 93.39 62.06, 74.25 62.44, 73.30 64.97 C 72.73 66.49, 80.18 75.04, 83.08 77.84 A 3.20 3.20 0 0 1 78.64 82.45 C 75.50 79.41, 66.68 70.71, 65.08 71.42 C 62.58 72.53, 64.82 91.99, 65.06 98.85 A 3.70 3.70 0 0 1 57.66 99.11 C 57.43 92.53, 57.63 73.85, 55.17 72.93 C 53.08 72.14, 42.42 83.83, 38.62 87.92 A 3.40 3.40 0 0 1 33.64 83.28 C 37.60 79.04, 48.57 67.00, 47.72 64.84 C 46.61 62.03, 25.36 61.39, 17.84 60.86 A 3.80 3.80 0 0 1 18.37 53.28 C 25.58 53.78, 46.00 56.25, 47.29 53.66 C 47.96 52.32, 41.76 43.74, 39.29 40.90 A 3.10 3.10 0 0 1 43.97 36.83 C 46.61 39.88, 53.79 48.92, 55.28 48.32 Z" fill="currentColor"/>
  <circle cx="89.49" cy="88.48" r="3.4" fill="currentColor"/>
  <circle cx="34.41" cy="30.57" r="2.6" fill="currentColor"/>
</svg><span>数据星图</span></a>
  <div class="header-context"><span id="app-context"></span><button type="button" class="palette-trigger" popovertarget="palette-panel" aria-label="切换配色" title="切换配色"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-.5a1.5 1.5 0 0 1 0-3H17a4 4 0 0 0 4-4c0-4-4-7-9-7Z"/><circle cx="7.5" cy="11" r=".8"/><circle cx="10" cy="7.5" r=".8"/><circle cx="14" cy="7.5" r=".8"/><circle cx="17" cy="10" r=".8"/></svg></button></div>
`;

if (window.name !== 'atlasProjection' || window.parent === window) {
  const projection = document.createElement('a');
  projection.className = 'projection-link';
  projection.textContent = '投屏';
  projection.title = '在新窗口校正投屏比例';
  projection.target = '_blank';
  projection.rel = 'noopener';
  projection.addEventListener('click', refreshProjectionLink);
  window.addEventListener('hashchange', refreshProjectionLink);
  function refreshProjectionLink() {
    const url = new URL('projection.html', location.href);
    if (location.pathname.endsWith('/library.html')) url.searchParams.set('page', 'library');
    url.hash = location.hash;
    projection.href = url.href;
  }
  refreshProjectionLink();
  siteHeader.querySelector('.header-context').append(projection);
}

siteHeader.querySelector('.skip-content').addEventListener('click', event => {
  const main = document.getElementById('main');
  if (!main) return;
  event.preventDefault();
  main.tabIndex = -1;
  main.focus({preventScroll:true});
  main.scrollIntoView({block:'start'});
});

// Keep sticky offsets in sync with font loading, orientation and text wrapping.
function syncHeaderHeight(){
  document.documentElement.style.setProperty('--site-header-height',siteHeader.getBoundingClientRect().height+'px');
}
syncHeaderHeight();
new ResizeObserver(syncHeaderHeight).observe(siteHeader);

function getContentViewport() {
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  const left = viewport?.offsetLeft ?? 0;
  const bottom = top + (viewport?.height ?? innerHeight);
  const navigation = document.querySelector('.sections');
  const dock = navigation?.offsetHeight && getComputedStyle(navigation).position === 'fixed'
    ? navigation.getBoundingClientRect() : null;
  return {
    top: Math.max(top, siteHeader.getBoundingClientRect().bottom),
    bottom: Math.min(bottom, dock?.top ?? bottom),
    left,
    right: left + (viewport?.width ?? innerWidth)
  };
}
