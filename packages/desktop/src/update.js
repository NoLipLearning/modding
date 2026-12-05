/**
 * The update check (plan D7): on launch the packaged app asks GitHub Releases for a newer version and,
 * if there is one, offers it. Nothing downloads without a yes. Any failure (offline, no releases yet,
 * the repository private) is logged and ignored: the game always starts.
 */
import { app, dialog } from 'electron';

export async function checkForUpdate(log) {
  if (!app.isPackaged || process.env.CI_NO_UPDATE) return;
  let autoUpdater;
  try {
    const m = await import('electron-updater');
    autoUpdater = m.autoUpdater ?? m.default.autoUpdater;
  } catch (e) {
    log(`update check unavailable: ${String(e)}`);
    return;
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = { info: () => undefined, warn: log, error: log, debug: () => undefined };
  autoUpdater.on('update-available', async (info) => {
    log(`update available: ${info.version}`);
    const { response } = await dialog.showMessageBox({
      type: 'info',
      title: 'Critical Incident',
      message: `Version ${info.version} is out.`,
      detail: `You have ${app.getVersion()}. Download it now? The game restarts when it is ready; your career is kept.`,
      buttons: ['Download and restart', 'Later'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response !== 0) return;
    autoUpdater.on('update-downloaded', () => autoUpdater.quitAndInstall());
    autoUpdater.downloadUpdate().catch((e) => log(`update download failed: ${String(e)}`));
  });
  autoUpdater.checkForUpdates().catch((e) => log(`update check failed: ${String(e)}`));
}
