/**
 * Critical Incident as a desktop app (plan D2): the built web game in its own full-screen window,
 * with no browser menus, a proper quit, and solo play offline. The web build is used unchanged;
 * it is served from a private `app://` address so its modules and workers load as on the web.
 *
 *   npm run desktop            build the game, then open it here
 *   npm run desktop -- --windowed      in a window instead of full screen
 *   npm run desktop:smoke      opens, checks the menu showed, and quits (used by the tests)
 */
import { app, BrowserWindow, ipcMain, Menu, net, protocol, shell } from 'electron';
import { existsSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** The built web game: packages/client/dist in a checkout, `resources/game` once packaged. */
const GAME = app.isPackaged ? join(process.resourcesPath, 'game') : join(here, '..', '..', 'client', 'dist');
const ICON = join(here, '..', 'build', 'icon.png');
const args = process.argv.slice(1);
const smoke = args.includes('--smoke');
const windowed = smoke || args.includes('--windowed');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

/** app://game/<path> -> the file under GAME (never outside it). */
function serveGame() {
  protocol.handle('app', (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = normalize(join(GAME, p));
    if (file !== GAME && !file.startsWith(GAME + sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

function open() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    fullscreen: !windowed,
    show: !smoke,
    backgroundColor: '#000000',
    title: 'Critical Incident',
    ...(existsSync(ICON) ? { icon: ICON } : {}),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      // The game keeps running (and its audio) when the window is behind another one.
      backgroundThrottling: false,
    },
  });
  // F11 switches full screen, as players expect from a desktop game.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  // Links (credits, the online game) open in the player's own browser, never inside the game.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) {
      e.preventDefault();
      if (/^https?:/.test(url)) void shell.openExternal(url);
    }
  });
  // The smoke check uses the game's test hook to start and play a call.
  void win.loadURL(smoke ? 'app://game/index.html?test=1' : 'app://game/index.html');
  if (smoke) runSmoke(win);
  return win;
}

/**
 * The smoke check: the page loads, the title menu appears, a call starts and plays five seconds of
 * game time, then the app quits with 0 (or 1 and the reason).
 */
function runSmoke(win) {
  const fail = (why) => {
    console.error(`desktop smoke: FAIL ${why}`);
    app.exit(1);
  };
  const timer = setTimeout(() => fail('timed out'), 60000);
  // The game's own errors, so a failed smoke says why.
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error') console.error(`game: ${e.message}`);
  });
  win.webContents.on('did-fail-load', (_e, code, desc) => fail(`load ${code} ${desc}`));
  win.webContents.on('did-finish-load', async () => {
    try {
      for (let i = 0; i < 160; i++) {
        const ok = await win.webContents.executeJavaScript(
          `!!document.querySelector('[data-screen]:not([hidden])') && typeof window.ciDesktop === 'object' && !!window.__ci`,
        );
        if (ok) {
          const played = await win.webContents.executeJavaScript(`(async () => {
            window.__ci.start({ seed: 1, driverMode: 'comply' });
            for (let i = 0; i < 40 && window.__ci.mode() !== 'play'; i++) await new Promise((r) => setTimeout(r, 250));
            window.__ci.advance(5);
            const w = window.__ci.world();
            return { mode: window.__ci.mode(), t: w ? w.t : -1 };
          })()`);
          clearTimeout(timer);
          if (played.mode !== 'play' || played.t < 4.9)
            return fail(`call did not play: ${JSON.stringify(played)}`);
          console.log(`desktop smoke: OK, the menu is up and a call played ${played.t.toFixed(1)} s`);
          return app.exit(0);
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      fail('no menu');
    } catch (e) {
      fail(String(e));
    }
  });
}

ipcMain.on('ci:quit', () => app.quit());
ipcMain.on('ci:fullscreen', (e, on) => BrowserWindow.fromWebContents(e.sender)?.setFullScreen(!!on));

app.setName('Critical Incident');
Menu.setApplicationMenu(null);
app.whenReady().then(() => {
  if (!existsSync(join(GAME, 'index.html'))) {
    console.error(`No built game at ${GAME}. Run "npm run build" at the repo root first.`);
    app.exit(1);
    return;
  }
  serveGame();
  open();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) open();
  });
});
app.on('window-all-closed', () => app.quit());
