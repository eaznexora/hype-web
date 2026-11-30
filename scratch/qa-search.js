const fs = require('fs');
const files = ['index.html', 'categories.html', 'products.html', 'pages/index.html', 'pages/categories.html', 'pages/products.html'];
let allOk = true;
files.forEach(f => {
  const c = fs.readFileSync(f, 'utf8');
  const issues = [];
  if (c.includes('>?</button>')) issues.push('BAD: close btn ?');
  if (c.includes('? Hoodies')) issues.push('BAD: ? Hoodies');
  if (c.includes('View All ?')) issues.push('BAD: View All ?');
  if (c.includes('>UKG<')) issues.push('BAD: UKG in mobile');
  if (!c.includes('hype-mobile-search-results')) issues.push('MISSING: hype-mobile-search-results');
  if (!c.includes('hype-desktop-search-results')) issues.push('MISSING: hype-desktop-search-results');
  if (!c.includes('search-engine.js')) issues.push('MISSING: search-engine.js script');
  const bp = (c.match(/\?[0-9][0-9,]*/g) || []).length;
  if (bp > 0) issues.push('BAD: broken prices count=' + bp);
  if (!c.includes('?v=64')) issues.push('MISSING: v64 version');
  if (!c.includes('x1="18" y1="6" x2="6" y2="18"')) issues.push('MISSING: SVG close icon');
  if (issues.length === 0) {
    console.log(f + ': ALL OK');
  } else {
    allOk = false;
    console.log(f + ': ISSUES');
    issues.forEach(i => console.log('  ' + i));
  }
});
console.log(allOk ? '\nAll files pass QA.' : '\nSome files have issues.');
