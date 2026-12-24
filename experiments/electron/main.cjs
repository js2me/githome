const { app, BrowserWindow } = require('electron');
const path = require('node:path');
app.whenReady().then(() => {
  const win = new BrowserWindow({
    title: 'GitHome Electron',
    x: 0,
    y: 0,
    width: 1280,
    height: 800,
    frame: false,
  });
  win.loadFile(path.join(__dirname, 'index.html'), {
    query: { scenario: process.env.REVIEW_CASE || '255' },
  });
});
