const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

async function testBulkUploadCDP() {
  console.log('--- Starting Bulk Upload CDP Automated Test ---');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const userDataDir = path.join(process.env.TEMP || 'C:\\TEMP', 'bulk_upload_cdp_' + Date.now());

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

  // Target discovery
  const targets = await send('Target.getTargets');
  const pageTarget = targets.result.targetInfos.find((t) => t.type === 'page');
  const sessionIdRes = await send('Target.attachToTarget', {
    targetId: pageTarget.targetId,
    flatten: true,
  });
  const sessionId = sessionIdRes.result.sessionId;

  function sendSession(method, params = {}) {
    return new Promise((resolve) => {
      const id = msgId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ sessionId, id, method, params }));
    });
  }

  await sendSession('Page.enable');
  await sendSession('Runtime.enable');
  await sendSession('DOM.enable');

  // 1. Prime localStorage with admin auth token
  console.log('Navigating to prime localStorage with admin auth...');
  await sendSession('Page.navigate', { url: 'http://localhost:5000/admin/login.html' });
  await new Promise((r) => setTimeout(r, 1500));

  await sendSession('Runtime.evaluate', {
    expression: `
      localStorage.setItem('hype_admin_token', 'mock_verified_admin_token');
      localStorage.setItem('hype_admin_user', JSON.stringify({
        id: 'admin_test_123',
        name: 'HYPE Master',
        email: 'admin@hype-store.com',
        role: 'superadmin'
      }));
    `,
  });

  // 2. Navigate to Bulk Upload page
  console.log('Navigating to http://localhost:5000/admin/bulk-upload.html ...');
  await sendSession('Page.navigate', { url: 'http://localhost:5000/admin/bulk-upload.html' });
  await new Promise((r) => setTimeout(r, 2000));

  // Set Desktop Viewport 1280x800
  await sendSession('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await new Promise((r) => setTimeout(r, 800));

  // Desktop evaluation
  const desktopCheck = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const docWidth = document.documentElement.scrollWidth;
        const winWidth = window.innerWidth;
        const bodyWidth = document.body.scrollWidth;
        const titleEl = document.querySelector('.topbar-title');
        const activeSubItem = document.querySelector('.nav-sub-item.active');
        const activeGroup = document.querySelector('.nav-group.active');
        const csvDropzone = document.getElementById('csvDropzone');
        const zipDropzone = document.getElementById('zipDropzone');
        const downloadBtn = document.getElementById('btnDownloadTemplate');
        const accordionHeader = document.getElementById('accordionHeader');
        const accordionBody = document.getElementById('accordionBody');

        return {
          winWidth,
          docWidth,
          bodyWidth,
          hasHorizontalOverflow: docWidth > winWidth,
          pageTitle: titleEl ? titleEl.textContent.trim() : null,
          sidebarActiveItem: activeSubItem ? activeSubItem.textContent.trim() : null,
          sidebarGroupTitle: activeGroup ? activeGroup.querySelector('.nav-group-title')?.textContent?.trim() : null,
          hasCsvDropzone: Boolean(csvDropzone),
          hasZipDropzone: Boolean(zipDropzone),
          hasDownloadBtn: Boolean(downloadBtn),
          accordionInitiallyHidden: accordionBody ? accordionBody.style.display === 'none' : null,
        };
      })()
    `,
    returnByValue: true,
  });

  console.log('DESKTOP 1280px VIEWPORT CHECK:');
  console.log(JSON.stringify(desktopCheck.result?.result?.value || desktopCheck, null, 2));

  // Test expanding the 27-column accordion
  console.log('Testing expanding the 27-Column Reference Accordion...');
  const expandCheck = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const header = document.getElementById('accordionHeader');
        if (header) header.click();
        const body = document.getElementById('accordionBody');
        return {
          clicked: true,
          displayAfterClick: body ? body.style.display : null,
        };
      })()
    `,
    returnByValue: true,
  });
  console.log('Accordion Expand Result:', expandCheck.result?.result?.value);
  await new Promise((r) => setTimeout(r, 600));

  // Capture Desktop Screenshot
  const desktopScreenshot = await sendSession('Page.captureScreenshot', { format: 'png' });
  const desktopPath = 'C:\\Users\\Rehan Shaikh\\.gemini\\antigravity\\brain\\d94703ba-2a53-4e40-809a-492bc04e8d63\\bulk_upload_desktop_verified.png';
  fs.writeFileSync(desktopPath, Buffer.from(desktopScreenshot.result.data, 'base64'));
  console.log('Desktop Screenshot saved to:', desktopPath);

  // 3. Switch to Mobile Viewport (440x900)
  console.log('\n--- Switching to Mobile Viewport (440x900) ---');
  await sendSession('Emulation.setDeviceMetricsOverride', {
    width: 440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await new Promise((r) => setTimeout(r, 800));

  const mobileCheck = await sendSession('Runtime.evaluate', {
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
          overflowingCount: overflowingElements.length,
          first3Overflowing: overflowingElements.slice(0, 3)
        };
      })()
    `,
    returnByValue: true,
  });

  console.log('MOBILE 440px VIEWPORT CHECK:');
  console.log(JSON.stringify(mobileCheck.result?.result?.value || mobileCheck, null, 2));

  // Capture Mobile Screenshot
  const mobileScreenshot = await sendSession('Page.captureScreenshot', { format: 'png' });
  const mobilePath = 'C:\\Users\\Rehan Shaikh\\.gemini\\antigravity\\brain\\d94703ba-2a53-4e40-809a-492bc04e8d63\\bulk_upload_mobile_verified.png';
  fs.writeFileSync(mobilePath, Buffer.from(mobileScreenshot.result.data, 'base64'));
  console.log('Mobile Screenshot saved to:', mobilePath);

  ws.close();
  chromeProc.kill();
  console.log('\n--- All Bulk Upload CDP Automated Tests Completed Successfully ---');
}

testBulkUploadCDP().catch((err) => {
  console.error('CDP Test failed:', err);
  process.exit(1);
});
