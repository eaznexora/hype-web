const fs = require('fs');
const path = require('path');

const ARTIFACT_DIR = 'C:\\Users\\Rehan Shaikh\\.gemini\\antigravity\\brain\\d94703ba-2a53-4e40-809a-492bc04e8d63';

async function cdpSession() {
    // Open a new tab via /json/new
    const res = await fetch('http://127.0.0.1:9222/json/new?http://localhost:5000/index.html', { method: 'PUT' });
    const target = await res.json();
    const wsUrl = target.webSocketDebuggerUrl;
    const ws = new WebSocket(wsUrl);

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
        if (r.exceptionDetails) {
            throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
        }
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
        await cdp.send('DOM.enable');

        // 1. Desktop 1440x900
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
        });
        await cdp.send('Page.navigate', { url: 'http://localhost:5000/index.html' });
        await cdp.sleep(3500); // Wait for page + catalog API load
        console.log('Page info:', await cdp.evalJs(`JSON.stringify({ href: location.href, ready: document.readyState, hasModal: !!document.getElementById('desktopSearchModal'), hasBox: !!document.querySelector('.desktop-search-box') })`));

        // Open Desktop Search Modal
        await cdp.evalJs(`document.querySelector('.desktop-search-box').click()`);
        await cdp.sleep(500);
        console.log('After click:', await cdp.evalJs(`JSON.stringify({ href: location.href, hasModal: !!document.getElementById('desktopSearchModal'), modalClass: document.getElementById('desktopSearchModal')?.className })`));

        const desktopDefault = await cdp.evalJs(`(() => {
            const modal = document.getElementById('desktopSearchModal');
            const closeBtn = modal.querySelector('.modal-close-btn');
            const container = document.getElementById('hype-desktop-search-results');
            const text = container.innerText;
            const prices = [...container.querySelectorAll('.price-current, .price-old')].map(el => el.textContent.trim());
            const popular = [...container.querySelectorAll('.hype-popular-pill')].map(el => el.textContent.trim());
            return {
                isActive: modal.classList.contains('active'),
                hasSvgClose: !!closeBtn.querySelector('svg'),
                closeText: closeBtn.textContent.trim(),
                popularCount: popular.length,
                popularSample: popular.slice(0, 5),
                hasBrokenQ: text.includes('? '),
                pricesSample: prices.slice(0, 4),
                cardsCount: container.querySelectorAll('.product-card').length
            };
        })()`);
        console.log('Desktop Default:', JSON.stringify(desktopDefault));
        await cdp.screenshot('search_desktop_default.png');

        // Type "sneaker"
        await cdp.evalJs(`(() => {
            const inp = document.getElementById('desktopSearchInput');
            inp.value = 'sneaker';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await cdp.sleep(500);

        const desktopSneaker = await cdp.evalJs(`(() => {
            const container = document.getElementById('hype-desktop-search-results');
            return {
                summary: container.querySelector('.hype-search-results-summary')?.textContent.trim(),
                catPills: [...container.querySelectorAll('.hype-matching-cat-pill')].map(el => el.textContent.trim()),
                products: [...container.querySelectorAll('.product-name')].map(el => el.textContent.trim()),
                prices: [...container.querySelectorAll('.price-current')].map(el => el.textContent.trim())
            };
        })()`);
        console.log('Desktop Sneaker Search:', JSON.stringify(desktopSneaker));
        await cdp.screenshot('search_desktop_sneaker.png');

        // Type "xyz999notfound"
        await cdp.evalJs(`(() => {
            const inp = document.getElementById('desktopSearchInput');
            inp.value = 'xyz999notfound';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await cdp.sleep(500);

        const desktopFallback = await cdp.evalJs(`(() => {
            const container = document.getElementById('hype-desktop-search-results');
            return {
                noMatchText: container.querySelector('.hype-no-match-text')?.textContent.trim(),
                noMatchSub: container.querySelector('.hype-no-match-sub')?.textContent.trim(),
                browseCats: [...container.querySelectorAll('.hype-matching-cat-pill')].map(el => el.textContent.trim()),
                recommendedCount: container.querySelectorAll('.product-card').length
            };
        })()`);
        console.log('Desktop Fallback:', JSON.stringify(desktopFallback));
        await cdp.screenshot('search_desktop_fallback.png');

        // Reset & close desktop modal
        await cdp.evalJs(`(() => {
            const inp = document.getElementById('desktopSearchInput');
            inp.value = '';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            toggleDesktopSearch(false);
        })()`);
        await cdp.sleep(300);

        // 2. Mobile 440x900 (Right-Handed)
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: 440, height: 900, deviceScaleFactor: 2, mobile: true
        });
        await cdp.sleep(400);

        await cdp.evalJs(`document.getElementById('railSearchBtn').click()`);
        await cdp.sleep(500);

        const mobileDefault = await cdp.evalJs(`(() => {
            const railing = document.querySelector('.mobile-railing');
            const closeBtn = railing.querySelector('.railing-search-content .modal-close-btn');
            const container = document.getElementById('hype-mobile-search-results');
            const text = container.innerText;
            return {
                isExpanded: railing.classList.contains('search-expanded'),
                hasSvgClose: !!closeBtn.querySelector('svg'),
                hasDummyUKG: text.includes('UKG') || text.includes('School Bags'),
                popularSample: [...container.querySelectorAll('.hype-popular-pill')].map(el => el.textContent.trim()).slice(0, 5),
                cardsCount: container.querySelectorAll('.product-card').length
            };
        })()`);
        console.log('Mobile Default:', JSON.stringify(mobileDefault));
        await cdp.screenshot('search_mobile_default.png');

        // Type "denim" on mobile
        await cdp.evalJs(`(() => {
            const inp = document.getElementById('mobileSearchInput');
            inp.value = 'denim';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await cdp.sleep(500);

        const mobileDenim = await cdp.evalJs(`(() => {
            const container = document.getElementById('hype-mobile-search-results');
            return {
                summary: container.querySelector('.hype-search-results-summary')?.textContent.trim(),
                products: [...container.querySelectorAll('.product-name')].map(el => el.textContent.trim()),
                prices: [...container.querySelectorAll('.price-current')].map(el => el.textContent.trim())
            };
        })()`);
        console.log('Mobile Denim Search:', JSON.stringify(mobileDenim));
        await cdp.screenshot('search_mobile_denim.png');

        // Type "abc123nomatch" on mobile
        await cdp.evalJs(`(() => {
            const inp = document.getElementById('mobileSearchInput');
            inp.value = 'abc123nomatch';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await cdp.sleep(500);

        const mobileFallback = await cdp.evalJs(`(() => {
            const container = document.getElementById('hype-mobile-search-results');
            return {
                noMatchText: container.querySelector('.hype-no-match-text')?.textContent.trim(),
                recommendedCount: container.querySelectorAll('.product-card').length
            };
        })()`);
        console.log('Mobile Fallback:', JSON.stringify(mobileFallback));
        await cdp.screenshot('search_mobile_fallback.png');

        // Test Left-Handed Mode on Mobile
        await cdp.evalJs(`(() => {
            document.body.classList.add('left-handed-mode');
            const inp = document.getElementById('mobileSearchInput');
            inp.value = 'sneaker';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await cdp.sleep(500);
        await cdp.screenshot('search_mobile_lefthanded.png');

        console.log('Console Errors:', cdp.consoleErrors.length, cdp.consoleErrors);
    } finally {
        await fetch(`http://127.0.0.1:9222/json/close/${cdp.targetId}`).catch(() => {});
        cdp.ws.close();
    }
})();
