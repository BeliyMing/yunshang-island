const { app, BrowserWindow, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const isSmoke = process.env.YUNSHANG_SMOKE === '1';
const indexFile = path.join(__dirname, '..', 'dist', 'index.html');

if (isSmoke) {
  app.commandLine.appendSwitch('mute-audio');
}

let smokeCode = 1;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#5cc2ee',
    title: '全民空岛：云上岛主',
    show: !isSmoke,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  const errors = [];
  win.webContents.on('console-message', (_event, level, message) => {
    if (level >= 3) errors.push(message);
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    errors.push(`render-process-gone: ${details.reason}`);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });

  win.loadFile(indexFile, isSmoke ? { query: { mute: '1' } } : undefined);

  if (isSmoke) runSmoke(win, errors);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSmoke(win, errors) {
  let report;
  try {
    await new Promise((resolve, reject) => {
      win.webContents.once('did-finish-load', resolve);
      win.webContents.once('did-fail-load', (_e, code, desc) => reject(new Error(`did-fail-load ${code} ${desc}`)));
    });
    await sleep(700);

    await win.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('#name-input');
      input.value = '江天';
      document.querySelector('#btn-new-game').click();
      return true;
    })()`);
    await sleep(500);

    await win.webContents.executeJavaScript(`document.querySelector('[data-act="confirm-draw"]').click()`);

    let ready = false;
    for (let i = 0; i < 100; i += 1) {
      await sleep(150);
      ready = await win.webContents.executeJavaScript(
        `!!(window.__yunshang && window.__yunshang.getSnapshot() && window.__yunshang.getSnapshot().ready)`,
      );
      if (ready) break;
    }
    await sleep(400);
    await win.webContents.executeJavaScript(
      `document.querySelector('[data-modal="tutorial"] .modal-foot [data-act="close-modal"]')?.click()`,
    );
    await sleep(350);

    const result = await win.webContents.executeJavaScript(`(() => {
      const s = window.__yunshang.getState();
      const snap = window.__yunshang.getSnapshot();
      return {
        electron: navigator.userAgent.includes('Electron'),
        name: s.name,
        talent: s.talent,
        day: s.day,
        ready: snap.ready,
        modal: window.__yunshang.getUi().modal,
        screen: window.__yunshang.getUi().screen,
        titleHidden: document.querySelector('#title-screen').classList.contains('hidden'),
        canvas: !!document.querySelector('#game-canvas canvas'),
      };
    })()`);

    const ok =
      result.electron &&
      result.name === '江天' &&
      result.talent === 'copy' &&
      result.ready === true &&
      result.modal === null &&
      result.screen === 'game' &&
      result.titleHidden === true &&
      result.canvas === true &&
      errors.length === 0;
    report = { ok, result, errors };
    smokeCode = ok ? 0 : 1;
  } catch (err) {
    report = { ok: false, error: String(err), errors };
    smokeCode = 1;
  } finally {
    const text = `SMOKE_RESULT ${JSON.stringify(report)}`;
    console.log(text);
    if (process.env.YUNSHANG_SMOKE_OUT) {
      try {
        fs.writeFileSync(process.env.YUNSHANG_SMOKE_OUT, text, 'utf8');
      } catch {
        // ignore
      }
    }
    app.exit(smokeCode);
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
