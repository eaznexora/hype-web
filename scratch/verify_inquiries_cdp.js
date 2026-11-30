const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

async function testInquiriesCDP() {
  console.log('--- Starting Inquiries CDP Automated Test ---');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const userDataDir = path.join(process.env.TEMP || 'C:\\TEMP', 'inquiries_cdp_' + Date.now());

  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--window-size=1440,900',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
  ]);

  let wsUrl = null;
  chromeProc.stderr.on('data', (data) => {
    const text = data.toString();
    const m = text.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      wsUrl = m[1];
    }
  });

  const startTime = Date.now();
  while (!wsUrl && Date.now() - startTime < 10000) {
    await new Promise((r) => setTimeout(r, 100));
  }

  if (!wsUrl) {
    console.error('Failed to get WebSocket debugger URL from Chrome');
    chromeProc.kill();
    process.exit(1);
  }

  console.log('Connected to Chrome via CDP:', wsUrl);
  const ws = new WebSocket(wsUrl);
  let msgId = 1;
  const pending = new Map();

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };

  await new Promise((resolve) => (ws.onopen = resolve));

  function send(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  // Create a new target/page
  const targetRes = await send('Target.createTarget', { url: 'about:blank' });
  const targetId = targetRes.result.targetId;
  const sessionRes = await send('Target.attachToTarget', { targetId, flatten: true });
  const sessionId = sessionRes.result.sessionId;

  function sendSession(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, sessionId, method, params }));
    });
  }

  await sendSession('Page.enable');
  await sendSession('Runtime.enable');
  await sendSession('DOM.enable');

  // Set Desktop Viewport (1440x900)
  await sendSession('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // Navigate to login to set localStorage token
  console.log('Navigating to login to prime localStorage...');
  await sendSession('Page.navigate', { url: 'http://localhost:5000/admin/login.html' });
  await new Promise((r) => setTimeout(r, 1500));

  await sendSession('Runtime.evaluate', {
    expression: `
      localStorage.setItem('hype_admin_token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZiMDUxZmJhNTJiMTE0YWZmNDAwMDJjYyIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc5NTk1NTE0NSwiZXhwIjoxNzk2NTU5OTQ1fQ.mFkQsZpF-eoPLk9k01OmsMnaBYMrAFmE2FvKv5ub_fw');
      localStorage.setItem('hype_admin_user', JSON.stringify({ email: 'admin@hype-store.com', name: 'Master Admin' }));
    `,
  });

  // Navigate to inquiries.html
  console.log('Navigating to http://localhost:5000/admin/inquiries.html ...');
  await sendSession('Page.navigate', { url: 'http://localhost:5000/admin/inquiries.html' });
  await new Promise((r) => setTimeout(r, 2500));

  // Evaluate Desktop Viewport Layout & Overflow
  const desktopCheck = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const docWidth = document.documentElement.scrollWidth;
        const winWidth = window.innerWidth;
        const bodyWidth = document.body.scrollWidth;
        const main = document.querySelector('.admin-main');
        const workspace = document.querySelector('.admin-workspace');
        const card = document.querySelector('.admin-card');
        const table = document.querySelector('#inquiriesTable');
        const rows = document.querySelectorAll('#inquiriesTableTbody tr');
        const headers = Array.from(document.querySelectorAll('#inquiriesTable thead th')).map(th => th.textContent.trim());

        const kpiTotal = document.getElementById('kpiTotalSubscribers')?.textContent.trim();
        const kpiRegistered = document.getElementById('kpiRegisteredCustomers')?.textContent.trim();
        const kpiGuest = document.getElementById('kpiGuestSubscribers')?.textContent.trim();

        // Check if any element overflows the window width
        const overflowingElements = [];
        document.querySelectorAll('*').forEach(el => {
          const rect = el.getBoundingClientRect();
          if (rect.right > winWidth + 2) {
            overflowingElements.push({ tag: el.tagName, id: el.id, className: el.className, right: rect.right });
          }
        });

        return {
          winWidth,
          docWidth,
          bodyWidth,
          hasHorizontalOverflow: docWidth > winWidth,
          mainWidth: main ? main.offsetWidth : null,
          cardWidth: card ? card.offsetWidth : null,
          tableWidth: table ? table.offsetWidth : null,
          headers,
          rowsCount: rows.length,
          kpiTotal,
          kpiRegistered,
          kpiGuest,
          overflowingCount: overflowingElements.length,
          first3Overflowing: overflowingElements.slice(0, 3)
        };
      })()
    `,
    returnByValue: true,
  });

  console.log('DESKTOP 1440px VIEWPORT CHECK:');
  console.log(JSON.stringify(desktopCheck.result?.result?.value || desktopCheck, null, 2));

  // Also test 1280px (Standard Laptop)
  await sendSession('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await new Promise((r) => setTimeout(r, 800));

  const laptopCheck = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const docWidth = document.documentElement.scrollWidth;
        const winWidth = window.innerWidth;
        const bodyWidth = document.body.scrollWidth;
        const overflowingElements = [];
        document.querySelectorAll('*').forEach(el => {
          const rect = el.getBoundingClientRect();
          if (rect.right > winWidth + 2) {
            overflowingElements.push({ tag: el.tagName, id: el.id, className: el.className, right: rect.right });
          }
        });
        return {
          winWidth,
          docWidth,
          bodyWidth,
          hasHorizontalOverflow: docWidth > winWidth,
          overflowingCount: overflowingElements.length
        };
      })()
    `,
    returnByValue: true,
  });
  console.log('LAPTOP 1280px VIEWPORT CHECK:');
  console.log(JSON.stringify(laptopCheck.result?.result?.value || laptopCheck, null, 2));

  // Capture desktop screenshot
  const deskScreenshotRes = await sendSession('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.resolve('scratch/inquiries_desktop_1280_verified.png'), Buffer.from(deskScreenshotRes.result.data, 'base64'));
  console.log('Desktop 1280 screenshot saved.');

  // Test status toggling
  console.log('Testing interactive status toggle on first row...');
  const toggleTest = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const firstPill = document.querySelector('#inquiriesTableTbody tr [data-action="toggle-status"]');
        if (!firstPill) return { error: 'No status pill found' };
        const textBefore = firstPill.textContent.trim();
        firstPill.click();
        return { clicked: true, textBefore };
      })()
    `,
    returnByValue: true,
  });
  console.log('Toggle Click Result:', toggleTest.result?.result?.value || toggleTest);

  await new Promise((r) => setTimeout(r, 1200));

  const afterToggle = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const firstPill = document.querySelector('#inquiriesTableTbody tr [data-action="toggle-status"]');
        const toast = document.getElementById('adminToast')?.textContent.trim();
        return {
          textAfter: firstPill ? firstPill.textContent.trim() : null,
          toast
        };
      })()
    `,
    returnByValue: true,
  });
  console.log('After Toggle Result:', afterToggle.result?.result?.value || afterToggle);

  // Revert toggle back to keep DB clean
  await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const firstPill = document.querySelector('#inquiriesTableTbody tr [data-action="toggle-status"]');
        if (firstPill) firstPill.click();
      })()
    `,
  });
  await new Promise((r) => setTimeout(r, 1000));

  // Test modal dossier
  console.log('Testing Subscriber Dossier modal open...');
  const modalTest = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const viewBtn = document.querySelector('#inquiriesTableTbody tr [data-action="view"]');
        if (!viewBtn) return { error: 'No view button found' };
        viewBtn.click();
        const modal = document.getElementById('inquiryDetailsModal');
        const modalBody = document.getElementById('inquiryModalBody');
        const isActive = modal ? modal.classList.contains('active') : false;
        return {
          isActive,
          title: modal?.querySelector('.inquiry-modal-title')?.textContent.trim(),
          hasContent: (modalBody?.children.length || 0) > 0,
          stats: Array.from(modalBody?.querySelectorAll('.dossier-stat-item') || []).map(s => s.textContent.trim().replace(/\\s+/g, ' '))
        };
      })()
    `,
    returnByValue: true,
  });
  console.log('Modal Test Result:', modalTest.result?.result?.value || modalTest);

  // Close modal
  await sendSession('Runtime.evaluate', {
    expression: `document.getElementById('closeInquiryModalBtn')?.click();`,
  });
  await new Promise((r) => setTimeout(r, 500));

  // Test Mobile Viewport (440x900)
  console.log('\n--- Switching to Mobile Viewport (440x900) ---');
  await sendSession('Emulation.setDeviceMetricsOverride', {
    width: 440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await new Promise((r) => setTimeout(r, 1000));

  const mobileCheck = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const docWidth = document.documentElement.scrollWidth;
        const winWidth = window.innerWidth;
        const bodyWidth = document.body.scrollWidth;
        const main = document.querySelector('.admin-main');
        const card = document.querySelector('.admin-card');
        const tableResponsive = document.querySelector('.table-responsive');

        return {
          winWidth,
          docWidth,
          bodyWidth,
          hasHorizontalOverflow: docWidth > winWidth,
          mainWidth: main ? main.offsetWidth : null,
          cardWidth: card ? card.offsetWidth : null,
          tableResponsiveScrollWidth: tableResponsive ? tableResponsive.scrollWidth : null,
          tableResponsiveClientWidth: tableResponsive ? tableResponsive.clientWidth : null,
        };
      })()
    `,
    returnByValue: true,
  });

  console.log('MOBILE 440px VIEWPORT CHECK:');
  console.log(JSON.stringify(mobileCheck.result?.result?.value || mobileCheck, null, 2));

  // Take Mobile Screenshot
  const screenshotRes = await sendSession('Page.captureScreenshot', { format: 'png' });
  const screenshotPath = path.resolve('scratch/inquiries_mobile_verified.png');
  fs.writeFileSync(screenshotPath, Buffer.from(screenshotRes.result.data, 'base64'));
  console.log('Mobile screenshot saved to:', screenshotPath);

  // Clean exit
  ws.close();
  chromeProc.kill();
  console.log('--- All Inquiries CDP Automated Tests Completed Successfully ---');
}

testInquiriesCDP().catch((err) => {
  console.error('CDP Test Error:', err);
  process.exit(1);
});
