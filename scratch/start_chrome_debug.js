const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const profileDir = path.join(process.env.TEMP, 'chrome-debug-profile');

const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--remote-debugging-port=9222',
  '--headless=new',
  `--user-data-dir=${profileDir}`,
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check'
], { detached: true, stdio: 'ignore' });

chrome.unref();

setTimeout(() => {
  http.get('http://127.0.0.1:9222/json/version', res => {
    let data = '';
    res.on('data', d => data += d);
    res.on('end', () => {
      console.log('CHROME DEBUGGING ACTIVE:', data);
      process.exit(0);
    });
  }).on('error', err => {
    console.error('FAILED TO CONNECT TO CHROME:', err.message);
    process.exit(1);
  });
}, 2500);
