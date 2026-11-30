const fs = require('fs');
const path = require('path');

const storefrontFiles = [
  'index.html',
  'categories.html',
  'products.html',
  'profile.html',
  'checkout.html',
  'login.html',
  'pages/index.html',
  'pages/categories.html',
  'pages/products.html',
  'pages/profile.html',
  'pages/checkout.html',
  'pages/login.html'
];

function refactorStorefrontFooters(applyChanges = true) {
  let stats = [];

  storefrontFiles.forEach(fileRel => {
    const filePath = path.resolve(fileRel);
    if (!fs.existsSync(filePath)) {
      stats.push({ file: fileRel, status: 'NOT FOUND' });
      return;
    }

    let content = fs.readFileSync(filePath, 'utf8');
    const isPages = fileRel.startsWith('pages/');
    const scriptTag = isPages
      ? '  <script src="../js/footer.js?v=53" defer></script>'
      : '  <script src="js/footer.js?v=53" defer></script>';

    // Look for footer block
    const commentIdx = content.indexOf('<!-- SIGNATURE HYPE RESPONSIVE FOOTER -->');
    const footerTagIdx = content.indexOf('<footer class="hype-footer"');
    const startIdx = commentIdx !== -1 ? commentIdx : footerTagIdx;

    if (startIdx === -1) {
      stats.push({ file: fileRel, status: 'NO FOOTER FOUND' });
      return;
    }

    const endTag = '</footer>';
    const endTagIdx = content.indexOf(endTag, startIdx);
    if (endTagIdx === -1) {
      stats.push({ file: fileRel, status: 'NO CLOSING FOOTER FOUND' });
      return;
    }

    const fullEndIdx = endTagIdx + endTag.length;
    const originalFooter = content.substring(startIdx, fullEndIdx);

    // Replace footer with mount div
    content = content.substring(0, startIdx) + '<div id="hypeFooterMount"></div>' + content.substring(fullEndIdx);

    // Ensure footer.js script is included
    if (!content.includes('footer.js')) {
      const bodyEndIdx = content.lastIndexOf('</body>');
      if (bodyEndIdx !== -1) {
        content = content.substring(0, bodyEndIdx) + scriptTag + '\n' + content.substring(bodyEndIdx);
      }
    }

    if (applyChanges) {
      fs.writeFileSync(filePath, content, 'utf8');
    }

    stats.push({
      file: fileRel,
      status: 'OK',
      replacedBytes: originalFooter.length,
      hasScript: content.includes('footer.js')
    });
  });

  return stats;
}

function bumpCacheVersions(applyChanges = true) {
  function findHtmlFiles(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(file => {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat && stat.isDirectory()) {
        if (file !== 'node_modules' && file !== '.git' && file !== 'scratch') {
          results = results.concat(findHtmlFiles(fullPath));
        }
      } else if (file.endsWith('.html')) {
        results.push(fullPath);
      }
    });
    return results;
  }

  const htmlFiles = findHtmlFiles('.');
  let bumpStats = [];

  htmlFiles.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    const matches = content.match(/\?v=\d+/g) || [];
    if (matches.length > 0) {
      const updated = content.replace(/\?v=\d+/g, '?v=53');
      if (applyChanges) {
        fs.writeFileSync(file, updated, 'utf8');
      }
      bumpStats.push({ file, replacedCount: matches.length });
    }
  });

  return bumpStats;
}

console.log('APPLYING Storefront Footers Refactor:');
console.log(refactorStorefrontFooters(true));
console.log('APPLYING Cache Bump to v=53:');
console.log(bumpCacheVersions(true));
