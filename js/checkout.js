/**
 * HYPE E-Commerce — Dedicated Checkout Logic (js/checkout.js)
 * Manages live cart totals, customer authentication / guest state,
 * Indian phone/address validation, promo coupons, interactive payment selection,
 * order placement via POST /api/orders, and order confirmed receipt rendering.
 */

(function () {
  'use strict';

  const isPages = window.location.pathname.includes('/pages/');
  const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  // Helper: Format asset path based on page folder location
  function formatAsset(path) {
    if (!path) return isPages ? '../assets/images/logo.png' : 'assets/images/logo.png';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    const clean = path.replace(/^\.\.\//, '').replace(/^\//, '');
    return isPages ? `../${clean}` : clean;
  }

  // Helper: Format INR currency
  function formatINR(val) {
    return '₹' + Number(val || 0).toLocaleString('en-IN');
  }

  // Helper: Normalize & validate Indian 10-digit mobile
  function normalizeIndianPhone(phone) {
    if (!phone) return null;
    const clean = String(phone).replace(/[\s\-\+]/g, '');
    let tenDigit = clean;
    if (clean.length === 12 && clean.startsWith('91')) {
      tenDigit = clean.slice(2);
    } else if (clean.length === 11 && clean.startsWith('0')) {
      tenDigit = clean.slice(1);
    }
    if (/^[6-9]\d{9}$/.test(tenDigit)) {
      return tenDigit;
    }
    return null;
  }

  // Active Checkout State
  let appliedCoupon = null;
  let selectedPaymentMethod = 'UPI';
  let activeUser = null;
  let userToken = null;

  // Dedicated Express Buy-Now Detection
  const urlParams = new URLSearchParams(window.location.search);
  const isBuyNowMode = urlParams.get('mode') === 'buynow' && !!sessionStorage.getItem('hype_buy_now_item');

  function getCheckoutCart() {
    if (isBuyNowMode) {
      try {
        const raw = sessionStorage.getItem('hype_buy_now_item');
        const items = raw ? JSON.parse(raw) : [];
        if (Array.isArray(items) && items.length > 0) return items;
      } catch (_) {}
    }
    return window.hypeCart ? window.hypeCart.getCart() : JSON.parse(localStorage.getItem('hype_cart') || '[]');
  }

  // Coupon Definitions
  const COUPONS = {
    HYPE10: { type: 'percent', value: 10, label: '10% OFF' },
    HYPE20: { type: 'percent', value: 20, label: '20% OFF' },
    WELCOME50: { type: 'flat', value: 50, label: '₹50 FLAT OFF' },
    FESTIVE: { type: 'percent', value: 15, label: '15% OFF' },
  };

  // 1. Initial State Hydration
  function initCheckout() {
    userToken = localStorage.getItem('hype_user_token');
    try {
      const rawUser = localStorage.getItem('hype_user_data');
      activeUser = rawUser ? JSON.parse(rawUser) : null;
    } catch (_) {
      activeUser = null;
    }

    initCheckoutStateDropdown();

    hydrateCustomerAuth();
    hydrateCartSummary();
    reconcileLiveCartPrices();
    bindPaymentOptions();
    bindBillingOptions();
    bindCouponHandlers();
    bindPlaceOrder();
    bindCheckoutTelemetryInputs();
    syncCheckoutTelemetry(true);

    if (userToken) {
      fetchFreshUserProfile();
    }

    // Instant Account Suspension Heartbeat
    checkCheckoutSuspension();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkCheckoutSuspension();
    });
    window.addEventListener('focus', checkCheckoutSuspension);
    setInterval(checkCheckoutSuspension, 15000);
  }

  async function reconcileLiveCartPrices() {
    const cart = getCheckoutCart();
    if (!Array.isArray(cart) || cart.length === 0) return;
    try {
      const keys = Array.from(new Set(cart.map((it) => it.slug || it.productId).filter(Boolean)));
      const productMap = new Map();
      await Promise.all(
        keys.map(async (key) => {
          try {
            const res = await fetch(`${API_BASE}/products/${encodeURIComponent(key)}`);
            if (!res.ok) return;
            const json = await res.json();
            const prod = json && (json.data || json.product);
            if (prod) {
              if (prod._id) productMap.set(String(prod._id), prod);
              if (prod.slug) productMap.set(String(prod.slug).toLowerCase(), prod);
            }
          } catch (_) {}
        })
      );

      let changed = false;
      const updated = cart.map((item) => {
        const prod =
          (item.productId && productMap.get(String(item.productId))) ||
          (item.slug && productMap.get(String(item.slug).toLowerCase()));
        if (!prod) return item;
        const sizeStr = String(item.size || '').trim().toLowerCase();
        const spList = Array.isArray(prod.sizePricing) ? prod.sizePricing : [];
        const match = sizeStr
          ? spList.find((e) => e && e.size && String(e.size).trim().toLowerCase() === sizeStr)
          : null;
        const livePrice = match && match.sellingPrice !== null && match.sellingPrice !== undefined
          ? Number(match.sellingPrice)
          : Number(prod.price || item.price || 0);
        const liveMrp = match && match.mrp !== null && match.mrp !== undefined
          ? Number(match.mrp)
          : Number(prod.originalPrice || livePrice);

        if (Number(item.price) !== livePrice || Number(item.mrp) !== liveMrp) {
          changed = true;
          return { ...item, price: livePrice, mrp: Math.max(livePrice, liveMrp) };
        }
        return item;
      });

      if (changed) {
        if (isBuyNowMode) {
          sessionStorage.setItem('hype_buy_now_item', JSON.stringify(updated));
        } else if (window.HypeCart && typeof window.HypeCart.setCart === 'function') {
          window.HypeCart.setCart(updated);
        } else {
          localStorage.setItem('hype_cart', JSON.stringify(updated));
        }
        hydrateCartSummary();
      }
    } catch (_) {}
  }

  async function checkCheckoutSuspension() {
    const token = localStorage.getItem('hype_user_token');
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 403) {
        const data = await res.json().catch(() => ({}));
        if (data.code === 'ACCOUNT_BLOCKED' || (data.message && data.message.includes('suspended'))) {
          localStorage.removeItem('hype_user_token');
          localStorage.removeItem('hype_user_data');
          userToken = null;
          activeUser = null;
          hydrateCustomerAuth();
          if (typeof window.hypeRenderLockoutModal === 'function') {
            window.hypeRenderLockoutModal(data.message);
          } else if (typeof window.hypeShowSuspendedBanner === 'function') {
            window.hypeShowSuspendedBanner(data.message);
          } else if (typeof window.hypeAlert === 'function') {
            window.hypeAlert('Account Suspended', data.message || 'Your account has been restricted by HYPE administration.');
          }
        }
      }
    } catch (_) {}
  }

  // Telemetry: Synchronize checkout form inputs and address signals in real-time
  let checkoutSyncDebounceTimer = null;
  function syncCheckoutTelemetry(immediate = false) {
    clearTimeout(checkoutSyncDebounceTimer);
    const executeSync = async () => {
      try {
        const custNameEl = document.getElementById('custName');
        const custEmailEl = document.getElementById('custEmail');
        const custPhoneEl = document.getElementById('custPhone');
        const addrLine1El = document.getElementById('addrLine1');
        const addrLine2El = document.getElementById('addrLine2');
        const addrCityEl = document.getElementById('addrCity');
        const addrStateEl = document.getElementById('addrState');
        const addrPincodeEl = document.getElementById('addrPincode');

        const customer = {
          name: custNameEl ? custNameEl.value.trim() : (activeUser?.name || ''),
          email: custEmailEl ? custEmailEl.value.trim() : (activeUser?.email || ''),
          phone: custPhoneEl ? custPhoneEl.value.trim() : (activeUser?.phone || ''),
        };

        const shippingAddress = {
          line1: addrLine1El ? addrLine1El.value.trim() : '',
          line2: addrLine2El ? addrLine2El.value.trim() : '',
          city: addrCityEl ? addrCityEl.value.trim() : '',
          state: addrStateEl ? addrStateEl.value.trim() : '',
          pincode: addrPincodeEl ? addrPincodeEl.value.trim() : '',
        };

        const items = getCheckoutCart();

        if (window.HypeCart?.syncActivity) {
          window.HypeCart.syncActivity(isBuyNowMode ? 'buynow_checkout' : 'checkout', { customer, shippingAddress, items });
        } else {
          const sid = localStorage.getItem('hype_cart_session_id') || 'cs_' + Date.now();
          const token = localStorage.getItem('hype_user_token');
          const headers = { 'Content-Type': 'application/json' };
          if (token) headers['Authorization'] = `Bearer ${token}`;

          await fetch(`${API_BASE}/cart-activity/sync`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              sessionId: sid,
              stage: isBuyNowMode ? 'buynow_checkout' : 'checkout',
              items,
              customer,
              shippingAddress,
            }),
          });
        }
      } catch (_) {}
    };

    if (immediate) {
      executeSync();
    } else {
      checkoutSyncDebounceTimer = setTimeout(executeSync, 1000);
    }
  }

  function bindCheckoutTelemetryInputs() {
    const inputIds = [
      'custName',
      'custEmail',
      'custPhone',
      'addrLine1',
      'addrLine2',
      'addrCity',
      'addrState',
      'addrPincode',
    ];
    inputIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => syncCheckoutTelemetry(false));
        el.addEventListener('change', () => syncCheckoutTelemetry(false));
      }
    });
  }

  // Helper: Aggregate all available customer addresses (saved profile addresses + past order addresses)
  function getCustomerAddresses() {
    const list = (activeUser && Array.isArray(activeUser.addresses)) ? [...activeUser.addresses] : [];
    if (activeUser && Array.isArray(activeUser.pastOrdersAddresses)) {
      for (const poa of activeUser.pastOrdersAddresses) {
        const k = `${poa.line1}|${poa.city}|${poa.pincode}`.toLowerCase();
        if (!list.some((a) => `${a.line1}|${a.city}|${a.pincode}`.toLowerCase() === k)) {
          list.push(poa);
        }
      }
    }
    return list;
  }

  // 2. Customer Auth State UI
  function hydrateCustomerAuth() {
    const authUserBar = document.getElementById('authUserBar');
    const guestPromptBar = document.getElementById('guestPromptBar');
    const googleBtnContainer = document.getElementById('googleBtnContainer');
    const accountStatusTag = document.getElementById('accountStatusTag');
    const userAvatar = document.getElementById('userAvatar');
    const userNameDisplay = document.getElementById('userNameDisplay');
    const userEmailDisplay = document.getElementById('userEmailDisplay');
    const switchAccountBtn = document.getElementById('switchAccountBtn');
    const custName = document.getElementById('custName');
    const custEmail = document.getElementById('custEmail');
    const custPhone = document.getElementById('custPhone');

    if (userToken && activeUser) {
      // Logged in
      if (authUserBar) authUserBar.style.display = 'flex';
      if (guestPromptBar) guestPromptBar.style.display = 'none';
      if (googleBtnContainer) googleBtnContainer.style.display = 'none';
      if (accountStatusTag) accountStatusTag.textContent = 'Verified Customer';

      const initials = (activeUser.name || 'User')
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

      if (userAvatar) userAvatar.textContent = initials || 'U';
      if (userNameDisplay) userNameDisplay.textContent = activeUser.name || 'Customer';
      if (userEmailDisplay) userEmailDisplay.textContent = activeUser.email || '';

      if (custName && !custName.value) custName.value = activeUser.name || '';
      if (custEmail && !custEmail.value) custEmail.value = activeUser.email || '';
      if (custPhone && !custPhone.value && activeUser.phone) custPhone.value = activeUser.phone;

      // Saved Addresses & Change Address Button (Always enabled for logged-in customers)
      const changeBtn = document.getElementById('changeAddressBtn');
      if (changeBtn) changeBtn.style.display = 'inline-flex';

      const allAddrs = getCustomerAddresses();
      const l1 = document.getElementById('addrLine1');
      if (l1 && !l1.value && allAddrs.length > 0) {
        const defaultAddr = allAddrs.find((a) => a.isDefault) || allAddrs[0];
        if (defaultAddr) fillAddressFields(defaultAddr);
      }

      // Switch Account Handler
      if (switchAccountBtn) {
        switchAccountBtn.onclick = () => {
          localStorage.removeItem('hype_user_token');
          localStorage.removeItem('hype_user_data');
          window.location.reload();
        };
      }
    } else {
      // Guest Checkout
      if (authUserBar) authUserBar.style.display = 'none';
      if (guestPromptBar) guestPromptBar.style.display = 'flex';
      if (googleBtnContainer) googleBtnContainer.style.display = 'block';
      if (accountStatusTag) accountStatusTag.textContent = 'Express Guest Checkout';

      const changeBtn = document.getElementById('changeAddressBtn');
      if (changeBtn) changeBtn.style.display = 'inline-flex';

      const googleQuickBtn = document.getElementById('googleQuickBtn');
      if (googleQuickBtn) {
        googleQuickBtn.onclick = () => {
          const returnUrl = encodeURIComponent(window.location.href);
          const loginUrl = (isPages ? 'login.html' : 'login.html') + `?redirect=${returnUrl}`;
          window.location.href = loginUrl;
        };
      }
    }
  }

  // 3. Indian States & UTs (36 Total) & Custom Searchable Dropdown
  const INDIAN_STATES_AND_UTS = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
    'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
    'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands',
    'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
    'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'
  ];

  function setCheckoutState(stateVal) {
    const hiddenInput = document.getElementById('addrState');
    const textEl = document.getElementById('checkoutStateSelectedText');
    if (!hiddenInput || !textEl) return;
    if (stateVal && INDIAN_STATES_AND_UTS.includes(stateVal)) {
      hiddenInput.value = stateVal;
      textEl.textContent = stateVal;
      textEl.classList.add('selected');
    } else if (stateVal) {
      hiddenInput.value = stateVal;
      textEl.textContent = stateVal;
      textEl.classList.add('selected');
    } else {
      hiddenInput.value = '';
      textEl.textContent = 'Select State / UT';
      textEl.classList.remove('selected');
    }
  }

  function initCheckoutStateDropdown() {
    const wrapper = document.getElementById('checkoutStateDropdownWrapper');
    const trigger = document.getElementById('checkoutStateDropdownTrigger');
    const textEl = document.getElementById('checkoutStateSelectedText');
    const hiddenInput = document.getElementById('addrState');
    const menu = document.getElementById('checkoutStateDropdownMenu');
    const searchInput = document.getElementById('checkoutStateSearchInput');
    const optionsList = document.getElementById('checkoutStateOptionsList');
    const addressCard = document.getElementById('addressCard');

    if (!wrapper || !trigger || !textEl || !hiddenInput || !menu || !optionsList) return;

    function renderOptions(query = '') {
      const q = query.trim().toLowerCase();
      const filtered = INDIAN_STATES_AND_UTS.filter((s) => s.toLowerCase().includes(q));

      if (filtered.length === 0) {
        optionsList.innerHTML = '<div class="state-option-empty">No states found</div>';
        return;
      }

      optionsList.innerHTML = filtered
        .map((s) => {
          const isSelected = hiddenInput.value === s;
          return `<div class="state-option-item ${isSelected ? 'selected' : ''}" data-state="${s}">${s}</div>`;
        })
        .join('');

      optionsList.querySelectorAll('.state-option-item').forEach((item) => {
        item.addEventListener('click', () => {
          const val = item.getAttribute('data-state');
          setCheckoutState(val);
          closeDropdown();
          syncCheckoutTelemetry(false);
        });
      });
    }

    function openDropdown() {
      wrapper.classList.add('open');
      menu.classList.add('open');
      if (addressCard) addressCard.classList.add('state-dropdown-active');
      if (searchInput) {
        searchInput.value = '';
        renderOptions('');
        setTimeout(() => searchInput.focus(), 50);
      } else {
        renderOptions('');
      }
    }

    function closeDropdown() {
      wrapper.classList.remove('open');
      menu.classList.remove('open');
      if (addressCard) addressCard.classList.remove('state-dropdown-active');
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (menu.classList.contains('open')) {
        closeDropdown();
      } else {
        openDropdown();
      }
    });

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        renderOptions(e.target.value);
      });
      searchInput.addEventListener('click', (e) => e.stopPropagation());
    }

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        closeDropdown();
      }
    });

    renderOptions('');
  }

  function fillAddressFields(addr) {
    if (!addr) addr = {};
    const l1 = document.getElementById('addrLine1');
    const l2 = document.getElementById('addrLine2');
    const city = document.getElementById('addrCity');
    const pin = document.getElementById('addrPincode');

    if (l1) l1.value = addr.line1 || '';
    if (l2) l2.value = addr.line2 || '';
    if (city) city.value = addr.city || '';
    setCheckoutState(addr.state || '');
    if (pin) pin.value = addr.pincode || '';
  }

  // 3b. Self-Injecting Dynamic Change Address Modal directly into document.body
  function closeChangeAddressModal() {
    const modal = document.getElementById('hypeAddressPickerModal');
    if (modal) {
      modal.style.display = 'none';
    }
  }

  function openChangeAddressModal() {
    let modal = document.getElementById('hypeAddressPickerModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'hypeAddressPickerModal';
      document.body.appendChild(modal);
    }

    // Inline-guaranteed overlay styles
    modal.style.cssText = 'position: fixed; inset: 0; z-index: 2147483647; background: rgba(5, 8, 17, 0.82); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box;';

    const addresses = getCustomerAddresses();
    const currL1 = document.getElementById('addrLine1')?.value.trim() || '';
    const currL2 = document.getElementById('addrLine2')?.value.trim() || '';
    const currCity = document.getElementById('addrCity')?.value.trim() || '';
    const currState = document.getElementById('addrState')?.value.trim() || '';
    const currPin = document.getElementById('addrPincode')?.value.trim() || '';

    let addressesHtml = '';
    if (addresses.length > 0) {
      addressesHtml = `
        <div style="font-size: 11px; font-weight: 700; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Saved Addresses (${addresses.length})</div>
        <div class="address-selector-list" style="display: flex; flex-direction: column; gap: 10px; max-height: 48vh; overflow-y: auto; padding-right: 4px;">
          ${addresses.map((addr, idx) => {
            const isMatch = (addr.line1 || '').trim().toLowerCase() === currL1.toLowerCase() && (addr.city || '').trim().toLowerCase() === currCity.toLowerCase();
            return `
              <div class="address-selector-item ${isMatch ? 'selected' : ''}" data-addr-idx="${idx}" style="display: flex; align-items: flex-start; gap: 12px; padding: 14px; background: rgba(10, 15, 30, 0.7); border: 1.5px solid ${isMatch ? '#FFEABD' : 'rgba(255, 255, 255, 0.12)'}; border-radius: 12px; cursor: pointer; transition: all 0.2s ease;">
                <div style="margin-top: 3px;">
                  <input type="radio" name="modalAddressRadio" value="${idx}" ${isMatch ? 'checked' : ''} style="accent-color: #FFEABD; cursor: pointer; pointer-events: none;">
                </div>
                <div style="flex: 1; font-size: 13px; line-height: 1.45;">
                  <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 3px;">
                    <strong style="color: #FFFFFF; font-size: 13.5px;">${addr.label || 'Saved Address'}</strong>
                    ${addr.isDefault ? '<span style="font-size: 10px; padding: 2px 7px; background: rgba(255, 234, 189, 0.15); color: #FFEABD; border-radius: 6px; font-weight: 700; text-transform: uppercase;">Default</span>' : ''}
                  </div>
                  <div style="color: #CBD5E1; margin-bottom: 2px;">${addr.line1}${addr.line2 ? ', ' + addr.line2 : ''}</div>
                  <div style="color: #94A3B8; font-size: 12px;">${addr.city}, ${addr.state || ''} - ${addr.pincode}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      addressesHtml = `
        <div style="text-align: center; padding: 24px 16px; background: rgba(10, 15, 30, 0.5); border-radius: 14px; border: 1px dashed rgba(255, 255, 255, 0.14); margin-bottom: 8px;">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.8" style="margin: 0 auto 10px; display: block;">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
          <div style="color: #FFFFFF; font-size: 14px; font-weight: 700; margin-bottom: 4px;">No saved addresses yet</div>
          <p style="color: #94A3B8; font-size: 12.5px; margin: 0; line-height: 1.4;">Enter your delivery address below. It will automatically save to your profile on order placement.</p>
        </div>
      `;
    }

    let currentTypedPreview = '';
    if (currL1 && currCity) {
      currentTypedPreview = `
        <div style="margin-top: 6px; padding: 10px 14px; background: rgba(37, 99, 235, 0.12); border: 1px solid rgba(59, 130, 246, 0.3); border-radius: 10px; font-size: 12px;">
          <span style="color: #93C5FD; font-weight: 700;">Currently Active in Form:</span>
          <span style="color: #E2E8F0; margin-left: 6px;">${currL1}${currL2 ? ', ' + currL2 : ''}, ${currCity}, ${currState} - ${currPin}</span>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="address-selector-card" style="width: 100%; max-width: 520px; background: linear-gradient(180deg, rgba(18, 25, 45, 0.98) 0%, rgba(12, 18, 34, 0.98) 100%); border: 1px solid rgba(92, 98, 131, 0.45); box-shadow: 0 25px 60px rgba(0, 0, 0, 0.85), 0 0 30px rgba(37, 99, 235, 0.15); border-radius: 20px; padding: 22px; display: flex; flex-direction: column; gap: 14px; max-height: 85vh; box-sizing: border-box; position: relative;">
        <div class="address-selector-header" style="display: flex; align-items: flex-start; justify-content: space-between; border-bottom: 1px solid rgba(255, 255, 255, 0.1); padding-bottom: 14px;">
          <div>
            <h3 style="font-size: 17px; font-weight: 800; color: #FFFFFF; margin: 0 0 4px;">Select Delivery Address</h3>
            <p style="font-size: 12px; color: #94A3B8; margin: 0;">Choose from your saved addresses or type a fresh one.</p>
          </div>
          <button type="button" id="hypeModalCloseX" aria-label="Close" style="background: rgba(35, 44, 69, 0.6); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; color: #94A3B8; cursor: pointer; transition: all 0.2s ease;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        ${addressesHtml}
        ${currentTypedPreview}

        <button type="button" id="hypeModalEnterNewBtn" style="width: 100%; height: 42px; background: rgba(255, 255, 255, 0.06); border: 1px dashed rgba(255, 234, 189, 0.4); border-radius: 10px; color: #FFEABD; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s ease;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          <span>+ Enter New Address</span>
        </button>
      </div>
    `;

    // Wire clicks on address items
    modal.querySelectorAll('[data-addr-idx]').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = parseInt(card.getAttribute('data-addr-idx'), 10);
        if (addresses[idx]) {
          fillAddressFields(addresses[idx]);
          syncCheckoutTelemetry(false);
        }
        closeChangeAddressModal();
      });
    });

    // Wire Close X
    const closeX = document.getElementById('hypeModalCloseX');
    if (closeX) {
      closeX.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeChangeAddressModal();
      };
    }

    // Wire Enter New Address
    const enterNewBtn = document.getElementById('hypeModalEnterNewBtn');
    if (enterNewBtn) {
      enterNewBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        fillAddressFields({ line1: '', line2: '', city: '', state: '', pincode: '' });
        closeChangeAddressModal();
        const l1 = document.getElementById('addrLine1');
        if (l1) l1.focus();
        syncCheckoutTelemetry(false);
      };
    }

    // Backdrop click dismiss
    modal.onclick = (e) => {
      if (e.target === modal) {
        closeChangeAddressModal();
      }
    };
  }

  // Escape key handler
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeChangeAddressModal();
    }
  });

  window.openChangeAddressModal = openChangeAddressModal;
  window.closeChangeAddressModal = closeChangeAddressModal;
  window.openAddressSelectorModal = openChangeAddressModal;
  window.closeAddressSelectorModal = closeChangeAddressModal;

  // Capture-phase Click Listener for Change Address Trigger
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#changeAddressBtn, .change-address-btn, [data-change-address]');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      openChangeAddressModal();
      return;
    }

    const legacyClose = e.target.closest('#closeAddressModalBtn, .address-selector-close');
    if (legacyClose) {
      e.preventDefault();
      closeChangeAddressModal();
      return;
    }

    const legacyNew = e.target.closest('#enterNewAddressBtn, .enter-new-address-btn');
    if (legacyNew) {
      e.preventDefault();
      fillAddressFields({ line1: '', line2: '', city: '', state: '', pincode: '' });
      closeChangeAddressModal();
      const l1 = document.getElementById('addrLine1');
      if (l1) l1.focus();
      syncCheckoutTelemetry(false);
      return;
    }
  }, true);

  async function fetchFreshUserProfile() {
    if (!userToken) return;
    try {
      const [userRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE}/auth/me`, { headers: { Authorization: `Bearer ${userToken}` } }),
        fetch(`${API_BASE}/orders/my-orders`, { headers: { Authorization: `Bearer ${userToken}` } }).catch(() => null),
      ]);

      if (userRes && userRes.ok) {
        const data = await userRes.json();
        if (data.success && data.user) {
          activeUser = data.user;
          if (!activeUser.addresses) activeUser.addresses = [];

          if (ordersRes && ordersRes.ok) {
            const oData = await ordersRes.json().catch(() => ({}));
            if (oData.success && Array.isArray(oData.orders)) {
              const pastAddrs = [];
              const seenKeys = new Set(activeUser.addresses.map((a) => `${a.line1}|${a.city}|${a.pincode}`.toLowerCase()));
              for (const ord of oData.orders) {
                const sa = ord.shippingAddress;
                if (sa && sa.line1 && sa.city) {
                  const k = `${sa.line1}|${sa.city}|${sa.pincode || ''}`.toLowerCase();
                  if (!seenKeys.has(k)) {
                    seenKeys.add(k);
                    pastAddrs.push({
                      label: 'Past Order',
                      line1: sa.line1,
                      line2: sa.line2 || '',
                      city: sa.city,
                      state: sa.state || '',
                      pincode: sa.pincode || '',
                      isDefault: false,
                    });
                  }
                }
              }
              activeUser.pastOrdersAddresses = pastAddrs;
              if (activeUser.addresses.length === 0 && pastAddrs.length > 0) {
                activeUser.addresses = [...pastAddrs];
                activeUser.addresses[0].isDefault = true;
              }
            }
          }

          localStorage.setItem('hype_user_data', JSON.stringify(activeUser));
          hydrateCustomerAuth();
        }
      }
    } catch (_) {}
  }

  // 4. Cart Totals & Summary Sidebar
  function hydrateCartSummary() {
    const cart = getCheckoutCart();
    const itemsList = document.getElementById('checkoutItemsList');
    const badge = document.getElementById('summaryItemCountBadge');
    const placeBtn = document.getElementById('placeOrderBtn');

    if (!itemsList) return;

    if (cart.length === 0) {
      itemsList.innerHTML = `
        <div style="text-align: center; padding: 24px 10px; color: #94A3B8;">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.6" style="margin-bottom: 8px;">
            <circle cx="9" cy="21" r="1"></circle>
            <circle cx="20" cy="21" r="1"></circle>
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
          </svg>
          <div style="font-size: 14px; font-weight: 700; color: #FFFFFF; margin-bottom: 4px;">Your Cart is Empty</div>
          <div style="font-size: 12px; margin-bottom: 14px;">Add streetwear drops before checkout.</div>
          <a href="index.html" class="cart-explore-btn" style="padding: 7px 14px; font-size: 12px;">Explore Drops &rarr;</a>
        </div>
      `;
      if (badge) badge.textContent = '0 Items';
      if (placeBtn) {
        placeBtn.disabled = true;
        placeBtn.textContent = 'Your Cart is Empty';
      }
      updatePriceDisplay(0, 0, 0, 0);
      return;
    }

    // Render Items
    let totalQty = 0;
    let subtotal = 0;
    let totalMrp = 0;

    itemsList.innerHTML = cart
      .map((item) => {
        const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
        const price = Math.max(0, Number(item.price) || 0);
        const mrp = Math.max(price, Number(item.mrp) || price);
        const lineTotal = price * qty;

        totalQty += qty;
        subtotal += lineTotal;
        totalMrp += mrp * qty;

        const imgPath = formatAsset(item.image);

        return `
          <div class="summary-item-row">
            <img src="${imgPath}" alt="${item.title}" class="summary-item-img" onerror="this.onerror=null;this.src='${formatAsset('assets/images/logo.png')}';this.classList.add('hype-logo-fallback-sm');">
            <div class="summary-item-details">
              <div class="summary-item-title" title="${item.title}">${item.title}</div>
              <div class="summary-item-meta">Size: ${item.size} | Colour: ${item.color}</div>
            </div>
            <div class="summary-item-pricing">
              <div class="summary-item-price">${formatINR(lineTotal)}</div>
              <div class="summary-item-qty">Qty: ${qty}</div>
            </div>
          </div>
        `;
      })
      .join('');

    if (badge) badge.textContent = isBuyNowMode ? `${totalQty} Item (Express Buy Now)` : `${totalQty} Item${totalQty === 1 ? '' : 's'}`;

    // Compute Discounts & Grand Total
    const mrpSavings = Math.max(0, totalMrp - subtotal);
    let couponDiscount = 0;

    if (appliedCoupon) {
      if (appliedCoupon.type === 'percent') {
        couponDiscount = Math.round((subtotal * appliedCoupon.value) / 100);
      } else if (appliedCoupon.type === 'flat') {
        couponDiscount = Math.min(subtotal, appliedCoupon.value);
      }
    }

    const discountedSubtotal = Math.max(0, subtotal - couponDiscount);
    const delivery = discountedSubtotal >= 999 || discountedSubtotal === 0 ? 0 : 99;
    const grandTotal = discountedSubtotal > 0 ? discountedSubtotal + delivery : 0;

    updatePriceDisplay(totalMrp, mrpSavings, couponDiscount, delivery, grandTotal);

    if (placeBtn) {
      placeBtn.disabled = false;
      placeBtn.innerHTML = `<span>Pay ${formatINR(grandTotal)} & Place Order</span><span id="btnArrow">&rarr;</span>`;
    }
  }

  function updatePriceDisplay(totalMrp, mrpSavings, couponDiscount, delivery, grandTotal = 0) {
    const mrpEl = document.getElementById('summaryMrpVal');
    const savingsRow = document.getElementById('summarySavingsRow');
    const savingsEl = document.getElementById('summarySavingsVal');
    const couponRow = document.getElementById('summaryCouponRow');
    const couponVal = document.getElementById('summaryCouponVal');
    const deliveryEl = document.getElementById('summaryDeliveryVal');
    const grandTotalEl = document.getElementById('summaryGrandTotalVal');

    if (mrpEl) mrpEl.textContent = formatINR(totalMrp);

    if (savingsRow && savingsEl) {
      if (mrpSavings > 0) {
        savingsRow.style.display = 'flex';
        savingsEl.textContent = `-${formatINR(mrpSavings)}`;
      } else {
        savingsRow.style.display = 'none';
      }
    }

    if (couponRow && couponVal) {
      if (couponDiscount > 0) {
        couponRow.style.display = 'flex';
        couponVal.textContent = `-${formatINR(couponDiscount)}`;
      } else {
        couponRow.style.display = 'none';
      }
    }

    if (deliveryEl) {
      deliveryEl.textContent = delivery === 0 ? 'FREE' : formatINR(delivery);
      deliveryEl.style.color = delivery === 0 ? '#34D399' : '#FFFFFF';
    }

    if (grandTotalEl) grandTotalEl.textContent = formatINR(grandTotal);
  }

  // 5. Coupon Handling
  function bindCouponHandlers() {
    const couponInput = document.getElementById('couponInput');
    const applyBtn = document.getElementById('applyCouponBtn');
    const appliedTag = document.getElementById('appliedCouponTag');
    const appliedText = document.getElementById('appliedCouponText');
    const removeBtn = document.getElementById('removeCouponBtn');

    if (!applyBtn || !couponInput) return;

    applyBtn.onclick = () => {
      const code = couponInput.value.trim().toUpperCase();
      if (!code) {
        showCheckoutNotice('Please enter a promo code');
        return;
      }

      if (COUPONS[code]) {
        appliedCoupon = { code, ...COUPONS[code] };
        couponInput.value = '';
        if (appliedTag) appliedTag.style.display = 'inline-flex';
        if (appliedText) appliedText.textContent = `${code} applied (${appliedCoupon.label})`;
        hydrateCartSummary();
        showCheckoutNotice(`Coupon ${code} applied successfully!`, true);
      } else {
        showCheckoutNotice('Invalid or expired coupon code. Try HYPE10 or WELCOME50', false);
      }
    };

    if (removeBtn) {
      removeBtn.onclick = () => {
        appliedCoupon = null;
        if (appliedTag) appliedTag.style.display = 'none';
        hydrateCartSummary();
        showCheckoutNotice('Coupon removed');
      };
    }
  }

  // 6. Payment Method Selection
  function bindPaymentOptions() {
    const cards = document.querySelectorAll('.payment-option-card');
    const subnote = document.getElementById('paymentSubnote');

    cards.forEach((card) => {
      card.addEventListener('click', () => {
        cards.forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        selectedPaymentMethod = card.dataset.method || 'UPI';

        if (subnote) {
          if (selectedPaymentMethod === 'UPI') {
            subnote.innerHTML = '⚡ <strong>Instant UPI Checkout:</strong> Safe, seamless payment without sharing card details.';
          } else if (selectedPaymentMethod === 'Card') {
            subnote.innerHTML = '🔒 <strong>Credit/Debit Card:</strong> 100% secure payment gateway.';
          } else if (selectedPaymentMethod === 'COD') {
            subnote.innerHTML = '💵 <strong>Cash on Delivery:</strong> Please keep exact cash ready upon delivery at your doorstep.';
          }
        }
      });
    });
  }

  // 6b. Billing Address & GST Controls
  function bindBillingOptions() {
    const sameCheckbox = document.getElementById('billingSameAsShipping');
    const billingForm = document.getElementById('billingAddressForm');
    const toggleGstBtn = document.getElementById('toggleCompanyGstBtn');
    const gstFields = document.getElementById('companyGstFields');

    if (sameCheckbox && billingForm) {
      sameCheckbox.addEventListener('change', () => {
        billingForm.style.display = sameCheckbox.checked ? 'none' : 'block';
      });
    }

    if (toggleGstBtn && gstFields) {
      toggleGstBtn.addEventListener('click', () => {
        const isHidden = gstFields.style.display === 'none' || !gstFields.style.display;
        gstFields.style.display = isHidden ? 'block' : 'none';
        toggleGstBtn.innerHTML = isHidden
          ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/></svg><span>Hide Company & GSTIN Details</span>`
          : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg><span>Add Company Name & GSTIN for Tax Invoice (Optional)</span>`;
      });
    }
  }

  // 7. Place Order Submission
  function bindPlaceOrder() {
    const placeBtn = document.getElementById('placeOrderBtn');
    if (!placeBtn) return;

    placeBtn.onclick = async () => {
      const cart = getCheckoutCart();
      if (cart.length === 0) {
        showCheckoutNotice(isBuyNowMode ? 'Your Buy Now session has expired' : 'Your cart is empty');
        return;
      }

      // Read Inputs
      const custName = document.getElementById('custName')?.value.trim();
      const custEmail = document.getElementById('custEmail')?.value.trim();
      const rawPhone = document.getElementById('custPhone')?.value.trim();
      const line1 = document.getElementById('addrLine1')?.value.trim();
      const line2 = document.getElementById('addrLine2')?.value.trim();
      const city = document.getElementById('addrCity')?.value.trim();
      const state = document.getElementById('addrState')?.value.trim();
      const pincode = document.getElementById('addrPincode')?.value.trim();

      // Validations
      if (!custName) {
        highlightError('custName', 'Please enter your full name');
        return;
      }

      if (!custEmail || !/^\S+@\S+\.\S+$/.test(custEmail)) {
        highlightError('custEmail', 'Please enter a valid email address');
        return;
      }

      const cleanPhone = normalizeIndianPhone(rawPhone);
      if (!cleanPhone) {
        highlightError('custPhone', 'Please enter a valid 10-digit Indian mobile number (e.g. 9876543210)');
        return;
      }

      if (!line1) {
        highlightError('addrLine1', 'Please enter flat/house number and building name');
        return;
      }

      if (!city) {
        highlightError('addrCity', 'Please enter your city');
        return;
      }

      if (!state) {
        highlightError('addrState', 'Please select your state');
        return;
      }

      if (!pincode || !/^[1-9][0-9]{5}$/.test(pincode)) {
        highlightError('addrPincode', 'Please enter a valid 6-digit Indian PIN code');
        return;
      }

      // Billing Address & GST Validations & Formatting
      const sameAsShipping = document.getElementById('billingSameAsShipping')?.checked !== false;
      const billingCompany = document.getElementById('billingCompanyName')?.value.trim() || '';
      const billingGstin = document.getElementById('billingGstin')?.value.trim().toUpperCase() || '';

      let billingAddress = null;
      if (sameAsShipping) {
        billingAddress = {
          fullName: custName,
          companyName: billingCompany,
          gstin: billingGstin,
          addressLine1: line1,
          addressLine2: line2 || '',
          city,
          state,
          pincode,
          country: 'India',
          phone: cleanPhone,
        };
      } else {
        const bName = document.getElementById('billingFullName')?.value.trim();
        const bPhone = document.getElementById('billingPhone')?.value.trim();
        const bLine1 = document.getElementById('billingAddrLine1')?.value.trim();
        const bLine2 = document.getElementById('billingAddrLine2')?.value.trim();
        const bCity = document.getElementById('billingCity')?.value.trim();
        const bState = document.getElementById('billingState')?.value.trim();
        const bPincode = document.getElementById('billingPincode')?.value.trim();

        if (!bName) {
          highlightError('billingFullName', 'Please enter billing contact name');
          return;
        }
        if (!bLine1) {
          highlightError('billingAddrLine1', 'Please enter billing address line 1');
          return;
        }
        if (!bCity) {
          highlightError('billingCity', 'Please enter billing city');
          return;
        }
        if (!bState) {
          highlightError('billingState', 'Please enter billing state');
          return;
        }
        if (!bPincode || !/^[1-9][0-9]{5}$/.test(bPincode)) {
          highlightError('billingPincode', 'Please enter a valid 6-digit billing PIN code');
          return;
        }

        billingAddress = {
          fullName: bName,
          companyName: billingCompany,
          gstin: billingGstin,
          addressLine1: bLine1,
          addressLine2: bLine2 || '',
          city: bCity,
          state: bState,
          pincode: bPincode,
          country: 'India',
          phone: bPhone ? (normalizeIndianPhone(bPhone) || bPhone) : cleanPhone,
        };
      }

      // Format payload
      const orderPayload = {
        sessionId: (window.HypeCart?.getSessionId && window.HypeCart.getSessionId()) || localStorage.getItem('hype_cart_session_id') || ('cs_' + Date.now()),
        customer: {
          name: custName,
          email: custEmail,
          phone: cleanPhone,
        },
        shippingAddress: {
          line1,
          line2: line2 || '',
          city,
          state,
          pincode,
          country: 'India',
        },
        billingAddress,
        items: cart.map((item) => ({
          productId: item.productId || item.slug || `prod_${Date.now()}`,
          title: item.title,
          slug: item.slug || '',
          price: Number(item.price) || 0,
          mrp: Number(item.mrp) || Number(item.price) || 0,
          image: item.image || '',
          size: item.size || 'M',
          color: item.color || 'Standard',
          quantity: Math.max(1, parseInt(item.quantity, 10) || 1),
        })),
        paymentMethod: selectedPaymentMethod,
        notes: appliedCoupon ? `Coupon: ${appliedCoupon.code}` : '',
      };

      // Set Loading State
      placeBtn.disabled = true;
      placeBtn.innerHTML = `<div class="spinner"></div><span>Processing Order...</span>`;

      try {
        const headers = { 'Content-Type': 'application/json' };
        if (userToken) {
          headers['Authorization'] = `Bearer ${userToken}`;
        }

        const res = await fetch(`${API_BASE}/orders/razorpay/create`, {
          method: 'POST',
          headers,
          body: JSON.stringify(orderPayload),
        });

        const createData = await res.json().catch(() => ({}));
        if (!res.ok || !createData.success) {
          const errMsg = createData.message || createData.error || 'Failed to initiate Razorpay payment';
          showCheckoutNotice(errMsg, false);
          alert(errMsg);
          placeBtn.disabled = false;
          placeBtn.innerHTML = '<span>Place Order</span>';
          return;
        }

        if (typeof Razorpay === 'undefined') {
          showCheckoutNotice('Razorpay SDK failed to load. Please refresh and try again.', false);
          placeBtn.disabled = false;
          placeBtn.innerHTML = '<span>Place Order</span>';
          return;
        }

        const rzp = new Razorpay({
          key: createData.keyId,
          amount: createData.amount,
          currency: createData.currency || 'INR',
          name: 'HYPE',
          order_id: createData.razorpayOrderId,
          prefill: {
            name: custName,
            email: custEmail,
            contact: cleanPhone,
          },
          theme: { color: '#0a0a0c' },
          handler: async (rzpRes) => {
            try {
              const verifyRes = await fetch(`${API_BASE}/orders/razorpay/verify`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  razorpay_order_id: rzpRes.razorpay_order_id,
                  razorpay_payment_id: rzpRes.razorpay_payment_id,
                  razorpay_signature: rzpRes.razorpay_signature,
                  orderId: createData.orderId,
                }),
              });
              const data = await verifyRes.json();
              if (data.success && data.order) {
                if (isBuyNowMode) {
                  sessionStorage.removeItem('hype_buy_now_item');
                } else if (window.hypeCart) {
                  window.hypeCart.clearCart();
                } else {
                  localStorage.removeItem('hype_cart');
                }
                if (window.HypeCart?.resetSessionId) {
                  window.HypeCart.resetSessionId();
                } else {
                  localStorage.setItem('hype_cart_session_id', 'cs_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9));
                }
                renderOrderConfirmed(data.order, orderPayload);
              } else {
                showCheckoutNotice(data.error || data.message || 'Payment verification failed', false);
                placeBtn.disabled = false;
                placeBtn.innerHTML = '<span>Place Order</span>';
              }
            } catch (verifyErr) {
              console.error('[RAZORPAY VERIFY ERROR]:', verifyErr);
              showCheckoutNotice('Payment verification failed. Please contact support.', false);
              placeBtn.disabled = false;
              placeBtn.innerHTML = '<span>Place Order</span>';
            }
          },
          modal: {
            ondismiss: () => {
              placeBtn.disabled = false;
              placeBtn.innerHTML = '<span>Place Order</span>';
            },
          },
        });
        rzp.open();
        return;

        if (false) {
          // If guest, auto-save the generated customer token & user
          if (data.token) {
            localStorage.setItem('hype_user_token', data.token);
          }
          if (data.user) {
            localStorage.setItem('hype_user_data', JSON.stringify(data.user));
          }
          if (data.addresses && activeUser) {
            activeUser.addresses = data.addresses;
            localStorage.setItem('hype_user_data', JSON.stringify(activeUser));
          }

          // Clear cart / buy now item
          if (isBuyNowMode) {
            sessionStorage.removeItem('hype_buy_now_item');
            // Existing cart in localStorage remains untouched
          } else {
            if (window.hypeCart) {
              window.hypeCart.clearCart();
            } else {
              localStorage.removeItem('hype_cart');
            }
          }

          // Generate fresh cart session ID so post-purchase actions start clean
          if (window.HypeCart?.resetSessionId) {
            window.HypeCart.resetSessionId();
          } else {
            localStorage.setItem('hype_cart_session_id', 'cs_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9));
          }

          // Render Success Screen
          renderOrderConfirmed(data.order, orderPayload);
        } else {
          placeBtn.disabled = false;
          hydrateCartSummary();
          showCheckoutNotice(data.error || 'Failed to place order. Please try again.', false);
          if (res.status === 403 || data.code === 'ACCOUNT_BLOCKED') {
            localStorage.removeItem('hype_user_token');
            localStorage.removeItem('hype_user_data');
            userToken = null;
            activeUser = null;
            hydrateCustomerAuth();
            if (typeof window.hypeRenderLockoutModal === 'function') {
              window.hypeRenderLockoutModal(data.message || data.error);
            } else if (typeof window.hypeShowSuspendedBanner === 'function') {
              window.hypeShowSuspendedBanner(data.message || data.error);
            } else if (typeof window.hypeAlert === 'function') {
              window.hypeAlert('Account Suspended', data.message || data.error || 'Your account has been restricted by HYPE administration.');
            }
          }
        }
      } catch (err) {
        console.error('Order placement error:', err);
        placeBtn.disabled = false;
        hydrateCartSummary();
        showCheckoutNotice('Network error occurred. Please check your connection and try again.', false);
      }
    };
  }

  // 8. Render Order Confirmed Screen
  function renderOrderConfirmed(order, payload) {
    const grid = document.getElementById('checkoutGrid');
    const successView = document.getElementById('orderSuccessContainer');
    if (!grid || !successView) return;

    grid.style.display = 'none';
    successView.style.display = 'block';

    // Populate Receipt Details
    const orderNumEl = document.getElementById('receiptOrderNumber');
    const paymentEl = document.getElementById('receiptPaymentMethod');
    const totalEl = document.getElementById('receiptTotalAmount');
    const addrEl = document.getElementById('receiptShippingAddress');
    const itemsList = document.getElementById('receiptItemsList');
    const subtitleEl = document.getElementById('orderSuccessSubtitle');

    if (orderNumEl) orderNumEl.textContent = order.orderNumber || `#ORD-${order._id.slice(-6).toUpperCase()}`;
    if (paymentEl) paymentEl.textContent = order.paymentMethod || selectedPaymentMethod;
    if (totalEl) totalEl.textContent = formatINR(order.totalAmount || order.grandTotal || 0);

    const downloadInvoiceBtn = document.getElementById('downloadInvoiceBtn');
    if (downloadInvoiceBtn) {
      const orderId = order._id || order.id || order.orderNumber;
      downloadInvoiceBtn.href = `${isPages ? '../' : ''}invoice.html?orderId=${encodeURIComponent(orderId)}`;
    }

    if (subtitleEl) {
      subtitleEl.textContent = `A confirmation has been sent to ${payload.customer.email}. Dispatching to ${payload.customer.name} soon!`;
    }

    if (addrEl) {
      addrEl.innerHTML = `
        <strong>${payload.customer.name}</strong> • +91 ${payload.customer.phone}<br>
        ${payload.shippingAddress.line1}${payload.shippingAddress.line2 ? ', ' + payload.shippingAddress.line2 : ''}<br>
        ${payload.shippingAddress.city}, ${payload.shippingAddress.state} - ${payload.shippingAddress.pincode}
      `;
    }

    if (itemsList && Array.isArray(payload.items)) {
      itemsList.innerHTML = payload.items
        .map((item) => {
          const img = formatAsset(item.image);
          return `
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08);">
              <div style="display: flex; align-items: center; gap: 10px;">
                <img src="${img}" style="width: 38px; height: 38px; border-radius: 6px; object-fit: cover;" onerror="this.onerror=null;this.src='${formatAsset('assets/images/logo.png')}';this.classList.add('hype-logo-fallback-sm');">
                <div>
                  <div style="font-size: 13px; font-weight: 700; color: #FFFFFF;">${item.title}</div>
                  <div style="font-size: 11px; color: #94A3B8;">Size: ${item.size} | Colour: ${item.color} | Qty: ${item.quantity}</div>
                </div>
              </div>
              <span style="font-size: 13px; font-weight: 700; color: #FFEABD;">${formatINR(item.price * item.quantity)}</span>
            </div>
          `;
        })
        .join('');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 9. Alert & Error Highlighting Helper
  function highlightError(fieldId, message) {
    let field = document.getElementById(fieldId);
    if (fieldId === 'addrState') {
      const trigger = document.getElementById('checkoutStateDropdownTrigger');
      if (trigger) field = trigger;
    }
    if (field) {
      field.focus();
      field.style.borderColor = '#F87171';
      field.style.boxShadow = '0 0 0 3px rgba(248, 113, 113, 0.25)';
      setTimeout(() => {
        field.style.borderColor = '';
        field.style.boxShadow = '';
      }, 3000);
    }
    showCheckoutNotice(message, false);
  }

  function showCheckoutNotice(message, isSuccess = true) {
    if (window.hypeAlert) {
      window.hypeAlert(isSuccess ? 'Checkout' : 'Attention', message);
    } else if (window.hypeCart && typeof window.hypeCart.showToast === 'function') {
      window.hypeCart.showToast(message, isSuccess);
    } else {
      alert(message);
    }
  }

  // DOM Ready Initialization
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCheckout);
  } else {
    initCheckout();
  }
})();
