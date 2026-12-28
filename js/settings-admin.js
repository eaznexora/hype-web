(() => {
  'use strict';

  const API_BASE =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? 'http://localhost:5000/api'
      : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  const SECTIONS = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'categories', label: 'Categories' },
    { key: 'products', label: 'Products' },
    { key: 'orders', label: 'Orders' },
    { key: 'cart-activity', label: 'Cart Activity' },
    { key: 'users', label: 'Users' },
    { key: 'inquiries', label: 'Subscribers' },
    { key: 'inventory', label: 'Inventory' },
    { key: 'analytics', label: 'Analytics' },
    { key: 'banners', label: 'Banners' },
    { key: 'settings', label: 'Settings' },
  ];

  function getToken() {
    return localStorage.getItem('hype_admin_token');
  }

  function getAdminUser() {
    try {
      return JSON.parse(localStorage.getItem('hype_admin_user') || '{}');
    } catch (_) {
      return {};
    }
  }

  function showToast(msg, isError = false) {
    const el = document.getElementById('settingsToast');
    if (!el) return;
    el.textContent = msg;
    el.style.borderColor = isError ? 'rgba(248,113,113,0.6)' : 'rgba(232,197,142,0.5)';
    el.style.display = 'block';
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.style.display = 'none';
    }, 3200);
  }

  async function apiFetch(path, options = {}) {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Request failed');
    }
    return data;
  }

  function initTabs(isSuperAdmin) {
    const tabBtns = document.querySelectorAll('.settings-tab-btn');
    const panels = {
      subadmins: document.getElementById('panelSubadmins'),
      invoice: document.getElementById('panelInvoice'),
      social: document.getElementById('panelSocial'),
      seo: document.getElementById('panelSeo'),
    };

    function activateTab(tabName) {
      tabBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
      });
      Object.entries(panels).forEach(([key, panel]) => {
        if (panel) panel.classList.toggle('active', key === tabName);
      });
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => activateTab(btn.dataset.tab));
    });

    if (!isSuperAdmin) {
      const subBtn = document.getElementById('tabBtnSubadmins');
      if (subBtn) subBtn.style.display = 'none';
      if (panels.subadmins) panels.subadmins.style.display = 'none';
      activateTab('social');
    }
  }

  function renderPermissionCheckboxes(selected = []) {
    const grid = document.getElementById('permissionsGrid');
    if (!grid) return;
    grid.innerHTML = SECTIONS.map(
      (s) => `
      <label class="perm-check">
        <input type="checkbox" name="perm" value="${s.key}" ${selected.includes(s.key) ? 'checked' : ''}>
        <span>${s.label}</span>
      </label>`
    ).join('');
  }

  function getSelectedPermissions() {
    return Array.from(document.querySelectorAll('#permissionsGrid input[name="perm"]:checked')).map(
      (el) => el.value
    );
  }

  function resetSubadminForm() {
    document.getElementById('editingSubadminId').value = '';
    document.getElementById('subadminEmail').value = '';
    document.getElementById('subadminEmail').disabled = false;
    document.getElementById('subadminPassword').value = '';
    document.getElementById('subadminPassword').required = true;
    document.getElementById('pwOptionalHint').style.display = 'none';
    document.getElementById('subadminFormTitle').textContent = 'Add Sub-Admin';
    document.getElementById('subadminSubmitBtn').textContent = 'Add Sub-Admin';
    document.getElementById('cancelEditSubadminBtn').style.display = 'none';
    renderPermissionCheckboxes([]);
  }

  async function loadSubadmins() {
    const listEl = document.getElementById('subadminList');
    if (!listEl) return;
    try {
      const data = await apiFetch('/admin/subadmins');
      const items = data.subadmins || [];
      if (items.length === 0) {
        listEl.innerHTML = '<p style="color:#94a3b8;font-size:0.88rem;">No sub-admins created yet.</p>';
        return;
      }
      listEl.innerHTML = items
        .map(
          (sa) => `
        <div class="subadmin-row" data-id="${sa._id}">
          <div class="subadmin-info">
            <div class="subadmin-email">${sa.email}</div>
            <div class="subadmin-perms">
              ${(sa.permissions || []).map((p) => `<span class="perm-pill">${p}</span>`).join('') || '<span style="color:#64748b;font-size:0.8rem;">No sections assigned</span>'}
            </div>
          </div>
          <div class="subadmin-actions">
            <button type="button" class="btn-sm-ghost edit-sa-btn">Edit</button>
            <button type="button" class="btn-sm-danger delete-sa-btn">Delete</button>
          </div>
        </div>`
        )
        .join('');

      listEl.querySelectorAll('.edit-sa-btn').forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          const sa = items[idx];
          document.getElementById('editingSubadminId').value = sa._id;
          document.getElementById('subadminEmail').value = sa.email;
          document.getElementById('subadminEmail').disabled = true;
          document.getElementById('subadminPassword').value = '';
          document.getElementById('subadminPassword').required = false;
          document.getElementById('pwOptionalHint').style.display = 'inline';
          document.getElementById('subadminFormTitle').textContent = 'Edit Sub-Admin Permissions';
          document.getElementById('subadminSubmitBtn').textContent = 'Update Sub-Admin';
          document.getElementById('cancelEditSubadminBtn').style.display = 'inline-block';
          renderPermissionCheckboxes(sa.permissions || []);
        });
      });

      listEl.querySelectorAll('.delete-sa-btn').forEach((btn, idx) => {
        btn.addEventListener('click', async () => {
          const sa = items[idx];
          const confirmed = typeof window.hypeConfirm === 'function'
            ? await window.hypeConfirm({
                title: 'Delete Sub-Admin',
                message: `Are you sure you want to permanently remove sub-admin ${sa.email}?`,
                confirmText: 'Delete',
                cancelText: 'Cancel',
                danger: true,
              })
            : false;
          if (!confirmed) return;
          try {
            await apiFetch(`/admin/subadmins/${sa._id}`, { method: 'DELETE' });
            showToast('Sub-admin deleted');
            loadSubadmins();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
    } catch (err) {
      listEl.innerHTML = `<p style="color:#f87171;font-size:0.88rem;">${err.message}</p>`;
    }
  }

  function updateSeoCounters() {
    const titleInput = document.getElementById('seoTitle');
    const descInput = document.getElementById('seoMetaDescription');
    const titleCounter = document.getElementById('seoTitleCounter');
    const descCounter = document.getElementById('seoDescCounter');

    if (titleInput && titleCounter) {
      const len = titleInput.value.length;
      titleCounter.textContent = `${len}/60`;
      titleCounter.classList.toggle('over', len > 60);
    }
    if (descInput && descCounter) {
      const len = descInput.value.length;
      descCounter.textContent = `${len}/160`;
      descCounter.classList.toggle('over', len > 160);
    }
  }

  async function loadSiteSettings() {
    try {
      const data = await apiFetch('/admin/settings');
      const social = data.socialLinks || {};
      const seo = data.homepageSeo || {};
      const inv = data.invoiceConfig || {};

      // Invoice & Bank Coordinates
      if (document.getElementById('invBrandSubtitle')) document.getElementById('invBrandSubtitle').value = inv.brandSubtitle || '';
      if (document.getElementById('invSupplierPhone')) document.getElementById('invSupplierPhone').value = inv.supplierPhone || '';
      if (document.getElementById('invSupplierAddress')) document.getElementById('invSupplierAddress').value = inv.supplierAddress || '';
      if (document.getElementById('invSupplierGstin')) document.getElementById('invSupplierGstin').value = inv.supplierGstin || '';
      if (document.getElementById('invDefaultHsn')) document.getElementById('invDefaultHsn').value = inv.defaultHsn || '61091000';
      if (document.getElementById('invBankName')) document.getElementById('invBankName').value = inv.bankName || '';
      if (document.getElementById('invBankAccountName')) document.getElementById('invBankAccountName').value = inv.bankAccountName || '';
      if (document.getElementById('invBankAccountNo')) document.getElementById('invBankAccountNo').value = inv.bankAccountNo || '';
      if (document.getElementById('invBankIfsc')) document.getElementById('invBankIfsc').value = inv.bankIfsc || '';
      if (document.getElementById('invBankBranch')) document.getElementById('invBankBranch').value = inv.bankBranch || '';
      if (document.getElementById('invSignatoryName')) document.getElementById('invSignatoryName').value = inv.signatoryName || '';

      document.getElementById('socialInstagram').value = social.instagram || '';
      document.getElementById('socialFacebook').value = social.facebook || '';
      document.getElementById('socialTiktok').value = social.tiktok || '';
      document.getElementById('socialYoutube').value = social.youtube || '';

      document.getElementById('seoTitle').value = seo.title || '';
      document.getElementById('seoMetaDescription').value = seo.metaDescription || '';
      updateSeoCounters();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const token = getToken();
    if (!token) {
      window.location.replace('login.html');
      return;
    }

    const adminUser = getAdminUser();
    const isSuperAdmin = !adminUser.role || adminUser.role === 'superadmin' || adminUser.role === 'admin';

    initTabs(isSuperAdmin);
    renderPermissionCheckboxes([]);

    if (isSuperAdmin) {
      loadSubadmins();
    }
    loadSiteSettings();

    const subadminForm = document.getElementById('subadminForm');
    if (subadminForm) {
      subadminForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const editingId = document.getElementById('editingSubadminId').value;
        const email = document.getElementById('subadminEmail').value.trim();
        const password = document.getElementById('subadminPassword').value;
        const permissions = getSelectedPermissions();

        try {
          if (editingId) {
            const payload = { permissions };
            if (password) payload.password = password;
            await apiFetch(`/admin/subadmins/${editingId}`, {
              method: 'PUT',
              body: JSON.stringify(payload),
            });
            showToast('Sub-admin updated');
          } else {
            await apiFetch('/admin/subadmins', {
              method: 'POST',
              body: JSON.stringify({ email, password, permissions }),
            });
            showToast('Sub-admin created');
          }
          resetSubadminForm();
          loadSubadmins();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const cancelBtn = document.getElementById('cancelEditSubadminBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', resetSubadminForm);
    }

    const invoiceForm = document.getElementById('invoiceSettingsForm');
    if (invoiceForm) {
      invoiceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/admin/settings', {
            method: 'PUT',
            body: JSON.stringify({
              invoiceConfig: {
                brandSubtitle: document.getElementById('invBrandSubtitle').value.trim(),
                supplierPhone: document.getElementById('invSupplierPhone').value.trim(),
                supplierAddress: document.getElementById('invSupplierAddress').value.trim(),
                supplierGstin: document.getElementById('invSupplierGstin').value.trim().toUpperCase(),
                defaultHsn: document.getElementById('invDefaultHsn').value.trim(),
                bankName: document.getElementById('invBankName').value.trim(),
                bankAccountName: document.getElementById('invBankAccountName').value.trim(),
                bankAccountNo: document.getElementById('invBankAccountNo').value.trim(),
                bankIfsc: document.getElementById('invBankIfsc').value.trim().toUpperCase(),
                bankBranch: document.getElementById('invBankBranch').value.trim(),
                signatoryName: document.getElementById('invSignatoryName').value.trim(),
              },
            }),
          });
          showToast('Tax invoice & bank coordinates saved successfully');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const socialForm = document.getElementById('socialLinksForm');
    if (socialForm) {
      socialForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/admin/settings', {
            method: 'PUT',
            body: JSON.stringify({
              socialLinks: {
                instagram: document.getElementById('socialInstagram').value.trim(),
                facebook: document.getElementById('socialFacebook').value.trim(),
                tiktok: document.getElementById('socialTiktok').value.trim(),
                youtube: document.getElementById('socialYoutube').value.trim(),
              },
            }),
          });
          showToast('Footer social links saved');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    const seoForm = document.getElementById('seoSettingsForm');
    if (seoForm) {
      seoForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/admin/settings', {
            method: 'PUT',
            body: JSON.stringify({
              homepageSeo: {
                title: document.getElementById('seoTitle').value.trim(),
                metaDescription: document.getElementById('seoMetaDescription').value.trim(),
              },
            }),
          });
          showToast('Homepage SEO settings saved');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    document.getElementById('seoTitle')?.addEventListener('input', updateSeoCounters);
    document.getElementById('seoMetaDescription')?.addEventListener('input', updateSeoCounters);
  });
})();
