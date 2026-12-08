'use strict';

function confirmNavigation(link) {
  link.setAttribute('data-confirm-navigation', '');
  link.setAttribute('aria-haspopup', 'dialog');
  link.setAttribute('aria-controls', 'navigation-confirm');
  link.setAttribute('aria-expanded', 'false');
  return link;
}

(() => {
  const panel = document.createElement('div');
  panel.id = 'navigation-confirm';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'navigation-confirm-title');
  panel.innerHTML = `
    <p id="navigation-confirm-title">是否跳转离开本页</p>
    <div class="navigation-confirm-actions">
      <button type="button">取消</button>
      <button type="button" class="navigation-confirm-primary">确认</button>
    </div>`;
  const nativePopover = typeof panel.showPopover === 'function';
  if (nativePopover) panel.setAttribute('popover', 'manual');
  else panel.hidden = true;
  document.body.append(panel);
  const [cancel, confirm] = panel.querySelectorAll('button');
  const triggerSelector = 'a[data-confirm-navigation]';
  const visualViewport = window.visualViewport;
  let trigger;
  let confirmed;

  for (const link of document.querySelectorAll(triggerSelector)) confirmNavigation(link);

  function close(restoreFocus = false) {
    if (!trigger) return;
    const previous = trigger;
    trigger = undefined;
    previous.setAttribute('aria-expanded', 'false');
    if (nativePopover) panel.hidePopover();
    else {
      panel.hidden = true;
      document.body.append(panel);
    }
    if (restoreFocus && previous.isConnected) previous.focus({preventScroll: true});
  }

  function position() {
    if (!trigger) return;
    const anchor = trigger.getBoundingClientRect();
    const gutter = 12;
    const gap = 8;
    const {top: viewportTop, bottom: viewportBottom, left: viewportLeft, right: viewportRight} = getContentViewport();
    const top = viewportTop + gap;
    const bottom = viewportBottom - gutter;
    if (!trigger.isConnected || anchor.bottom <= top || anchor.top >= bottom || bottom <= top) {
      close();
      return;
    }

    panel.style.maxInlineSize = Math.max(0, viewportRight - viewportLeft - 2 * gutter) + 'px';
    panel.style.maxBlockSize = bottom - top + 'px';
    const {width, height} = panel.getBoundingClientRect();
    const below = anchor.bottom + gap;
    const above = anchor.top - gap - height;
    const minLeft = viewportLeft + gutter;
    const maxLeft = viewportRight - gutter - width;
    const rtl = getComputedStyle(trigger).direction === 'rtl';
    const start = rtl ? anchor.right - width : anchor.left;
    const end = rtl ? anchor.left : anchor.right - width;
    let preferredLeft = start >= minLeft && start <= maxLeft ? start : end;
    let preferredTop = below;
    if (below + height > bottom) {
      preferredTop = above;
      if (above < top) {
        const leftOfAnchor = anchor.left - gap - width;
        const rightOfAnchor = anchor.right + gap;
        const inlineEnd = rtl ? leftOfAnchor : rightOfAnchor;
        const inlineStart = rtl ? rightOfAnchor : leftOfAnchor;
        const side = [inlineEnd, inlineStart].find(left => left >= minLeft && left <= maxLeft);
        if (side !== undefined) {
          preferredLeft = side;
          preferredTop = anchor.top;
        } else if (bottom - below >= anchor.top - gap - top) {
          preferredTop = below;
        }
      }
    }
    panel.style.top = Math.max(top, Math.min(preferredTop, bottom - height)) + 'px';
    panel.style.left = Math.max(minLeft, Math.min(preferredLeft, maxLeft)) + 'px';
  }

  document.addEventListener('click', event => {
    const link = event.target.closest?.(triggerSelector);
    if (!link || link === confirmed || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    event.preventDefault();
    event.stopPropagation();
    if (trigger === link) {
      close(true);
      return;
    }
    close();
    trigger = link;
    panel.querySelector('#navigation-confirm-title').textContent = link.id === 'apps-link' ? '是否跳转到案例库？' : '是否跳转离开本页';
    trigger.setAttribute('aria-expanded', 'true');
    if (nativePopover) panel.showPopover({source: link});
    else {
      link.insertAdjacentElement('afterend', panel);
      panel.hidden = false;
    }
    position();
    if (trigger) cancel.focus({preventScroll: true});
  }, true);

  cancel.addEventListener('click', () => close(true));
  confirm.addEventListener('click', () => {
    const destination = trigger;
    close();
    if (!destination?.isConnected) return;
    confirmed = destination;
    try {
      destination.click();
    } finally {
      confirmed = undefined;
    }
  });

  document.addEventListener('focusin', event => {
    if (trigger && event.target !== trigger && !panel.contains(event.target)) close();
  });
  document.addEventListener('pointerdown', event => {
    if (trigger && !panel.contains(event.target) && !trigger.contains(event.target)) close();
  }, true);
  document.addEventListener('keydown', event => {
    if (!trigger || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }, true);

  for (const type of ['blur', 'hashchange', 'popstate', 'pagehide']) window.addEventListener(type, () => close());
  for (const type of ['resize', 'scroll']) {
    window.addEventListener(type, position, {capture: true, passive: true});
    visualViewport?.addEventListener(type, position, {passive: true});
  }
})();
