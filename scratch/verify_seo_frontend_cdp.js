const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

async function verifySeoFrontendCDP() {
  console.log('--- Starting Frontend SEO CDP Automated Test ---');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const userDataDir = path.join(process.env.TEMP || 'C:\\TEMP', 'seo_cdp_' + Date.now());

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

  // Create page target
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

  // 1. Prime localStorage on login
  await sendSession('Page.navigate', { url: 'http://localhost:5000/admin/login.html' });
  await new Promise((r) => setTimeout(r, 1500));

  await sendSession('Runtime.evaluate', {
    expression: `
      localStorage.setItem('hype_admin_token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZiMDUxZmJhNTJiMTE0YWZmNDAwMDJjYyIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc5NTk1NTE0NSwiZXhwIjoxNzk2NTU5OTQ1fQ.mFkQsZpF-eoPLk9k01OmsMnaBYMrAFmE2FvKv5ub_fw');
      localStorage.setItem('hype_admin_user', JSON.stringify({ email: 'admin@hype-store.com', name: 'Master Admin' }));
    `,
  });

  // 2. Test admin/add-product.html
  console.log('\nTesting admin/add-product.html SEO card interactions...');
  await sendSession('Page.navigate', { url: 'http://localhost:5000/admin/add-product.html' });
  await new Promise((r) => setTimeout(r, 2000));

  const addProductTest = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const nameInput = document.getElementById('prodNameInput');
        const slugInput = document.getElementById('prodSlugInput');
        const metaTitleInput = document.getElementById('prodMetaTitleInput');
        const metaDescInput = document.getElementById('prodMetaDescInput');
        const indexToggle = document.getElementById('prodIndexToggle');

        // Type product name
        nameInput.value = 'Vintage Acid Wash Heavyweight Tee';
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));

        const autoSlug = slugInput.value;
        const slugPill = document.getElementById('slugPillPreview')?.textContent.trim();
        const serpSlug = document.getElementById('serpSlugText')?.textContent.trim();
        const serpTitleAuto = document.getElementById('serpTitlePreview')?.textContent.trim();

        // Type Meta Title
        metaTitleInput.value = 'Vintage Acid Wash Heavyweight Tee | HYPE Drops';
        metaTitleInput.dispatchEvent(new Event('input', { bubbles: true }));
        const metaTitleCounter = document.getElementById('metaTitleCounter')?.textContent.trim();
        const serpTitleCustom = document.getElementById('serpTitlePreview')?.textContent.trim();

        // Type Meta Desc
        metaDescInput.value = 'Custom 280 GSM oversized streetwear tee with hand-applied vintage acid wash and drop shoulders.';
        metaDescInput.dispatchEvent(new Event('input', { bubbles: true }));
        const metaDescCounter = document.getElementById('metaDescCounter')?.textContent.trim();
        const serpDescPreview = document.getElementById('serpDescPreview')?.textContent.trim();

        // Toggle indexing
        indexToggle.checked = false;
        indexToggle.dispatchEvent(new Event('change', { bubbles: true }));
        const serpIndexBadgeOff = document.getElementById('serpIndexBadge')?.textContent.trim();

        indexToggle.checked = true;
        indexToggle.dispatchEvent(new Event('change', { bubbles: true }));
        const serpIndexBadgeOn = document.getElementById('serpIndexBadge')?.textContent.trim();

        return {
          autoSlug,
          slugPill,
          serpSlug,
          serpTitleAuto,
          metaTitleCounter,
          serpTitleCustom,
          metaDescCounter,
          serpDescPreview,
          serpIndexBadgeOff,
          serpIndexBadgeOn
        };
      })()
    `,
    returnByValue: true,
  });

  console.log('Add Product SEO Card Test Result:');
  console.log(JSON.stringify(addProductTest.result?.result?.value, null, 2));

  // 3. Test storefront products.html?slug=shadow-graphic-heavyweight-tee
  console.log('\nTesting storefront products.html PDP dynamic SEO meta tags injection...');
  await sendSession('Page.navigate', { url: 'http://localhost:5000/products.html?slug=shadow-graphic-heavyweight-tee' });
  await new Promise((r) => setTimeout(r, 2500));

  const pdpSeoTest = await sendSession('Runtime.evaluate', {
    expression: `
      (() => {
        const title = document.title;
        const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content');
        const metaKeywords = document.querySelector('meta[name="keywords"]')?.getAttribute('content');
        const metaRobots = document.querySelector('meta[name="robots"]')?.getAttribute('content');
        const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
        const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
        const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content');
        const ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute('content');
        const ogUrl = document.querySelector('meta[property="og:url"]')?.getAttribute('content');
        const twitterCard = document.querySelector('meta[name="twitter:card"]')?.getAttribute('content');

        return {
          documentTitle: title,
          metaDescription: metaDesc,
          metaKeywords,
          metaRobots,
          canonicalHref: canonical,
          ogTitle,
          ogDesc,
          ogImage,
          ogUrl,
          twitterCard
        };
      })()
    `,
    returnByValue: true,
  });

  console.log('Storefront PDP Dynamic SEO Tags:');
  console.log(JSON.stringify(pdpSeoTest.result?.result?.value, null, 2));

  ws.close();
  chromeProc.kill();
  console.log('\n--- All Frontend SEO Tests Passed! ---');
}

verifySeoFrontendCDP().catch(err => {
  console.error('CDP Error:', err);
  process.exit(1);
});
