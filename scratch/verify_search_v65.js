const fs = require('fs');
const path = require('path');

const ARTIFACT_DIR = 'C:\\Users\\Rehan Shaikh\\.gemini\\antigravity\\brain\\d94703ba-2a53-4e40-809a-492bc04e8d63';

async function cdpSession() {
    const res = await fetch('http://127.0.0.1:9222/json/new?http://localhost:5000/index.html', { method: 'PUT' });
    const target = await res.json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve);
        ws.addEventListener('error', reject);
    });
    let msgId = 1;
    const pending = new Map();
    const consoleErrors = [];
    ws.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
        } else if (msg.method === 'Runtime.exceptionThrown') {
            consoleErrors.push(msg.params.exceptionDetails?.text || 'Runtime exception');
        } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
            consoleErrors.push(msg.params.args.map(a => a.value || a.description).join(' '));
        }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = msgId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });
    const evalJs = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
        return r.result?.value;
    };
    const screenshot = async (filename) => {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        const outPath = path.join(ARTIFACT_DIR, filename);
        fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
        console.log('Saved screenshot:', outPath);
    };
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    return { ws, send, evalJs, screenshot, sleep, consoleErrors, targetId: target.id };
}

(async () => {
    const cdp = await cdpSession();
    try {
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');

        // 1. Desktop 1440x900
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        await cdp.send('Page.navigate', { url: 'http://localhost:5000/index.html' });
        await cdp.sleep(3000);

        await cdp.evalJs(`document.querySelector('.desktop-search-box').click()`);
        await cdp.sleep(500);

        const desktopDefault = await cdp.evalJs(`(() => {
            const pills = [...document.querySelectorAll('#hype-desktop-search-results .hype-popular-pill')];
            return {
                count: pills.length,
                texts: pills.map(p => p.textContent.trim()),
                anySvgOrIcon: pills.some(p => !!p.querySelector('svg, i'))
            };
        })()`);
        console.log('Desktop Default Pills:', JSON.stringify(desktopDefault));
        await cdp.screenshot('search_desktop_default_v65.png');

        // Type "r" for multi-row results
        await cdp.evalJs(`(() => {
            const inp = document.getElementById('desktopSearchInput');
            inp.value = 'r';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await cdp.sleep(500);

        const desktopMulti = await cdp.evalJs(`(() => {
            const modal = document.querySelector('.desktop-search-modal');
            const rect = modal.getBoundingClientRect();
            const headerRect = modal.querySelector('.search-input-header-row').getBoundingClientRect();
            const results = document.getElementById('hype-desktop-search-results');
            const styles = getComputedStyle(results);
            return {
                viewportHeight: window.innerHeight,
                modalTop: Math.round(rect.top),
                modalBottom: Math.round(rect.bottom),
                modalHeight: Math.round(rect.height),
                modalWidth: Math.round(rect.width),
                fitsInViewport: rect.top >= 0 && rect.bottom <= window.innerHeight,
                headerPinnedTop: Math.round(headerRect.top) >= Math.round(rect.top),
                resultsOverflowY: styles.overflowY,
                resultsClientH: results.clientHeight,
                resultsScrollH: results.scrollHeight,
                cardsCount: results.querySelectorAll('.product-card').length
            };
        })()`);
        console.log('Desktop Multi-Row ("r"):', JSON.stringify(desktopMulti));
        await cdp.screenshot('search_desktop_r_multi_v65.png');

        await cdp.evalJs(`toggleDesktopSearch(false)`);
        await cdp.sleep(300);

        // 2. Mobile 440x900
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 440, height: 900, deviceScaleFactor: 2, mobile: true });
        await cdp.sleep(400);
        await cdp.evalJs(`document.getElementById('railSearchBtn').click()`);
        await cdp.sleep(500);

        const mobileDefault = await cdp.evalJs(`(() => {
            const pills = [...document.querySelectorAll('#hype-mobile-search-results .hype-popular-pill')];
            return {
                count: pills.length,
                texts: pills.map(p => p.textContent.trim()),
                anySvgOrIcon: pills.some(p => !!p.querySelector('svg, i'))
            };
        })()`);
        console.log('Mobile Default Pills:', JSON.stringify(mobileDefault));
        await cdp.screenshot('search_mobile_default_v65.png');

        console.log('Console Errors:', cdp.consoleErrors.length, cdp.consoleErrors);
    } finally {
        await fetch(`http://127.0.0.1:9222/json/close/${cdp.targetId}`).catch(() => {});
        cdp.ws.close();
    }
})();
