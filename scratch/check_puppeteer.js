try {
  console.log(require.resolve('puppeteer'));
} catch (e) {
  console.log('Puppeteer not installed:', e.message);
}
