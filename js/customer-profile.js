/**
 * HYPE E-Commerce — Customer Profile Center
 * Manages customer account overview, live order history (GET /api/orders/my-orders),
 * live MongoDB wishlist (GET /api/auth/wishlist), saved shipping addresses,
 * profile editing, and secure session termination.
 */

(function () {
  'use strict';

  const isPages = window.location.pathname.includes('/pages/');
  const API_BASE = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  const token = localStorage.getItem('hype_user_token');

  // 1. Auth-Gate Protection
  if (!token) {
    const loginUrl = (isPages ? 'login.html' : 'login.html') + '?redirect=' + encodeURIComponent(window.location.href);
    window.location.href = loginUrl;
    return;
  }

  // DOM Elements
  const greetingEl = document.getElementById('profileGreeting');
  const nameEl = document.getElementById('profileName');
  const emailEl = document.getElementById('profileEmail');
  const phoneEl = document.getElementById('profilePhone');
  const ordersCountEl = document.getElementById('profileOrdersCount');
  const wishlistCountEl = document.getElementById('profileWishlistCount');
  const ordersContainer = document.getElementById('profileOrdersContainer');
  const wishlistContainer = document.getElementById('profileWishlistContainer');
  const addressesContainer = document.getElementById('profileAddressesContainer');
  const tabBtns = document.querySelectorAll('.profile-nav-tab');
  const viewSections = document.querySelectorAll('.profile-view-section');

  let currentUser = null;

  // Helper: Format Indian Rupee Currency
  function formatINR(val) {
    return '₹' + Number(val || 0).toLocaleString('en-IN');
  }

  // Helper: Format Date
  function formatDate(dStr) {
    if (!dStr) return '';
    const d = new Date(dStr);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  // Helper: Clean Indian Mobile
  function normalizeIndianPhone(phone) {
    if (!phone) return '';
    const clean = String(phone).replace(/[\s\-\+]/g, '');
    let tenDigit = clean;
    if (clean.length === 12 && clean.startsWith('91')) {
      tenDigit = clean.slice(2);
    } else if (clean.length === 11 && clean.startsWith('0')) {
      tenDigit = clean.slice(1);
    }
    return tenDigit;
  }

  // 2. Tab Navigation
  function switchTab(targetTab) {
    tabBtns.forEach((btn) => {
      if (btn.dataset.tab === targetTab) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    viewSections.forEach((sec) => {
      if (sec.id === `section-${targetTab}`) {
        sec.style.display = 'block';
      } else {
        sec.style.display = 'none';
      }
    });

    if (window.location.hash !== `#${targetTab}`) {
      history.replaceState(null, null, `#${targetTab}`);
    }

    if (targetTab === 'orders') loadMyOrders();
    if (targetTab === 'wishlist') loadMyWishlist();
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
    });
  });

  // 3. Load Profile Information
  async function loadUserProfile() {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401 || res.status === 403) {
        if (res.status === 403) {
          localStorage.setItem('hype_blocked_state', 'true');
          if (typeof window.hypeRenderLockoutModal === 'function') {
            window.hypeRenderLockoutModal();
            return;
          }
        }
        localStorage.removeItem('hype_user_token');
        localStorage.removeItem('hype_user_data');
        const blockedParam = res.status === 403 ? '?blocked=1' : '';
        window.location.replace((isPages ? 'login.html' : 'login.html') + blockedParam);
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load profile');
      }

      currentUser = data.user;
      localStorage.setItem('hype_user_data', JSON.stringify(currentUser));

      // Render Greeting & Info
      const firstName = currentUser.name ? currentUser.name.split(' ')[0] : 'Member';
      const hour = new Date().getHours();
      const timeGreeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

      if (greetingEl) {
        greetingEl.innerHTML = `Hi, ${firstName}!<br><span style="font-size: 15px; font-weight: 600; color: #FFEABD;">${timeGreeting}</span>`;
      }

      if (nameEl) nameEl.textContent = currentUser.name || 'HYPE Member';
      if (emailEl) emailEl.textContent = currentUser.email || '';
      if (phoneEl) {
        phoneEl.textContent = currentUser.phone ? `+91 ${currentUser.phone}` : 'No phone linked — tap Edit';
      }

      if (wishlistCountEl) wishlistCountEl.textContent = currentUser.wishlistCount || 0;

      renderAddresses(currentUser.addresses || []);
    } catch (err) {
      console.warn('[PROFILE LOAD ERROR]:', err);
    }
  }

  // 4. Load Customer Orders
  async function loadMyOrders() {
    if (!ordersContainer) return;
    ordersContainer.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: #94A3B8;">
        <div style="display: inline-block; width: 28px; height: 28px; border: 3px solid rgba(255,234,189,0.2); border-top-color: #FFEABD; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
        <p style="margin-top: 12px; font-size: 13.5px;">Loading your orders...</p>
      </div>
    `;

    try {
      const res = await fetch(`${API_BASE}/orders/my-orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load orders');
      }

      const orders = data.orders || [];
      if (ordersCountEl) ordersCountEl.textContent = orders.length;

      if (orders.length === 0) {
        ordersContainer.innerHTML = `
          <div class="profile-empty-state">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.6"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
            <h4 style="color: #FFFFFF; font-size: 16px; margin: 12px 0 4px;">No Orders Yet</h4>
            <p style="color: #94A3B8; font-size: 13px; margin: 0 0 18px;">You haven't placed any orders yet. Discover our latest oversized drops.</p>
            <a href="${isPages ? 'index.html' : 'index.html'}" class="profile-primary-btn" style="display: inline-flex; width: auto; padding: 0 24px; text-decoration: none;">Start Shopping &rarr;</a>
          </div>
        `;
        return;
      }

      ordersContainer.innerHTML = orders
        .map((ord) => {
          const statusColors = {
            pending: { bg: 'rgba(234, 179, 8, 0.15)', text: '#FBBF24', border: 'rgba(234, 179, 8, 0.35)' },
            confirmed: { bg: 'rgba(59, 130, 246, 0.15)', text: '#60A5FA', border: 'rgba(59, 130, 246, 0.35)' },
            processing: { bg: 'rgba(168, 85, 247, 0.15)', text: '#C084FC', border: 'rgba(168, 85, 247, 0.35)' },
            shipped: { bg: 'rgba(14, 165, 233, 0.15)', text: '#38BDF8', border: 'rgba(14, 165, 233, 0.35)' },
            delivered: { bg: 'rgba(16, 185, 129, 0.15)', text: '#34D399', border: 'rgba(16, 185, 129, 0.35)' },
            cancelled: { bg: 'rgba(239, 68, 68, 0.15)', text: '#F87171', border: 'rgba(239, 68, 68, 0.35)' },
          };
          const pill = statusColors[ord.orderStatus] || statusColors.pending;

          const itemsHtml = (ord.items || [])
            .map((it) => {
              const itemImg = it.image || 'assets/images/logo.png';
              const cleanImg = itemImg.startsWith('..') ? itemImg.replace(/^\.\.\//, '') : itemImg;
              const finalImg = isPages ? `../${cleanImg}` : cleanImg;

              return `
                <div class="order-item-row">
                  <img src="${finalImg}" class="order-item-thumb" onerror="this.onerror=null;this.src='${isPages ? '../' : ''}assets/images/logo.png';this.classList.add('hype-logo-fallback-sm');" alt="${it.name}">
                  <div style="flex: 1; min-width: 0;">
                    <div class="order-item-name">${it.name}</div>
                    <div class="order-item-specs">${it.size ? `Size: ${it.size}` : ''} ${it.color ? `• Colour: ${it.color}` : ''} • Qty: ${it.quantity}</div>
                  </div>
                  <div class="order-item-price">${formatINR(it.price * it.quantity)}</div>
                </div>
              `;
            })
            .join('');

          return `
            <div class="order-card">
              <div class="order-card-header">
                <div>
                  <div class="order-number-badge">Order #${ord.orderNumber}</div>
                  <div class="order-date-text">Placed on ${formatDate(ord.createdAt)}</div>
                </div>
                <span class="order-status-pill" style="background: ${pill.bg}; color: ${pill.text}; border: 1px solid ${pill.border};">
                  ${ord.orderStatus.toUpperCase()}
                </span>
              </div>

              <div class="order-items-box">
                ${itemsHtml}
              </div>

              <div class="order-card-footer" style="flex-wrap: wrap; gap: 12px; align-items: center;">
                <div>
                  <span style="font-size: 11.5px; color: #94A3B8;">Delivery Address</span>
                  <div style="font-size: 12px; color: #CBD5E1; max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                    ${ord.shippingAddress ? `${ord.shippingAddress.line1}, ${ord.shippingAddress.city}` : 'Standard Shipping'}
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 14px; margin-left: auto;">
                  <a href="${isPages ? '../' : ''}invoice.html?orderId=${encodeURIComponent(ord._id || ord.orderNumber)}" target="_blank" class="invoice-download-pill" style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; background: rgba(255, 234, 189, 0.08); border: 1px solid rgba(255, 234, 189, 0.3); border-radius: 8px; color: #FFEABD; font-size: 11.5px; font-weight: 700; text-decoration: none; transition: all 0.2s;">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                    <span>Tax Invoice</span>
                  </a>
                  <div style="text-align: right;">
                    <span style="font-size: 11.5px; color: #94A3B8;">Total Amount</span>
                    <div class="order-total-amount">${formatINR(ord.totalAmount)}</div>
                  </div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      ordersContainer.innerHTML = `<p style="color: #F87171; text-align: center; padding: 20px;">${err.message || 'Error loading orders'}</p>`;
    }
  }

  // 5. Load Customer Wishlist
  async function loadMyWishlist() {
    if (!wishlistContainer) return;
    wishlistContainer.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: #94A3B8;">
        <div style="display: inline-block; width: 28px; height: 28px; border: 3px solid rgba(255,234,189,0.2); border-top-color: #FFEABD; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
        <p style="margin-top: 12px; font-size: 13.5px;">Loading your wishlist...</p>
      </div>
    `;

    try {
      const res = await fetch(`${API_BASE}/auth/wishlist`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load wishlist');
      }

      const items = data.wishlist || [];
      if (wishlistCountEl) wishlistCountEl.textContent = items.length;

      if (items.length === 0) {
        wishlistContainer.innerHTML = `
          <div class="profile-empty-state">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.6"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            <h4 style="color: #FFFFFF; font-size: 16px; margin: 12px 0 4px;">Wishlist is Empty</h4>
            <p style="color: #94A3B8; font-size: 13px; margin: 0 0 18px;">Save pieces you're watching by tapping the heart icon anywhere on the site.</p>
            <a href="${isPages ? 'index.html' : 'index.html'}" class="profile-primary-btn" style="display: inline-flex; width: auto; padding: 0 24px; text-decoration: none;">Explore Drops &rarr;</a>
          </div>
        `;
        return;
      }

      const productsPageUrl = isPages ? 'products.html' : 'products.html';

      wishlistContainer.innerHTML = `
        <div class="wishlist-grid">
          ${items
            .map((p) => {
              const rawImg = (Array.isArray(p.images) && p.images[0]) || p.image || 'assets/images/logo.png';
              const cleanImg = rawImg.startsWith('..') ? rawImg.replace(/^\.\.\//, '') : rawImg;
              const finalImg = isPages ? `../${cleanImg}` : cleanImg;

              return `
                <div class="wishlist-product-card" id="wishlist-item-${p._id}">
                  <a href="${productsPageUrl}?slug=${encodeURIComponent(p.slug || '')}" class="wishlist-img-box">
                    <img src="${finalImg}" alt="${p.name}" onerror="this.onerror=null;this.src='${isPages ? '../' : ''}assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                    ${p.badge ? `<span class="product-card-badge">${p.badge}</span>` : ''}
                  </a>
                  <div class="wishlist-card-details">
                    <a href="${productsPageUrl}?slug=${encodeURIComponent(p.slug || '')}" class="wishlist-card-title">${p.name}</a>
                    <div class="wishlist-card-price">
                      <span>${formatINR(p.price)}</span>
                      ${p.originalPrice && p.originalPrice > p.price ? `<span class="wishlist-old-price">${formatINR(p.originalPrice)}</span>` : ''}
                    </div>
                    <div style="display: flex; gap: 8px; margin-top: 10px;">
                      <a href="${productsPageUrl}?slug=${encodeURIComponent(p.slug || '')}" class="wishlist-view-btn">View Item</a>
                      <button type="button" class="wishlist-remove-btn" onclick="removeFromWishlist('${p._id}')" title="Remove from wishlist">✕</button>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } catch (err) {
      wishlistContainer.innerHTML = `<p style="color: #F87171; text-align: center; padding: 20px;">${err.message || 'Error loading wishlist'}</p>`;
    }
  }

  // Helper: Remove item from wishlist
  window.removeFromWishlist = async function (productId) {
    try {
      const res = await fetch(`${API_BASE}/auth/wishlist/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ productId }),
      });

      const data = await res.json();
      if (data.success) {
        const itemEl = document.getElementById(`wishlist-item-${productId}`);
        if (itemEl) itemEl.remove();
        if (wishlistCountEl) wishlistCountEl.textContent = data.count || 0;
        if (data.count === 0) loadMyWishlist();
      }
    } catch (_) {}
  };

  // 6. Saved Addresses Rendering & Management
  function renderAddresses(addresses) {
    if (!addressesContainer) return;

    if (!addresses || addresses.length === 0) {
      addressesContainer.innerHTML = `
        <div style="padding: 16px; background: rgba(10, 14, 25, 0.6); border: 1px dashed rgba(92, 98, 131, 0.4); border-radius: 12px; text-align: center;">
          <p style="color: #94A3B8; font-size: 13px; margin: 0 0 10px;">No saved shipping addresses yet.</p>
          <button type="button" class="profile-secondary-btn" onclick="openAddressModal()">+ Add New Address</button>
        </div>
      `;
      return;
    }

    addressesContainer.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        ${addresses
          .map(
            (a) => `
            <div class="address-card">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
                <span class="address-label-badge">${a.label || 'Home'} ${a.isDefault ? '• Default' : ''}</span>
                <button type="button" class="address-delete-btn" onclick="deleteAddress('${a._id}')" title="Delete Address">Delete</button>
              </div>
              <div class="address-line">${a.line1}${a.line2 ? `, ${a.line2}` : ''}</div>
              <div class="address-line">${a.city}, ${a.state} - <strong>${a.pincode}</strong></div>
            </div>
          `
          )
          .join('')}
        <button type="button" class="profile-secondary-btn" style="margin-top: 6px;" onclick="openAddressModal()">+ Add Another Address</button>
      </div>
    `;
  }

  window.deleteAddress = async function (addressId) {
    const confirmed = typeof window.hypeConfirm === 'function'
      ? await window.hypeConfirm({
          title: 'Remove Address',
          message: 'Are you sure you want to remove this saved delivery address?',
          confirmText: 'Remove',
          cancelText: 'Cancel',
          danger: true,
        })
      : false;
    if (!confirmed) return;
    try {
      const res = await fetch(`${API_BASE}/auth/address/${addressId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        renderAddresses(data.addresses);
        if (typeof window.hypeToast === 'function') window.hypeToast('Address removed.', 'success');
      }
    } catch (_) {}
  };

  // 7. Modals: Edit Profile & Add Address
  const editProfileModal = document.getElementById('editProfileModal');
  const editProfileForm = document.getElementById('editProfileForm');
  const editNameInput = document.getElementById('editNameInput');
  const editEmailInput = document.getElementById('editEmailInput');
  const editPhoneInput = document.getElementById('editPhoneInput');

  window.openEditProfileModal = function () {
    if (!currentUser) return;
    if (editNameInput) editNameInput.value = currentUser.name || '';
    if (editEmailInput) editEmailInput.value = currentUser.email || '';
    if (editPhoneInput) editPhoneInput.value = currentUser.phone || '';
    if (editProfileModal) editProfileModal.style.display = 'flex';
  };

  window.closeEditProfileModal = function () {
    if (editProfileModal) editProfileModal.style.display = 'none';
  };

  if (editProfileForm) {
    editProfileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = editNameInput ? editNameInput.value.trim() : '';
      const email = editEmailInput ? editEmailInput.value.trim() : '';
      const rawPhone = editPhoneInput ? editPhoneInput.value.trim() : '';
      const cleanPhone = normalizeIndianPhone(rawPhone);

      if (rawPhone && !/^[6-9]\d{9}$/.test(cleanPhone)) {
        if (typeof window.hypeToast === 'function') window.hypeToast('Please enter a valid 10-digit Indian mobile number.', 'error');
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/auth/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name, email, phone: cleanPhone }),
        });

        const data = await res.json();
        if (data.success && data.user) {
          currentUser = data.user;
          localStorage.setItem('hype_user_data', JSON.stringify(data.user));
          closeEditProfileModal();
          loadUserProfile();
          if (typeof window.hypeToast === 'function') window.hypeToast('Profile updated successfully.', 'success');
        } else {
          if (typeof window.hypeToast === 'function') window.hypeToast(data.error || 'Failed to update profile.', 'error');
        }
      } catch (err) {
        if (typeof window.hypeToast === 'function') window.hypeToast('Error updating profile.', 'error');
      }
    });
  }

  // Address Modal & Searchable State Dropdown
  const addressModal = document.getElementById('addAddressModal');
  const addressForm = document.getElementById('addAddressForm');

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

  function initModalStateDropdown() {
    const wrapper = document.getElementById('modalStateDropdownWrapper');
    const trigger = document.getElementById('modalStateDropdownTrigger');
    const textEl = document.getElementById('modalStateSelectedText');
    const hiddenInput = document.getElementById('addrState');
    const menu = document.getElementById('modalStateDropdownMenu');
    const searchInput = document.getElementById('modalStateSearchInput');
    const optionsList = document.getElementById('modalStateOptionsList');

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
          hiddenInput.value = val;
          textEl.textContent = val;
          textEl.classList.add('selected');
          closeDropdown();
        });
      });
    }

    function openDropdown() {
      wrapper.classList.add('open');
      menu.classList.add('open');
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

  window.openAddressModal = function () {
    if (addressForm) {
      addressForm.reset();
      const addrState = document.getElementById('addrState');
      const stateText = document.getElementById('modalStateSelectedText');
      if (addrState) addrState.value = '';
      if (stateText) {
        stateText.textContent = 'Select State / UT';
        stateText.classList.remove('selected');
      }
    }
    if (addressModal) addressModal.style.display = 'flex';
  };

  window.closeAddressModal = function () {
    if (addressModal) addressModal.style.display = 'none';
  };

  if (addressForm) {
    addressForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = document.getElementById('addrLabel').value;
      const line1 = document.getElementById('addrLine1').value.trim();
      const line2 = document.getElementById('addrLine2').value.trim();
      const city = document.getElementById('addrCity').value.trim();
      const state = document.getElementById('addrState').value.trim();
      const pincode = document.getElementById('addrPincode').value.trim();

      if (!/^[1-9][0-9]{5}$/.test(pincode)) {
        if (typeof window.hypeToast === 'function') window.hypeToast('Please enter a valid 6-digit Indian PIN code.', 'error');
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/auth/address`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ label, line1, line2, city, state, pincode }),
        });

        const data = await res.json();
        if (data.success) {
          closeAddressModal();
          addressForm.reset();
          renderAddresses(data.addresses);
          if (typeof window.hypeToast === 'function') window.hypeToast('Address added successfully.', 'success');
        } else {
          if (typeof window.hypeToast === 'function') window.hypeToast(data.error || 'Failed to add address.', 'error');
        }
      } catch (_) {
        if (typeof window.hypeToast === 'function') window.hypeToast('Error adding address.', 'error');
      }
    });
  }

  // 8. Log Out Handler
  window.handleCustomerLogout = function () {
    if (typeof window.hypeCustomerLogout === 'function') {
      return window.hypeCustomerLogout();
    }
    try {
      fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
    } catch (_) {}
    ['hype_user_token', 'hype_user_data', 'hype_blocked_state', 'hype_pending_wishlist'].forEach((k) => {
      try { localStorage.removeItem(k); } catch (_) {}
      try { sessionStorage.removeItem(k); } catch (_) {}
    });
    window.location.href = isPages ? '../index.html' : 'index.html';
  };

  // Handedness State Management on Profile Page
  window.syncHandednessButtons = window.syncHandednessButtons || function () {
    const isLeft = document.documentElement.classList.contains('left-handed-mode') ||
                   localStorage.getItem('hype_handedness') === 'left';

    if (isLeft) {
      document.documentElement.classList.add('left-handed-mode');
    } else {
      document.documentElement.classList.remove('left-handed-mode');
    }

    const swapIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" style="width: 18px; height: 18px; min-width: 18px; min-height: 18px; flex-shrink: 0;"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';
    const targetLabel = isLeft ? 'Change to right-handed mode' : 'Change to left-handed mode';

    const buttons = document.querySelectorAll('[data-action="toggle-handedness"], .profile-handed-mode-btn, #toggleHandednessBtn, #mobileHandedModeBtn');
    buttons.forEach((btn) => {
      if (btn.classList.contains('profile-logout-btn') || /log\s*out/i.test(btn.textContent)) return;
      btn.setAttribute('data-action', 'toggle-handedness');
      btn.setAttribute('aria-label', targetLabel);
      btn.setAttribute('title', targetLabel);
      const labelSpan = btn.querySelector('.handedness-label, span');
      if (labelSpan) {
        labelSpan.textContent = targetLabel;
      } else {
        btn.innerHTML = swapIcon + '<span class="handedness-label">' + targetLabel + '</span>';
      }
    });
  };

  window.toggleHypeHandedness = window.toggleHypeHandedness || function () {
    const isCurrentlyLeft = document.documentElement.classList.contains('left-handed-mode');
    const newMode = isCurrentlyLeft ? 'right' : 'left';

    if (newMode === 'left') {
      document.documentElement.classList.add('left-handed-mode');
      try { localStorage.setItem('hype_handedness', 'left'); } catch (e) {}
    } else {
      document.documentElement.classList.remove('left-handed-mode');
      try { localStorage.setItem('hype_handedness', 'right'); } catch (e) {}
    }

    window.syncHandednessButtons();
    window.dispatchEvent(new CustomEvent('hype:handedness-changed', { detail: { handedness: newMode } }));
  };

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-action="toggle-handedness"], .profile-handed-mode-btn, #toggleHandednessBtn, #mobileHandedModeBtn');
    if (trigger) {
      if (trigger.classList.contains('profile-logout-btn') || /log\s*out/i.test(trigger.textContent)) return;
      e.preventDefault();
      e.stopPropagation();
      window.toggleHypeHandedness();
    }
  });

  window.syncHandednessButtons();

  // Wire inline logout button if present
  document.querySelectorAll('.profile-logout-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      handleCustomerLogout();
    });
  });

  // 9. Initial Load & Hash Route Handling
  initModalStateDropdown();
  loadUserProfile();

  // Instant Block & Session Verification Heartbeat
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && localStorage.getItem('hype_user_token')) {
      loadUserProfile();
    }
  });
  window.addEventListener('focus', () => {
    if (localStorage.getItem('hype_user_token')) {
      loadUserProfile();
    }
  });
  setInterval(() => {
    if (localStorage.getItem('hype_user_token')) {
      loadUserProfile();
    }
  }, 15000);

  const initialHash = window.location.hash.replace('#', '') || 'overview';
  if (['overview', 'orders', 'wishlist', 'addresses'].includes(initialHash)) {
    switchTab(initialHash);
  } else {
    switchTab('overview');
  }
})();
