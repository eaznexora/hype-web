/**
 * HYPE Streetwear Admin - Bulk Product Upload Controller
 * High-performance CSV & ZIP importer with live pre-flight parsing and detailed row audit
 */

(function () {
  'use strict';

  // API base URL
  const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000/api'
    : '/hype/api';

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

  // Download CSV template
  if (btnDownloadTemplate) {
    btnDownloadTemplate.addEventListener('click', async () => {
      try {
        btnDownloadTemplate.disabled = true;
        btnDownloadTemplate.style.opacity = '0.6';

        const res = await fetch(`${API_BASE}/admin/products/bulk-template`, {
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        });

        if (!res.ok) {
          throw new Error(`Failed to download template: HTTP ${res.status}`);
        }

        const blob = await res.blob();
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

    // Fast client-side row counting
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const text = e.target.result;
        const lines = text.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
        // Exclude header row
        parsedRowCount = Math.max(0, lines.length - 1);

        // Pre-flight check: ensure name and price headers exist
        const headerLine = (lines[0] || '').toLowerCase();
        const hasNameHeader = headerLine.includes('name') || headerLine.includes('title');
        const hasPriceHeader = headerLine.includes('price');

        if (!hasNameHeader || !hasPriceHeader) {
          csvFileMeta.textContent = `${formatBytes(file.size)} • ${parsedRowCount} rows • Note: Ensure 'name' and 'price' headers are present`;
          uploadStatusBadge.textContent = 'Check Headers (Name & Price)';
          uploadStatusBadge.style.color = '#F59E0B';
          uploadStatusBadge.style.background = 'rgba(245,158,11,0.12)';
          uploadStatusBadge.style.borderColor = 'rgba(245,158,11,0.25)';
        } else {
          csvFileMeta.textContent = `${formatBytes(file.size)} • ${parsedRowCount} data ${parsedRowCount === 1 ? 'row' : 'rows'} detected (Only name & price required)`;
          uploadStatusBadge.textContent = `${parsedRowCount} Products Ready`;
          uploadStatusBadge.style.color = '#38BDF8';
          uploadStatusBadge.style.background = 'rgba(56,189,248,0.12)';
          uploadStatusBadge.style.borderColor = 'rgba(56,189,248,0.25)';
        }
      } catch (parseErr) {
        csvFileMeta.textContent = `${formatBytes(file.size)}`;
      }
    };
    reader.readAsText(file.slice(0, 500000)); // Read first 500KB for quick count
  }

  function resetCsvFile() {
    selectedCsvFile = null;
    parsedRowCount = 0;
    csvFileInput.value = '';
    csvDropzone.classList.remove('has-file');
    csvIdleContent.style.display = 'block';
    csvFileSelected.style.display = 'none';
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

    resultsSubheading.textContent = `Completed ${data.totalRows || 0} rows: ${data.importedCount || 0} imported, ${data.updatedCount || 0} updated, ${data.skippedCount || 0} skipped, ${data.errorCount || 0} errors.`;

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
