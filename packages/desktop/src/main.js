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
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { routeDownloads } from './downloads.js';
import { createSaveStore } from './saves.js';
import { checkForUpdate } from './update.js';
import { dirname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** The built web game: packages/client/dist in a checkout, `resources/game` once packaged. */
const GAME = app.isPackaged ? join(process.resourcesPath, 'game') : join(here, '..', '..', 'client', 'dist');
/** The game's levels and calls, which the co-op server reads (plan D5). */
const CONTENT = app.isPackaged
  ? join(process.resourcesPath, 'content')
  : join(here, '..', '..', '..', 'content');
/** The co-op server packed into one file by `npm run desktop:server`. */
const SERVER = join(here, '..', 'server', 'server.mjs');
/** The first port tried for a game hosted on this network, and how many after it. */
const LAN_PORT = 8787;
const LAN_PORT_TRIES = 4;
const ICON = join(here, '..', 'build', 'icon.png');
const args = process.argv.slice(1);
const smoke = args.includes('--smoke');
const windowed = smoke || args.includes('--windowed');

// The smoke check reaches the game hosted on this computer's own network address. A proxy set on
// the machine (as on build servers) would be asked for that address and fail, so it is skipped
// for the check, however the check was started.
if (smoke) app.commandLine.appendSwitch('no-proxy-server');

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
  // Clips and videos go straight to Videos/Critical Incident, other files to Downloads (plan D4).
  routeDownloads(
    win.webContents.session,
    () => ({ videos: app.getPath('videos'), downloads: app.getPath('downloads') }),
    (line) => store().log(line),
    smoke ? { showItemInFolder: () => {} } : shell,
  );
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
          // Hosting on this network (plan D5): the server starts inside the app, and the game page
          // reaches it at this computer's network address, the way a friend's app would.
          const net = await win.webContents.executeJavaScript(`(async () => {
            const r = await window.ciDesktop.hostLan();
            if (!r.ok) return r;
            const open = await new Promise((done) => {
              const ws = new WebSocket('ws://' + r.ip + ':' + r.port + '/ws');
              ws.onopen = () => { ws.close(); done(true); };
              ws.onerror = () => done(false);
              setTimeout(() => done(false), 8000);
            });
            const page = await fetch('http://127.0.0.1:' + r.port + '/health').then((x) => x.ok, () => false);
            window.ciDesktop.stopLan();
            return { ...r, open, page };
          })()`);
          clearTimeout(timer);
          if (!net.ok && /not on a network/.test(net.why)) {
            console.log('desktop smoke: this computer is on no network, so hosting was not checked');
          } else if (!net.ok || !net.open) {
            return fail(`hosting on the network did not work: ${JSON.stringify(net)}`);
          } else {
            console.log(`desktop smoke: hosting works, the page reached ws://${net.ip}:${net.port}/ws`);
          }
          // A clip saved from the game lands in Videos/Critical Incident without a dialog (plan D4).
          const clipDir = join(app.getPath('videos'), 'Critical Incident');
          const before = existsSync(clipDir) ? readdirSync(clipDir) : [];
          await win.webContents.executeJavaScript(`(() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob(['smoke'], { type: 'video/webm' }));
            a.download = 'smoke-clip.webm';
            document.body.append(a);
            a.click();
            a.remove();
          })()`);
          let saved = null;
          for (let i = 0; i < 40 && !saved; i++) {
            await new Promise((r) => setTimeout(r, 250));
            saved = (existsSync(clipDir) ? readdirSync(clipDir) : []).find(
              (f) => f.startsWith('smoke-clip') && !before.includes(f),
            );
          }
          if (!saved) return fail(`a clip did not land in ${clipDir}`);
          rmSync(join(clipDir, saved), { force: true });
          console.log(`desktop smoke: a clip saved to ${clipDir}`);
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

/**
 * This computer's address on the home network: a private IPv4 address (192.168.x.x first, as
 * home routers hand out), or null when it is on no network.
 */
function lanAddress() {
  const all = Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  const rank = (ip) =>
    ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  return all.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** The co-op server running inside the app, while this player hosts on their network (plan D5). */
let lan = null;
async function hostLan() {
  const ip = lanAddress();
  if (!ip) return { ok: false, why: 'this computer is not on a network.' };
  if (lan) return { ok: true, ip, port: lan.port };
  if (!existsSync(SERVER)) return { ok: false, why: 'the game server is missing from this build.' };
  try {
    const { startServer, loadContent } = await import(pathToFileURL(SERVER).toString());
    const content = loadContent(CONTENT);
    for (let i = 0; i < LAN_PORT_TRIES; i++) {
      try {
        // Friends on the network reach it at this computer's address; it also serves the game
        // page, so a friend without the app can open that address in a browser.
        lan = await startServer({
          port: LAN_PORT + i,
          host: '0.0.0.0',
          content,
          staticDir: GAME,
          github: null,
        });
        return { ok: true, ip, port: lan.port };
      } catch (e) {
        if (e?.code !== 'EADDRINUSE') throw e;
      }
    }
    return { ok: false, why: 'the ports the game uses (8787 to 8790) are taken by another program.' };
  } catch (e) {
    return { ok: false, why: String(e?.message ?? e) };
  }
}
function stopLan() {
  const s = lan;
  lan = null;
  void s?.close();
}

ipcMain.handle('ci:hostLan', () => hostLan());
ipcMain.on('ci:stopLan', () => stopLan());
ipcMain.on('ci:quit', () => app.quit());
// Saves on disk (plan D3): read once at start (sync, like the browser's storage), written after
// every call and shift.
let saves = null;
const store = () => (saves ??= createSaveStore(join(app.getPath('userData'), 'saves')));
ipcMain.on('ci:saveRead', (e) => {
  e.returnValue = store().read();
});
ipcMain.on('ci:saveWrite', (_e, text) => {
  try {
    store().write(text);
  } catch (err) {
    store().log(`save failed: ${String(err)}`);
  }
});
// Call files (plan D6): data only, read as text; the game checks them like built-in calls.
const callsDir = () => {
  const dir = join(app.getPath('userData'), 'calls');
  mkdirSync(dir, { recursive: true });
  return dir;
};
ipcMain.handle('ci:listCalls', () =>
  readdirSync(callsDir())
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .slice(0, 50)
    .map((file) => {
      const p = join(callsDir(), file);
      const size = statSync(p).size;
      return { file, text: size > 256 * 1024 ? 'x'.repeat(256 * 1024 + 1) : readFileSync(p, 'utf8') };
    }),
);
ipcMain.on('ci:openCallsFolder', () => void shell.openPath(callsDir()));
ipcMain.on('ci:log', (_e, line) => store().log(String(line).slice(0, 500)));
ipcMain.on('ci:logTail', (e) => {
  e.returnValue = store().tail(40);
});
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
  const backup = store().backup();
  store().log(`started ${app.getVersion()}${backup ? `, backed up the save as ${backup}` : ''}`);
  open();
  if (!smoke) void checkForUpdate((line) => store().log(line));
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) open();
  });
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => stopLan());
