/**
 * Auto-update via electron-updater.
 *
 * Employees should never have to install a new version by hand. A packaged
 * build checks the update server shortly after start and then every few
 * hours; a downloaded update installs the next time the app quits (the app
 * lives in the tray, so we do NOT force a restart in the middle of a shift).
 *
 * Only a packaged build checks for updates: a dev run has no app-update.yml.
 * The updater is injected so the scheduling logic can be unit-tested without
 * Electron.
 */
export const FIRST_CHECK_DELAY_MS = 30_000;
export const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

export interface UpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  checkForUpdates(): Promise<unknown>;
  on(event: "error", listener: (err: Error) => void): unknown;
  on(event: "update-downloaded", listener: (info: { version: string }) => void): unknown;
}

export interface AutoUpdateDeps {
  updater: UpdaterLike;
  isPackaged: boolean;
  log?: (message: string) => void;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  setInterval?: (fn: () => void, ms: number) => unknown;
}

/** Returns true when update checks were scheduled. */
export function startAutoUpdate(deps: AutoUpdateDeps): boolean {
  if (!deps.isPackaged) return false;
  const log = deps.log ?? (() => undefined);
  const { updater } = deps;
  const later = deps.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
  const every = deps.setInterval ?? ((fn, ms) => setInterval(fn, ms));

  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on("error", (err) => log(`[update] error: ${err.message}`));
  updater.on("update-downloaded", (info) =>
    log(`[update] ${info.version} downloaded; installs when the app quits`),
  );

  const check = () => {
    // A failed check (offline, server down) must never crash the app.
    updater.checkForUpdates().catch((err: Error) => log(`[update] check failed: ${err.message}`));
  };
  later(check, FIRST_CHECK_DELAY_MS);
  every(check, CHECK_INTERVAL_MS);
  return true;
}
