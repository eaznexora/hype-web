/**
 * HYPE E-Commerce — Custom Glassmorphic UI Components
 * - Custom Glassmorphic <select> Dropdown Enhancer (100% synced with native selects)
 * - Custom Glassmorphic Confirmation Modal (window.hypeConfirm)
 * - Custom Glassmorphic Alert Modal (window.hypeAlert)
 */

(function () {
  'use strict';

  // ============================================================================
  // 1. CUSTOM GLASSMORPHIC DROPDOWNS (<select> Enhancer)
  // ============================================================================

  function createDropdownOption(opt, isSelected) {
    const optionDiv = document.createElement('div');
    optionDiv.className = 'custom-select-option' + (isSelected ? ' selected' : '') + (opt.disabled ? ' disabled' : '');
    optionDiv.setAttribute('role', 'option');
    optionDiv.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    optionDiv.dataset.value = opt.value;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-select-option-label';
    labelSpan.textContent = opt.textContent.trim();
    optionDiv.appendChild(labelSpan);

    // Checkmark SVG for selected item
    const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    checkSvg.setAttribute('class', 'custom-select-check');
    checkSvg.setAttribute('width', '14');
    checkSvg.setAttribute('height', '14');
    checkSvg.setAttribute('viewBox', '0 0 24 24');
    checkSvg.setAttribute('fill', 'none');
    checkSvg.setAttribute('stroke', 'currentColor');
    checkSvg.setAttribute('stroke-width', '2.5');
    checkSvg.setAttribute('stroke-linecap', 'round');
    checkSvg.setAttribute('stroke-linejoin', 'round');
    const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    polyline.setAttribute('points', '20 6 9 17 4 12');
    checkSvg.appendChild(polyline);
    optionDiv.appendChild(checkSvg);

    return optionDiv;
  }

  function enhanceSelect(select) {
    if (!select || select.dataset.customEnhanced === 'true') return;

    // Mark select as enhanced
    select.dataset.customEnhanced = 'true';
    select.classList.add('custom-select-native-hidden');

    // Create wrapper
    const wrapper = document.createElement('div');
    wrapper.className = 'custom-select-wrapper';
    if (select.className) {
      // Inherit width-related or utility classes if applicable
      if (select.classList.contains('navbar-slot-select')) wrapper.classList.add('navbar-slot-select');
    }
    if (select.id) wrapper.dataset.forSelect = select.id;
    if (select.style.maxWidth) wrapper.style.maxWidth = select.style.maxWidth;
    if (select.style.width) wrapper.style.width = select.style.width;

    // Trigger button
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const triggerLabel = document.createElement('span');
    triggerLabel.className = 'custom-select-label';

    const selectedOpt = select.selectedOptions && select.selectedOptions[0] ? select.selectedOptions[0] : select.options[0];
    triggerLabel.textContent = selectedOpt ? selectedOpt.textContent.trim() : 'Select option';
    trigger.appendChild(triggerLabel);

    // Chevron SVG
    const chevronSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevronSvg.setAttribute('class', 'custom-select-chevron');
    chevronSvg.setAttribute('width', '14');
    chevronSvg.setAttribute('height', '14');
    chevronSvg.setAttribute('viewBox', '0 0 24 24');
    chevronSvg.setAttribute('fill', 'none');
    chevronSvg.setAttribute('stroke', 'currentColor');
    chevronSvg.setAttribute('stroke-width', '2');
    chevronSvg.setAttribute('stroke-linecap', 'round');
    chevronSvg.setAttribute('stroke-linejoin', 'round');
    const chevronPolyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    chevronPolyline.setAttribute('points', '6 9 12 15 18 9');
    chevronSvg.appendChild(chevronPolyline);
    trigger.appendChild(chevronSvg);

    // Dropdown list
    const dropdown = document.createElement('div');
    dropdown.className = 'custom-select-dropdown';
    dropdown.setAttribute('role', 'listbox');

    function populateOptions() {
      dropdown.innerHTML = '';
      Array.from(select.options).forEach((opt) => {
        const isSelected = opt.value === select.value || (select.selectedIndex >= 0 && opt === select.options[select.selectedIndex]);
        const optEl = createDropdownOption(opt, isSelected);

        optEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (opt.disabled) return;
          if (select.value !== opt.value) {
            select.value = opt.value;
            triggerLabel.textContent = opt.textContent.trim();
            select.dispatchEvent(new Event('change', { bubbles: true }));
            select.dispatchEvent(new Event('input', { bubbles: true }));
          }
          closeDropdown();
        });

        dropdown.appendChild(optEl);
      });
    }

    populateOptions();

    // Toggle Dropdown
    function toggleDropdown() {
      if (wrapper.classList.contains('open')) {
        closeDropdown();
      } else {
        openDropdown();
      }
    }

    function openDropdown() {
      // Close any other open dropdowns first and reset card elevation
      document.querySelectorAll('.custom-select-wrapper.open, .custom-select-wrapper.is-open').forEach((w) => {
        if (w !== wrapper) {
          w.classList.remove('open', 'is-open');
          const t = w.querySelector('.custom-select-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        }
      });
      document.querySelectorAll('.has-open-dropdown').forEach((c) => {
        c.classList.remove('has-open-dropdown');
      });

      wrapper.classList.add('open', 'is-open');
      trigger.setAttribute('aria-expanded', 'true');

      // Elevate parent card above sibling cards to prevent stacking context clipping
      const parentCard = wrapper.closest('.admin-card, .homepage-section-card, .attention-banner-card, .card');
      if (parentCard) {
        parentCard.classList.add('has-open-dropdown');
      }

      // Scroll selected option into view
      const selected = dropdown.querySelector('.custom-select-option.selected');
      if (selected) {
        selected.scrollIntoView({ block: 'nearest' });
      }
    }

    function closeDropdown() {
      wrapper.classList.remove('open', 'is-open');
      trigger.setAttribute('aria-expanded', 'false');
      const parentCard = wrapper.closest('.admin-card, .homepage-section-card, .attention-banner-card, .card');
      if (parentCard && !parentCard.querySelector('.custom-select-wrapper.open, .custom-select-wrapper.is-open')) {
        parentCard.classList.remove('has-open-dropdown');
      }
    }

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleDropdown();
    });

    // Keyboard navigation
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!wrapper.classList.contains('open')) {
          openDropdown();
          return;
        }
        const options = Array.from(dropdown.querySelectorAll('.custom-select-option:not(.disabled)'));
        const currentIndex = options.findIndex((o) => o.classList.contains('selected'));
        let nextIndex = currentIndex;
        if (e.key === 'ArrowDown') nextIndex = (currentIndex + 1) % options.length;
        if (e.key === 'ArrowUp') nextIndex = (currentIndex - 1 + options.length) % options.length;
        if (options[nextIndex]) {
          options[nextIndex].click();
          openDropdown();
        }
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        closeDropdown();
      }
    });

    // Sync when select changes from external JavaScript code
    select.addEventListener('change', () => {
      const currentOpt = select.selectedOptions && select.selectedOptions[0] ? select.selectedOptions[0] : select.options[select.selectedIndex];
      if (currentOpt) {
        triggerLabel.textContent = currentOpt.textContent.trim();
      }
      dropdown.querySelectorAll('.custom-select-option').forEach((optEl) => {
        const isMatch = optEl.dataset.value === select.value;
        optEl.classList.toggle('selected', isMatch);
        optEl.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      });
    });

    wrapper.appendChild(trigger);
    wrapper.appendChild(dropdown);

    // Insert wrapper in DOM next to select
    select.parentNode.insertBefore(wrapper, select.nextSibling);

    // Store references for refresh
    wrapper._select = select;
    wrapper._populate = populateOptions;
    wrapper._triggerLabel = triggerLabel;
    select._customWrapper = wrapper;
  }

  // Global click outside to close dropdowns
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.custom-select-wrapper')) {
      document.querySelectorAll('.custom-select-wrapper.open, .custom-select-wrapper.is-open').forEach((w) => {
        w.classList.remove('open', 'is-open');
        const t = w.querySelector('.custom-select-trigger');
        if (t) t.setAttribute('aria-expanded', 'false');
      });
      document.querySelectorAll('.has-open-dropdown').forEach((c) => {
        c.classList.remove('has-open-dropdown');
      });
    }
  });

  // Global escape key to close dropdowns
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.custom-select-wrapper.open, .custom-select-wrapper.is-open').forEach((w) => {
        w.classList.remove('open', 'is-open');
        const t = w.querySelector('.custom-select-trigger');
        if (t) t.setAttribute('aria-expanded', 'false');
      });
      document.querySelectorAll('.has-open-dropdown').forEach((c) => {
        c.classList.remove('has-open-dropdown');
      });
    }
  });

  // Public dropdown helper
  window.initCustomSelects = function (root = document) {
    if (!root) return;
    const selects = root.querySelectorAll('select:not([data-custom-enhanced="true"])');
    selects.forEach(enhanceSelect);
  };

  window.refreshCustomSelect = function (select) {
    if (!select) return;
    if (typeof select === 'string') select = document.querySelector(select);
    if (!select) return;
    if (select._customWrapper) {
      select._customWrapper.remove();
      delete select.dataset.customEnhanced;
      delete select._customWrapper;
    }
    enhanceSelect(select);
  };

  // ============================================================================
  // 2. CUSTOM GLASSMORPHIC CONFIRMATION & ALERT MODALS
  // ============================================================================

  function escapeUiHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * window.hypeConfirm({ title, message, confirmText, cancelText, danger, isDanger, icon })
   * Returns a Promise<boolean>
   */
  window.hypeConfirm = function (options, legacyMessage, legacyOnConfirm) {
    return new Promise((resolve) => {
      let opts;
      if (typeof options === 'string' && typeof legacyMessage === 'string') {
        opts = { title: options, message: legacyMessage };
      } else if (typeof options === 'string') {
        opts = { message: options };
      } else {
        opts = options || {};
      }

      const isDanger = opts.danger !== undefined ? Boolean(opts.danger) : (opts.isDanger !== false);
      const title = opts.title || (isDanger ? 'Confirm Action' : 'Please Confirm');
      const message = opts.message || 'Are you sure you want to proceed?';
      const confirmText = opts.confirmText || (isDanger ? 'Delete' : 'Confirm');
      const cancelText = opts.cancelText || 'Cancel';

      // Clean existing modal
      const existing = document.getElementById('hypeCustomModalBackdrop');
      if (existing) existing.remove();

      const backdrop = document.createElement('div');
      backdrop.id = 'hypeCustomModalBackdrop';
      backdrop.className = 'hype-modal-backdrop';

      const dialog = document.createElement('div');
      dialog.className = 'hype-modal-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');

      const wantsTrashIcon = isDanger && /delete|remove|empty|clear/i.test(`${title} ${confirmText} ${message}`);
      const iconSvg = isDanger
        ? (wantsTrashIcon
            ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>'
            : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>')
        : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';

      const badgeStyle = isDanger
        ? 'background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.35);'
        : 'background: rgba(255, 234, 189, 0.14); border: 1px solid rgba(255, 234, 189, 0.35);';

      dialog.innerHTML = `
        <div class="hype-modal-header">
          <div class="hype-modal-icon-badge" style="${badgeStyle}">
            ${iconSvg}
          </div>
          <button type="button" class="hype-modal-close-btn" id="hypeModalCloseX" title="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="hype-modal-body">
          <h3 class="hype-modal-title">${escapeUiHtml(title)}</h3>
          <p class="hype-modal-message">${escapeUiHtml(message).replace(/\n/g, '<br>')}</p>
        </div>
        <div class="hype-modal-footer">
          <button type="button" class="hype-btn-modal-cancel" id="hypeModalBtnCancel">${escapeUiHtml(cancelText)}</button>
          <button type="button" class="hype-btn-modal-confirm ${isDanger ? 'danger' : 'gold'}" id="hypeModalBtnConfirm">${escapeUiHtml(confirmText)}</button>
        </div>
      `;

      backdrop.appendChild(dialog);
      document.body.appendChild(backdrop);
      document.body.style.overflow = 'hidden';

      // Animate in
      requestAnimationFrame(() => {
        backdrop.classList.add('active');
        dialog.classList.add('active');
      });

      function cleanUp(result) {
        window.removeEventListener('keydown', handleKey);
        window.removeEventListener('popstate', handlePopState);
        backdrop.classList.remove('active');
        dialog.classList.remove('active');
        document.body.style.overflow = '';
        setTimeout(() => backdrop.remove(), 250);
        if (result && typeof legacyOnConfirm === 'function') {
          try { legacyOnConfirm(); } catch (_) {}
        }
        resolve(result);
      }

      function handleKey(e) {
        if (e.key === 'Escape') cleanUp(false);
      }

      function handlePopState() {
        cleanUp(false);
      }

      window.addEventListener('keydown', handleKey);
      window.addEventListener('popstate', handlePopState);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) cleanUp(false);
      });

      dialog.querySelector('#hypeModalCloseX').addEventListener('click', () => cleanUp(false));
      dialog.querySelector('#hypeModalBtnCancel').addEventListener('click', () => cleanUp(false));
      dialog.querySelector('#hypeModalBtnConfirm').addEventListener('click', () => cleanUp(true));

      // Focus confirm button
      setTimeout(() => {
        const btn = dialog.querySelector('#hypeModalBtnConfirm');
        if (btn) btn.focus();
      }, 50);
    });
  };

  /**
   * window.hypeAlert({ title, message, confirmText, type })
   * Returns a Promise<void>
   */
  window.hypeAlert = function (options) {
    return new Promise((resolve) => {
      let opts = typeof options === 'string' ? { message: options } : (options || {});
      const title = opts.title || 'Notice';
      const message = opts.message || '';
      const confirmText = opts.confirmText || 'Got it';
      const isSuccess = opts.type === 'success' || /success|placed|completed/i.test(message);

      const existing = document.getElementById('hypeCustomModalBackdrop');
      if (existing) existing.remove();

      const backdrop = document.createElement('div');
      backdrop.id = 'hypeCustomModalBackdrop';
      backdrop.className = 'hype-modal-backdrop';

      const dialog = document.createElement('div');
      dialog.className = 'hype-modal-dialog';
      dialog.setAttribute('role', 'alertdialog');
      dialog.setAttribute('aria-modal', 'true');

      let iconSvg = isSuccess
        ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
        : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3B82F6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';

      dialog.innerHTML = `
        <div class="hype-modal-header">
          <div class="hype-modal-icon-badge" style="background: ${isSuccess ? 'rgba(16, 185, 129, 0.12)' : 'rgba(59, 130, 246, 0.12)'}; border: 1px solid ${isSuccess ? 'rgba(16, 185, 129, 0.3)' : 'rgba(59, 130, 246, 0.3)'};">
            ${iconSvg}
          </div>
          <button type="button" class="hype-modal-close-btn" id="hypeModalCloseX" title="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="hype-modal-body">
          <h3 class="hype-modal-title">${title}</h3>
          <p class="hype-modal-message">${message.replace(/\n/g, '<br>')}</p>
        </div>
        <div class="hype-modal-footer" style="justify-content: flex-end;">
          <button type="button" class="hype-btn-modal-confirm primary" id="hypeModalBtnOk">${confirmText}</button>
        </div>
      `;

      backdrop.appendChild(dialog);
      document.body.appendChild(backdrop);
      document.body.style.overflow = 'hidden';

      requestAnimationFrame(() => {
        backdrop.classList.add('active');
        dialog.classList.add('active');
      });

      function cleanUp() {
        window.removeEventListener('keydown', handleKey);
        window.removeEventListener('popstate', handlePopState);
        backdrop.classList.remove('active');
        dialog.classList.remove('active');
        document.body.style.overflow = '';
        setTimeout(() => backdrop.remove(), 250);
        resolve();
      }

      function handleKey(e) {
        if (e.key === 'Escape' || e.key === 'Enter') cleanUp();
      }

      function handlePopState() {
        cleanUp();
      }

      window.addEventListener('keydown', handleKey);
      window.addEventListener('popstate', handlePopState);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) cleanUp();
      });

      dialog.querySelector('#hypeModalCloseX').addEventListener('click', cleanUp);
      dialog.querySelector('#hypeModalBtnOk').addEventListener('click', cleanUp);

      setTimeout(() => {
        const btn = dialog.querySelector('#hypeModalBtnOk');
        if (btn) btn.focus();
      }, 50);
    });
  };

  // Safe fallback interception of native alert
  window.alert = function (message) {
    return window.hypeAlert(message);
  };

  /**
   * window.hypeToast(message, type = 'info', duration = 3000)
   * Sleek floating toast notification ('success' | 'error' | 'info')
   */
  window.hypeToast = function (message, type = 'info', duration = 3000) {
    let stack = document.getElementById('hypeToastStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'hypeToastStack';
      stack.className = 'hype-toast-stack';
      document.body.appendChild(stack);
    }

    const kind = type === 'success' || type === 'error' ? type : 'info';
    const toast = document.createElement('div');
    toast.className = `hype-toast is-${kind}`;

    const iconSvg =
      kind === 'success'
        ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>'
        : kind === 'error'
        ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#F87171" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>'
        : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';

    toast.innerHTML = `${iconSvg}<span>${escapeUiHtml(message)}</span>`;
    stack.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('is-visible'));

    setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => {
        toast.remove();
        if (stack && stack.childElementCount === 0) {
          stack.remove();
        }
      }, 260);
    }, Math.max(1200, Number(duration) || 3000));
  };

  // ============================================================================
  // 4. ADAPTIVE YIQ LUMINANCE TEXT COLOR CONTROLLER
  // Checks computed background brightness and sets --text-primary & --text-muted
  // ============================================================================

  function getEffectiveBgRgb(element) {
    let cur = element;
    while (cur && cur !== document.documentElement) {
      const bg = window.getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        const matches = bg.match(/\d+/g);
        if (matches && matches.length >= 3) {
          const alpha = matches[3] !== undefined ? parseFloat(matches[3]) : 1;
          if (alpha > 0.05) {
            return [parseInt(matches[0], 10), parseInt(matches[1], 10), parseInt(matches[2], 10)];
          }
        }
      }
      cur = cur.parentElement;
    }
    // Default fallback to HYPE dark theme background (#0A0E19)
    return [10, 14, 25];
  }

  function applyAdaptiveTextLuminance(target = document.documentElement) {
    if (!target) return;
    const [r, g, b] = getEffectiveBgRgb(target === document.documentElement ? document.body : target);
    // Standard YIQ luminance formula: (r * 299 + g * 587 + b * 114) / 1000
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    const isLight = yiq >= 128;

    const primaryColor = isLight ? '#0f172a' : '#ffffff';
    const mutedColor = isLight ? '#475569' : '#94a3b8';

    target.style.setProperty('--text-primary', primaryColor);
    target.style.setProperty('--text-muted', mutedColor);

    // Also evaluate any specialized containers that may have custom section backgrounds
    const sections = document.querySelectorAll('.pdp-info-container, .reviews-container, .product-page-wrapper');
    sections.forEach((sec) => {
      const [sr, sg, sb] = getEffectiveBgRgb(sec);
      const sYiq = (sr * 299 + sg * 587 + sb * 114) / 1000;
      const sIsLight = sYiq >= 128;
      sec.style.setProperty('--text-primary', sIsLight ? '#0f172a' : '#ffffff');
      sec.style.setProperty('--text-muted', sIsLight ? '#475569' : '#94a3b8');
    });
  }

  window.applyAdaptiveTextLuminance = applyAdaptiveTextLuminance;

  // Auto-initialize on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.initCustomSelects();
      applyAdaptiveTextLuminance();
    });
  } else {
    window.initCustomSelects();
    applyAdaptiveTextLuminance();
  }

  // MutationObserver to auto-enhance any new selects injected into DOM
  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver((mutations) => {
      let hasNewSelect = false;
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType === 1) {
            if (node.tagName === 'SELECT' && !node.dataset.customEnhanced) {
              hasNewSelect = true;
              break;
            }
            if (node.querySelector && node.querySelector('select:not([data-custom-enhanced="true"])')) {
              hasNewSelect = true;
              break;
            }
          }
        }
        if (hasNewSelect) break;
      }
      if (hasNewSelect) {
        window.initCustomSelects();
      }
    });

    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
