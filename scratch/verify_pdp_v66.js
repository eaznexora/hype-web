const http = require('http');
const { WebSocket } = require('ws');
const fs = require('fs');
const path = require('path');

const ARTIFACT_DIR = String.raw`C:\Users\Rehan Shaikh\.gemini\antigravity\brain\d94703ba-2a53-4e40-809a-492bc04e8d63`;

async function cdpFetch(url) {
    return new Promise((resolve, reject) => {
        http.get(url, res => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => resolve(JSON.parse(d)));
        }).on('error', reject);
    });
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

let msgId = 1;
function cdpSend(ws, method, params = {}) {
    const id = msgId++;
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`Timeout: ${method}`)), 15000);
        const handler = (raw) => {
            const msg = JSON.parse(raw);
            if (msg.id === id) {
                clearTimeout(timeout);
                ws.removeListener('message', handler);
                if (msg.error) reject(new Error(JSON.stringify(msg.error)));
                else resolve(msg.result);
            }
        };
        ws.on('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
    });
}

async function screenshot(ws, name) {
    const { data } = await cdpSend(ws, 'Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(ARTIFACT_DIR, `${name}.png`);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log(`  📸 ${name}.png saved`);
    return outPath;
}

async function evaluate(ws, expr) {
    const result = await cdpSend(ws, 'Runtime.evaluate', {
        expression: expr,
        returnByValue: true,
        awaitPromise: true,
    });
    if (result.exceptionDetails) {
        throw new Error(`JS Error: ${JSON.stringify(result.exceptionDetails)}`);
    }
    return result.result.value;
}

async function run() {
    // Get CDP target
    const targets = await cdpFetch('http://127.0.0.1:9222/json/list');
    let target = targets.find(t => t.type === 'page');
    if (!target) {
        const newTarget = await cdpFetch('http://127.0.0.1:9222/json/new?about:blank');
        target = newTarget;
    }

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
    });

    await cdpSend(ws, 'Page.enable');
    await cdpSend(ws, 'Runtime.enable');
    await cdpSend(ws, 'Network.enable');

    const results = [];

    // ===== TEST 1: Desktop 1440x900, valid product =====
    console.log('\n=== TEST 1: Desktop PDP (slug=test) ===');
    await cdpSend(ws, 'Emulation.setDeviceMetricsOverride', {
        width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
    });
    await cdpSend(ws, 'Page.navigate', { url: 'http://localhost:5000/products.html?slug=test' });
    await cdpSend(ws, 'Page.loadEventFired');
    await sleep(2500);

    const t1_wrapper = await evaluate(ws, `(() => {
        const w = document.querySelector('.product-page-wrapper');
        return w ? { exists: true, height: w.offsetHeight, opacity: getComputedStyle(w).opacity, vis: getComputedStyle(w).visibility } : { exists: false };
    })()`);
    console.log('  Wrapper:', JSON.stringify(t1_wrapper));
    results.push({ test: 'wrapper_exists', pass: t1_wrapper.exists && t1_wrapper.height > 0 });

    const t1_title = await evaluate(ws, `document.querySelector('.pdp-title')?.textContent || 'NOT FOUND'`);
    console.log('  Title:', t1_title);
    results.push({ test: 'title_rendered', pass: t1_title.toLowerCase() === 'test' });

    const t1_price = await evaluate(ws, `document.querySelector('.price-main')?.textContent || 'NOT FOUND'`);
    console.log('  Price:', t1_price);
    results.push({ test: 'price_has_rupee', pass: t1_price.includes('₹') });

    const t1_footer = await evaluate(ws, `(() => {
        const fm = document.getElementById('hypeFooterMount');
        if (!fm) return { exists: false };
        return { exists: true, insideWrapper: !!fm.closest('.product-page-wrapper'), hasContent: fm.children.length > 0 };
    })()`);
    console.log('  Footer:', JSON.stringify(t1_footer));
    results.push({ test: 'footer_inside_wrapper', pass: t1_footer.insideWrapper === true });

    await screenshot(ws, 'pdp_desktop_test');

    // Scroll to footer
    await evaluate(ws, `document.getElementById('hypeFooterMount')?.scrollIntoView({ behavior: 'instant' })`);
    await sleep(500);
    await screenshot(ws, 'pdp_desktop_footer');

    // ===== TEST 2: Desktop, another valid product =====
    console.log('\n=== TEST 2: Desktop PDP (slug=core-white-sneakers) ===');
    await cdpSend(ws, 'Page.navigate', { url: 'http://localhost:5000/products.html?slug=core-white-sneakers' });
    await cdpSend(ws, 'Page.loadEventFired');
    await sleep(2500);

    const t2_title = await evaluate(ws, `document.querySelector('.pdp-title')?.textContent || 'NOT FOUND'`);
    console.log('  Title:', t2_title);
    results.push({ test: 'sneakers_title', pass: t2_title.toLowerCase().includes('core') || t2_title.toLowerCase().includes('sneaker') });

    const t2_price = await evaluate(ws, `document.querySelector('.price-main')?.textContent || 'NOT FOUND'`);
    console.log('  Price:', t2_price);
    results.push({ test: 'sneakers_price', pass: t2_price.includes('₹') });

    await screenshot(ws, 'pdp_desktop_sneakers');

    // ===== TEST 3: Desktop, INVALID product =====
    console.log('\n=== TEST 3: Desktop PDP (slug=invalid-nonexistent) ===');
    await cdpSend(ws, 'Page.navigate', { url: 'http://localhost:5000/products.html?slug=invalid-nonexistent' });
    await cdpSend(ws, 'Page.loadEventFired');
    await sleep(2500);

    const t3_notFound = await evaluate(ws, `document.querySelector('.product-page-wrapper')?.textContent || ''`);
    console.log('  Not Found text:', t3_notFound.includes('Product Not Found') ? 'YES' : 'NO');
    results.push({ test: 'not_found_shown', pass: t3_notFound.includes('Product Not Found') });

    const t3_browseLink = await evaluate(ws, `!!document.querySelector('.product-page-wrapper a[href*="categories"]')`);
    console.log('  Browse All Drops link:', t3_browseLink);
    results.push({ test: 'browse_link', pass: t3_browseLink === true });

    await screenshot(ws, 'pdp_desktop_not_found');

    // ===== TEST 4: Mobile 427x926 right-handed, valid product =====
    console.log('\n=== TEST 4: Mobile PDP (slug=test, right-handed) ===');
    await cdpSend(ws, 'Emulation.setDeviceMetricsOverride', {
        width: 427, height: 926, deviceScaleFactor: 2.5, mobile: true
    });
    await cdpSend(ws, 'Page.navigate', { url: 'http://localhost:5000/products.html?slug=test' });
    await cdpSend(ws, 'Page.loadEventFired');
    await sleep(2500);

    const t4_title = await evaluate(ws, `document.querySelector('.pdp-title')?.textContent || 'NOT FOUND'`);
    console.log('  Title:', t4_title);
    results.push({ test: 'mobile_title', pass: t4_title.toLowerCase() === 'test' });

    await screenshot(ws, 'pdp_mobile_top');

    // Scroll to footer
    await evaluate(ws, `document.getElementById('hypeFooterMount')?.scrollIntoView({ behavior: 'instant' })`);
    await sleep(500);
    const t4_footerPad = await evaluate(ws, `(() => {
        const w = document.querySelector('.product-page-wrapper');
        const cs = w ? getComputedStyle(w) : {};
        return { paddingRight: cs.paddingRight, paddingBottom: cs.paddingBottom };
    })()`);
    console.log('  Mobile wrapper padding:', JSON.stringify(t4_footerPad));

    await screenshot(ws, 'pdp_mobile_footer');

    // ===== TEST 5: Mobile, invalid slug =====
    console.log('\n=== TEST 5: Mobile PDP (slug=invalid-nonexistent) ===');
    await cdpSend(ws, 'Page.navigate', { url: 'http://localhost:5000/products.html?slug=invalid-nonexistent' });
    await cdpSend(ws, 'Page.loadEventFired');
    await sleep(2500);

    const t5_notFound = await evaluate(ws, `document.querySelector('.product-page-wrapper')?.textContent?.includes('Product Not Found') || false`);
    console.log('  Not Found on mobile:', t5_notFound);
    results.push({ test: 'mobile_not_found', pass: t5_notFound === true });

    await screenshot(ws, 'pdp_mobile_not_found');

    // ===== TEST 6: Console errors check =====
    console.log('\n=== TEST 6: Console errors ===');
    // Navigate fresh and collect console errors
    await cdpSend(ws, 'Emulation.setDeviceMetricsOverride', {
        width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
    });
    
    const consoleErrors = [];
    ws.on('message', (raw) => {
        const msg = JSON.parse(raw);
        if (msg.method === 'Runtime.exceptionThrown') {
            consoleErrors.push(msg.params.exceptionDetails.text || 'Unknown error');
        }
    });

    await cdpSend(ws, 'Page.navigate', { url: 'http://localhost:5000/products.html?slug=test' });
    await cdpSend(ws, 'Page.loadEventFired');
    await sleep(3000);

    console.log(`  Errors caught: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) consoleErrors.forEach(e => console.log(`    ❌ ${e}`));
    results.push({ test: 'zero_console_errors', pass: consoleErrors.length === 0 });

    // ===== SUMMARY =====
    console.log('\n' + '='.repeat(50));
    console.log('VERIFICATION SUMMARY');
    console.log('='.repeat(50));
    let allPass = true;
    for (const r of results) {
        const icon = r.pass ? '✅' : '❌';
        console.log(`  ${icon} ${r.test}`);
        if (!r.pass) allPass = false;
    }
    console.log(`\nOverall: ${allPass ? '✅ ALL PASSED' : '❌ SOME FAILED'}`);

    ws.close();
}

run().catch(err => {
    console.error('Fatal:', err);
    process.exit(1);
});
