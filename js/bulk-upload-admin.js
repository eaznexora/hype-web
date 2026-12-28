/**
 * HYPE Streetwear Admin - Bulk Product Upload Controller
 * High-performance CSV & ZIP importer with live pre-flight parsing and detailed row audit
 */

(function () {
  'use strict';

  // API base URL
  const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  // Auth token check
  const adminToken = localStorage.getItem('hype_admin_token');
  if (!adminToken) {
    window.location.href = 'login.html';
    return;
  }

  // Populate admin profile chip
  try {
    const rawUser = localStorage.getItem('hype_admin_user');
    if (rawUser) {
      const user = JSON.parse(rawUser);
      const nameEl = document.getElementById('topbarAdminName');
      if (nameEl && user.name) {
        nameEl.textContent = user.name;
      }
    }
  } catch (_) {}

  // State
  let selectedCsvFile = null;
  let selectedZipFile = null;
  let parsedRowCount = 0;

  // DOM Elements
  const csvDropzone = document.getElementById('csvDropzone');
  const csvFileInput = document.getElementById('csvFileInput');
  const csvIdleContent = document.getElementById('csvIdleContent');
  const csvFileSelected = document.getElementById('csvFileSelected');
  const csvFileName = document.getElementById('csvFileName');
  const csvFileMeta = document.getElementById('csvFileMeta');
  const btnRemoveCsv = document.getElementById('btnRemoveCsv');

  const zipDropzone = document.getElementById('zipDropzone');
  const zipFileInput = document.getElementById('zipFileInput');
  const zipIdleContent = document.getElementById('zipIdleContent');
  const zipFileSelected = document.getElementById('zipFileSelected');
  const zipFileName = document.getElementById('zipFileName');
  const zipFileMeta = document.getElementById('zipFileMeta');
  const btnRemoveZip = document.getElementById('btnRemoveZip');

  const btnDownloadTemplate = document.getElementById('btnDownloadTemplate');
  const btnResetForm = document.getElementById('btnResetForm');
  const btnSubmitBulkUpload = document.getElementById('btnSubmitBulkUpload');
  const btnSubmitText = document.getElementById('btnSubmitText');
  const uploadStatusBadge = document.getElementById('uploadStatusBadge');

  const progressBar = document.getElementById('bulkUploadProgressBar');
  const progressFill = document.getElementById('progressBarFill');
  const progressStatusText = document.getElementById('progressStatusText');
  const progressPercentText = document.getElementById('progressPercentText');

  const accordionHeader = document.getElementById('accordionHeader');
  const accordionBody = document.getElementById('accordionBody');
  const accordionChevron = document.getElementById('accordionChevron');

  const resultsCard = document.getElementById('resultsCard');
  const previewCard = document.getElementById('previewCard');
  const previewSubheading = document.getElementById('previewSubheading');
  const previewSummaryChips = document.getElementById('previewSummaryChips');
  const previewTableBody = document.getElementById('previewTableBody');
  const kpiTotalRows = document.getElementById('kpiTotalRows');
  const kpiImported = document.getElementById('kpiImported');
  const kpiUpdated = document.getElementById('kpiUpdated');
  const kpiSkipped = document.getElementById('kpiSkipped');
  const kpiErrors = document.getElementById('kpiErrors');
  const kpiExtracted = document.getElementById('kpiExtracted');
  const resultsTableBody = document.getElementById('resultsTableBody');
  const resultsSubheading = document.getElementById('resultsSubheading');

  // Helper: Format bytes
  function formatBytes(bytes, decimals = 1) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  // Toast notification
  function showToast(message, type = 'info') {
    if (window.HypeUI && typeof window.HypeUI.toast === 'function') {
      window.HypeUI.toast(message, type);
      return;
    }
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      padding: 12px 20px;
      background: ${type === 'error' ? 'rgba(239,68,68,0.95)' : type === 'success' ? 'rgba(16,185,129,0.95)' : 'rgba(30,41,59,0.95)'};
      color: #fff;
      font-size: 13px;
      font-weight: 600;
      border-radius: 10px;
      box-shadow: 0 10px 25px rgba(0,0,0,0.4);
      z-index: 99999;
      display: flex;
      align-items: center;
      gap: 10px;
      backdrop-filter: blur(8px);
      transition: opacity 0.3s ease;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Accordion toggle
  if (accordionHeader && accordionBody) {
    accordionHeader.addEventListener('click', () => {
      const isExpanded = accordionBody.style.display !== 'none';
      if (isExpanded) {
        accordionBody.style.display = 'none';
        if (accordionChevron) accordionChevron.style.transform = 'rotate(0deg)';
      } else {
        accordionBody.style.display = 'block';
        if (accordionChevron) accordionChevron.style.transform = 'rotate(180deg)';
      }
    });
  }

  function generateFallbackSampleCsv() {
    const headers = [
      'name', 'slug', 'category', 'subcategory', 'subSubcategory',
      'price', 'originalPrice', 'stock', 'description', 'badge', 'isTrending', 'isActive',
      'images', 'colorVariants', 'sizeVariants',
      'feature1_label', 'feature1_enabled', 'feature2_label', 'feature2_enabled',
      'feature3_label', 'feature3_enabled', 'feature4_label', 'feature4_enabled',
      'homepageSections', 'seo_metaTitle', 'seo_metaDescription', 'seo_keywords', 'seo_canonicalUrl', 'seo_noIndex',
    ];
    const rows = [
      ['HYPE Tactical Utility Sling', 'hype-tactical-utility-sling', 'Accessories', 'Bags & Crossbodies', 'Utility Slings', '2999', '3999', '80', 'Weather-resistant ballistic nylon utility sling.', 'TRENDING', 'true', 'true', 'sling-1.png;sling-2.png', '[{"name":"Obsidian Black","hex":"#111111"}]', 'Free Size', 'Ballistic Nylon Shell', 'true', 'Quick-Release Strap', 'true', 'Water-Repellent', 'true', 'Hidden Rear Pocket', 'true', '1,2', 'HYPE Tactical Utility Sling | Accessories', 'Shop Tactical Utility Sling.', 'sling bag, accessories, utility sling', '', 'false'],
      ['HYPE Heavyweight Oversized Tee', 'hype-heavyweight-oversized-tee', 'Men', 'Topwear', '', '2499', '3499', '100', '280 GSM combed cotton oversized tee.', 'TRENDING', 'true', 'true', 'black-tee-1.png;black-tee-2.png', '[{"name":"Washed Black","hex":"#1c1c1c"}]', 'S,M,L,XL,XXL', '280 GSM Cotton', 'true', 'Drop-Shoulder Fit', 'true', 'Pre-shrunk', 'true', 'Ribbed Collar', 'true', '1,2', 'HYPE Heavyweight Oversized Tee | Mens Topwear', 'Shop Heavyweight Oversized Tee.', 'oversized tee, mens topwear', '', 'false'],
      ['HYPE Retro Court Low-Top', 'hype-retro-court-low-top', 'Footwear', 'Sneakers', 'Low-Tops', '5499', '6999', '45', 'Full-grain leather retro court low-top sneaker.', 'NEW DROP', 'false', 'true', 'sneaker-low-1.png;sneaker-low-2.png', '[{"name":"Chalk White","hex":"#f3f4f6"}]', 'UK7:5499|UK8:5799|UK9:5999:6999:15|UK10:5999|UK11:6299', 'Full-Grain Leather', 'true', 'Dual-Density Foam', 'true', 'Cupsole Grip', 'true', 'Perforated Toe', 'true', '2,3', 'HYPE Retro Court Low-Top | Sneakers', 'Shop Retro Court Low-Top.', 'low-top sneakers, footwear', '', 'false'],
    ];
    const toCell = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes(';'))
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    return [headers.map(toCell).join(','), ...rows.map((r) => r.map(toCell).join(','))].join('\r\n');
  }

  // Download CSV template
  if (btnDownloadTemplate) {
    btnDownloadTemplate.addEventListener('click', async () => {
      try {
        btnDownloadTemplate.disabled = true;
        btnDownloadTemplate.style.opacity = '0.6';

        let blob;
        try {
          const res = await fetch(`${API_BASE}/admin/products/bulk-template`, {
            headers: {
              Authorization: `Bearer ${adminToken}`,
            },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          blob = await res.blob();
        } catch (netErr) {
          console.warn('[TEMPLATE FETCH FALLBACK]:', netErr.message);
          blob = new Blob([generateFallbackSampleCsv()], { type: 'text/csv;charset=utf-8;' });
        }

        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'hype-bulk-products-template.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        showToast('Sample CSV template downloaded successfully.', 'success');
      } catch (err) {
        console.error('[DOWNLOAD TEMPLATE ERROR]:', err);
        showToast(err.message || 'Error downloading sample CSV.', 'error');
      } finally {
        btnDownloadTemplate.disabled = false;
        btnDownloadTemplate.style.opacity = '1';
      }
    });
  }

  // CSV Dropzone Events
  if (csvDropzone && csvFileInput) {
    csvDropzone.addEventListener('click', (e) => {
      if (e.target.closest('#btnRemoveCsv')) return;
      csvFileInput.click();
    });

    ['dragenter', 'dragover'].forEach((eventName) => {
      csvDropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        csvDropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      csvDropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        csvDropzone.classList.remove('dragover');
      });
    });

    csvDropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        handleCsvFileSelect(files[0]);
      }
    });

    csvFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleCsvFileSelect(e.target.files[0]);
      }
    });
  }

  if (btnRemoveCsv) {
    btnRemoveCsv.addEventListener('click', (e) => {
      e.stopPropagation();
      resetCsvFile();
    });
  }

  // RFC-4180 CSV parser for accurate client-side hierarchy preview
  function parseCsvRows(text) {
    const rows = [];
    let currentRow = [];
    let currentField = '';
    let inQuotes = false;
    const cleanText = String(text || '').replace(/^\uFEFF/, '');

    for (let i = 0; i < cleanText.length; i++) {
      const ch = cleanText[i];
      const next = cleanText[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentField += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentField += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && next === '\n') i++;
        currentRow.push(currentField);
        if (currentRow.some((cell) => cell.trim() !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
    }
    return rows;
  }

  function normalizeCsvKey(header) {
    return String(header || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function renderCsvPreview(rows) {
    if (!previewCard || !previewTableBody) return;
    if (!Array.isArray(rows) || rows.length <= 1) {
      previewCard.style.display = 'none';
      return;
    }

    const headers = rows[0].map(normalizeCsvKey);
    const findColIdx = (aliases) => headers.findIndex((h) => aliases.includes(h));

    const nameIdx = findColIdx(['name', 'title', 'productname']);
    const priceIdx = findColIdx(['price', 'productprice', 'sellingprice']);
    const catIdx = findColIdx(['category', 'productcategory', 'categoryname']);
    const subIdx = findColIdx(['subcategory', 'productsubcategory']);
    const subSubIdx = findColIdx(['subsubcategory', 'productsubsubcategory', 'l3category']);
    const sizesIdx = findColIdx(['sizevariants', 'sizes']);

    const dataRows = rows.slice(1);
    let readyCount = 0;
    let warnCount = 0;
    let errorCount = 0;

    const previewHtml = dataRows.map((cells, idx) => {
      const name = nameIdx >= 0 ? (cells[nameIdx] || '').trim() : '';
      const priceStr = priceIdx >= 0 ? (cells[priceIdx] || '').trim() : '';
      let cat = catIdx >= 0 ? (cells[catIdx] || '').trim() : '';
      let sub = subIdx >= 0 ? (cells[subIdx] || '').trim() : '';
      let subSub = subSubIdx >= 0 ? (cells[subSubIdx] || '').trim() : '';
      const rawSizesStr = sizesIdx >= 0 ? (cells[sizesIdx] || '').trim() : '';
      const hasCustomSizePricing = Boolean(rawSizesStr && rawSizesStr.includes(':'));

      if (cat && cat.includes('>') && !sub && !subSub) {
        const parts = cat.split('>').map((s) => s.trim()).filter(Boolean);
        cat = parts[0] || '';
        sub = parts[1] || '';
        subSub = parts[2] || '';
      }

      const validPrice = priceStr !== '' && !isNaN(Number(priceStr)) && Number(priceStr) >= 0;
      const isOrphanedL3 = Boolean(subSub && !sub);

      let rowBg = '';
      let statusHtml = '';
      if (!name || !validPrice) {
        errorCount++;
        rowBg = 'background: rgba(239, 68, 68, 0.08);';
        statusHtml = '<span class="status-badge-error">Missing name/price</span>';
      } else if (isOrphanedL3) {
        warnCount++;
        rowBg = 'background: rgba(245, 158, 11, 0.1);';
        statusHtml = '<span class="status-badge-skipped">Missing subcategory for L3</span>';
      } else {
        readyCount++;
        statusHtml = '<span class="status-badge-imported">Ready</span>';
      }

      const pills = [];
      if (cat) {
        pills.push(`<span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:6px;background:rgba(59,130,246,0.16);color:#60A5FA;border:1px solid rgba(59,130,246,0.3);font-size:11.5px;font-weight:600;">${escapeHtml(cat)}</span>`);
      } else {
        pills.push('<span style="font-size:11.5px;color:#64748B;font-style:italic;">Default Category</span>');
      }
      if (sub) {
        pills.push(`<span style="color:#475569;font-weight:700;">&rsaquo;</span><span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:6px;background:rgba(139,92,246,0.16);color:#C4B5FD;border:1px solid rgba(139,92,246,0.3);font-size:11.5px;font-weight:600;">${escapeHtml(sub)}</span>`);
      }
      if (subSub) {
        const l3Style = isOrphanedL3
          ? 'background:rgba(245,158,11,0.18);color:#FBBF24;border:1px solid rgba(245,158,11,0.45);'
          : 'background:rgba(16,185,129,0.16);color:#6EE7B7;border:1px solid rgba(16,185,129,0.3);';
        pills.push(`<span style="color:#475569;font-weight:700;">&rsaquo;</span><span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:6px;${l3Style}font-size:11.5px;font-weight:600;">${escapeHtml(subSub)}</span>`);
      }

      return `
        <tr style="${rowBg} border-bottom:1px solid rgba(255,255,255,0.05);">
          <td style="text-align:center;font-family:'JetBrains Mono',monospace;font-size:12px;color:#94A3B8;">${idx + 1}</td>
          <td style="font-weight:700;color:#F8FAFC;font-size:13px;">${escapeHtml(name || 'Unnamed')}</td>
          <td><div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">${pills.join('')}</div></td>
          <td style="font-family:'JetBrains Mono',monospace;font-size:12.5px;color:#E2E8F0;">${validPrice ? `&#8377;${Number(priceStr).toLocaleString('en-IN')}` : '<span style="color:#F87171;">Invalid</span>'}${hasCustomSizePricing ? ' <span style="display:inline-block;margin-left:4px;font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(255,234,189,0.14);color:#FFEABD;border:1px solid rgba(255,234,189,0.3);">Per-size</span>' : ''}</td>
          <td>${statusHtml}</td>
        </tr>
      `;
    }).join('');

    previewTableBody.innerHTML = previewHtml;
    if (previewSubheading) {
      previewSubheading.textContent = `${dataRows.length} product row${dataRows.length === 1 ? '' : 's'} parsed — review Category › Subcategory › Sub-Subcategory hierarchy before import.`;
    }
    if (previewSummaryChips) {
      previewSummaryChips.innerHTML = `
        <span class="user-badge-pill" style="background:rgba(56,189,248,0.12);color:#38BDF8;border:1px solid rgba(56,189,248,0.25);">${readyCount} Ready</span>
        ${warnCount > 0 ? `<span class="user-badge-pill" style="background:rgba(245,158,11,0.14);color:#FBBF24;border:1px solid rgba(245,158,11,0.3);">${warnCount} Hierarchy Warning${warnCount === 1 ? '' : 's'}</span>` : ''}
        ${errorCount > 0 ? `<span class="user-badge-pill" style="background:rgba(239,68,68,0.14);color:#F87171;border:1px solid rgba(239,68,68,0.3);">${errorCount} Row Error${errorCount === 1 ? '' : 's'}</span>` : ''}
      `;
    }
    previewCard.style.display = 'block';
  }

  function handleCsvFileSelect(file) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext !== 'csv') {
      showToast('Please select a valid CSV file (.csv).', 'error');
      return;
    }

    selectedCsvFile = file;
    csvFileName.textContent = file.name;
    csvFileMeta.textContent = `${formatBytes(file.size)} • Reading rows...`;

    csvDropzone.classList.add('has-file');
    csvIdleContent.style.display = 'none';
    csvFileSelected.style.display = 'block';

    if (file.name.toLowerCase().includes('export')) {
      const updateRadio = document.querySelector('input[name="upsertMode"][value="update"]');
      if (updateRadio && !updateRadio.checked) {
        updateRadio.checked = true;
        showToast('Exported CSV detected — switched Import Mode to Update Existing (by slug).', 'info');
      }
    }

    // Client-side RFC-4180 CSV parsing & hierarchy preview
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const text = e.target.result;
        const rows = parseCsvRows(text);
        parsedRowCount = Math.max(0, rows.length - 1);

        const normHeaders = (rows[0] || []).map(normalizeCsvKey);
        const hasNameHeader = normHeaders.some((h) => ['name', 'title', 'productname'].includes(h));
        const hasPriceHeader = normHeaders.some((h) => ['price', 'productprice', 'sellingprice'].includes(h));

        renderCsvPreview(rows);

        if (!hasNameHeader || !hasPriceHeader) {
          csvFileMeta.textContent = `${formatBytes(file.size)} • ${parsedRowCount} rows • Note: Ensure 'name' and 'price' headers are present`;
          uploadStatusBadge.textContent = 'Check Headers (Name & Price)';
          uploadStatusBadge.style.color = '#F59E0B';
          uploadStatusBadge.style.background = 'rgba(245,158,11,0.12)';
          uploadStatusBadge.style.borderColor = 'rgba(245,158,11,0.25)';
        } else {
          csvFileMeta.textContent = `${formatBytes(file.size)} • ${parsedRowCount} data ${parsedRowCount === 1 ? 'row' : 'rows'} detected (3-level hierarchy ready)`;
          uploadStatusBadge.textContent = `${parsedRowCount} Products Ready`;
          uploadStatusBadge.style.color = '#38BDF8';
          uploadStatusBadge.style.background = 'rgba(56,189,248,0.12)';
          uploadStatusBadge.style.borderColor = 'rgba(56,189,248,0.25)';
        }
      } catch (parseErr) {
        csvFileMeta.textContent = `${formatBytes(file.size)}`;
      }
    };
    reader.readAsText(file.slice(0, 1024 * 1024));
  }

  function resetCsvFile() {
    selectedCsvFile = null;
    parsedRowCount = 0;
    csvFileInput.value = '';
    csvDropzone.classList.remove('has-file');
    csvIdleContent.style.display = 'block';
    csvFileSelected.style.display = 'none';
    if (previewCard) previewCard.style.display = 'none';
    if (previewTableBody) previewTableBody.innerHTML = '';
    uploadStatusBadge.textContent = 'Ready For Files';
    uploadStatusBadge.style.color = '#94A3B8';
    uploadStatusBadge.style.background = 'rgba(255,255,255,0.06)';
    uploadStatusBadge.style.borderColor = 'rgba(255,255,255,0.1)';
  }

  // ZIP Dropzone Events
  if (zipDropzone && zipFileInput) {
    zipDropzone.addEventListener('click', (e) => {
      if (e.target.closest('#btnRemoveZip')) return;
      zipFileInput.click();
    });

    ['dragenter', 'dragover'].forEach((eventName) => {
      zipDropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        zipDropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      zipDropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        zipDropzone.classList.remove('dragover');
      });
    });

    zipDropzone.addEventListener('drop', (e) => {
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        handleZipFileSelect(files[0]);
      }
    });

    zipFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleZipFileSelect(e.target.files[0]);
      }
    });
  }

  if (btnRemoveZip) {
    btnRemoveZip.addEventListener('click', (e) => {
      e.stopPropagation();
      resetZipFile();
    });
  }

  function handleZipFileSelect(file) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext !== 'zip') {
      showToast('Please select a valid ZIP archive (.zip).', 'error');
      return;
    }

    selectedZipFile = file;
    zipFileName.textContent = file.name;
    zipFileMeta.textContent = `${formatBytes(file.size)} • Images Archive Ready`;

    zipDropzone.classList.add('has-file');
    zipIdleContent.style.display = 'none';
    zipFileSelected.style.display = 'block';
  }

  function resetZipFile() {
    selectedZipFile = null;
    zipFileInput.value = '';
    zipDropzone.classList.remove('has-file');
    zipIdleContent.style.display = 'block';
    zipFileSelected.style.display = 'none';
  }

  // Reset entire form
  if (btnResetForm) {
    btnResetForm.addEventListener('click', () => {
      resetCsvFile();
      resetZipFile();
      if (progressBar) progressBar.style.display = 'none';
      if (resultsCard) resultsCard.style.display = 'none';
      showToast('Upload form cleared.', 'info');
    });
  }

  // Submit bulk upload
  if (btnSubmitBulkUpload) {
    btnSubmitBulkUpload.addEventListener('click', async () => {
      if (!selectedCsvFile) {
        showToast('Please select a Product Data CSV file first.', 'error');
        if (csvDropzone) {
          csvDropzone.style.borderColor = '#EF4444';
          setTimeout(() => {
            csvDropzone.style.borderColor = '';
          }, 1500);
        }
        return;
      }

      const modeInput = document.querySelector('input[name="upsertMode"]:checked');
      const upsertMode = modeInput ? modeInput.value : 'skip';

      const formData = new FormData();
      formData.append('csvFile', selectedCsvFile);
      if (selectedZipFile) {
        formData.append('imagesZip', selectedZipFile);
      }
      formData.append('upsertMode', upsertMode);

      try {
        // UI Loading State
        btnSubmitBulkUpload.disabled = true;
        btnSubmitBulkUpload.style.opacity = '0.7';
        btnSubmitText.textContent = 'Importing Products...';

        if (progressBar) {
          progressBar.style.display = 'block';
          progressFill.style.width = '35%';
          progressStatusText.textContent = 'Uploading files to server...';
          progressPercentText.textContent = '35%';
        }

        setTimeout(() => {
          if (progressBar && progressFill.style.width !== '100%') {
            progressFill.style.width = '70%';
            progressStatusText.textContent = 'Extracting images & processing catalog rows...';
            progressPercentText.textContent = '70%';
          }
        }, 500);

        const res = await fetch(`${API_BASE}/admin/products/bulk-upload`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
          body: formData,
        });

        const data = await res.json();

        if (progressBar) {
          progressFill.style.width = '100%';
          progressPercentText.textContent = '100%';
        }

        if (!res.ok || !data.success) {
          throw new Error(data.error || `Bulk upload failed with HTTP status ${res.status}`);
        }

        // Success outcome
        showToast(data.message || 'Bulk upload completed successfully!', 'success');
        uploadStatusBadge.textContent = 'Import Completed';
        uploadStatusBadge.style.color = '#34D399';
        uploadStatusBadge.style.background = 'rgba(52,211,153,0.12)';
        uploadStatusBadge.style.borderColor = 'rgba(52,211,153,0.25)';

        // Render Results Card
        renderAuditResults(data);
      } catch (err) {
        console.error('[BULK UPLOAD SUBMIT ERROR]:', err);
        showToast(err.message || 'Error during bulk upload.', 'error');
        if (progressStatusText) {
          progressStatusText.textContent = `Error: ${err.message}`;
          progressStatusText.style.color = '#EF4444';
        }
      } finally {
        btnSubmitBulkUpload.disabled = false;
        btnSubmitBulkUpload.style.opacity = '1';
        btnSubmitText.textContent = 'Validate & Import Products';
      }
    });
  }

  // Render audit table & KPIs
  function renderAuditResults(data) {
    if (!resultsCard) return;

    resultsCard.style.display = 'block';

    kpiTotalRows.textContent = data.totalRows || 0;
    kpiImported.textContent = data.importedCount || 0;
    kpiUpdated.textContent = data.updatedCount || 0;
    kpiSkipped.textContent = data.skippedCount || 0;
    kpiErrors.textContent = data.errorCount || 0;
    kpiExtracted.textContent = data.extractedImagesCount || 0;

    const autoCreated = Array.isArray(data.autoCreatedCategories) ? data.autoCreatedCategories : [];
    const autoCreatedText = autoCreated.length > 0
      ? ` Auto-created ${autoCreated.length} categor${autoCreated.length === 1 ? 'y' : 'ies'}: ${autoCreated.map((c) => `${c.name} (L${c.level})`).join(', ')}.`
      : '';
    resultsSubheading.textContent = `Completed ${data.totalRows || 0} rows: ${data.importedCount || 0} imported, ${data.updatedCount || 0} updated, ${data.skippedCount || 0} skipped, ${data.errorCount || 0} errors.${autoCreatedText}`;

    if (resultsTableBody) {
      resultsTableBody.innerHTML = '';

      const results = Array.isArray(data.rowResults) ? data.rowResults : [];
      if (results.length === 0) {
        resultsTableBody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align:center; padding:24px; color:#94A3B8;">No row audit records returned.</td>
          </tr>
        `;
      } else {
        results.forEach((row) => {
          const tr = document.createElement('tr');
          tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';

          let badgeHtml = '';
          if (row.action === 'imported') {
            badgeHtml = `<span class="status-badge-imported"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg> Imported</span>`;
          } else if (row.action === 'updated') {
            badgeHtml = `<span class="status-badge-updated"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg> Updated</span>`;
          } else if (row.action === 'skipped') {
            badgeHtml = `<span class="status-badge-skipped"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"></circle><line x1="8" y1="12" x2="16" y2="12"></line></svg> Skipped</span>`;
          } else {
            badgeHtml = `<span class="status-badge-error"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg> Error</span>`;
          }

          const viewLink = row.productId || row.slug
            ? `<a href="products.html?search=${encodeURIComponent(row.name)}" style="color:#38BDF8; font-size:11.5px; text-decoration:none; margin-left:8px; display:inline-flex; align-items:center; gap:3px;"><span>View</span><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg></a>`
            : '';

          tr.innerHTML = `
            <td style="text-align:center; font-family:'JetBrains Mono',monospace; font-size:12px; color:#94A3B8;">${row.rowNumber || '-'}</td>
            <td style="font-weight:700; color:#F8FAFC; font-size:13px;">${escapeHtml(row.name || 'Unnamed')}</td>
            <td style="font-family:'JetBrains Mono',monospace; font-size:12px; color:#94A3B8;">${escapeHtml(row.slug || '-')}</td>
            <td style="text-align:center;">${badgeHtml}</td>
            <td style="font-size:12.5px; color:#CBD5E1;">
              <span>${escapeHtml(row.message || '')}</span>
              ${viewLink}
            </td>
          `;

          resultsTableBody.appendChild(tr);
        });
      }
    }

    // Smooth scroll down to results
    resultsCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
})();
