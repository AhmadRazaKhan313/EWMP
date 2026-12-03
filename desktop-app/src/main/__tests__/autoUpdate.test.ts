import { describe, it, expect, vi } from "vitest";
import { startAutoUpdate, FIRST_CHECK_DELAY_MS, CHECK_INTERVAL_MS, type UpdaterLike } from "../autoUpdate";

function makeUpdater(check: () => Promise<unknown> = () => Promise.resolve()) {
  const handlers: Record<string, (arg: never) => void> = {};
  const updater = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    checkForUpdates: vi.fn(check),
    on: vi.fn((event: string, fn: (arg: never) => void) => {
      handlers[event] = fn;
    }),
  } as unknown as UpdaterLike;
  return { updater, handlers };
}

describe("startAutoUpdate", () => {
  it("does nothing in a dev run", () => {
    const { updater } = makeUpdater();
    const setTimeout = vi.fn();
    expect(startAutoUpdate({ updater, isPackaged: false, setTimeout, setInterval: vi.fn() })).toBe(false);
    expect(setTimeout).not.toHaveBeenCalled();
  });

  it("schedules a first check and a repeating check when packaged", () => {
    const { updater } = makeUpdater();
    const setTimeout = vi.fn();
    const setInterval = vi.fn();
    expect(startAutoUpdate({ updater, isPackaged: true, setTimeout, setInterval })).toBe(true);
    expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), FIRST_CHECK_DELAY_MS);
    expect(setInterval).toHaveBeenCalledWith(expect.any(Function), CHECK_INTERVAL_MS);
    expect(updater.autoDownload).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
  });

  it("runs checkForUpdates when the timer fires", () => {
    const { updater } = makeUpdater();
    const setTimeout = vi.fn((fn: () => void) => fn());
    startAutoUpdate({ updater, isPackaged: true, setTimeout, setInterval: vi.fn() });
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it("swallows a failed check instead of crashing", async () => {
    const { updater } = makeUpdater(() => Promise.reject(new Error("offline")));
    const log = vi.fn();
    const setTimeout = vi.fn((fn: () => void) => fn());
    startAutoUpdate({ updater, isPackaged: true, log, setTimeout, setInterval: vi.fn() });
    await Promise.resolve();
    await Promise.resolve();
    expect(log).toHaveBeenCalledWith("[update] check failed: offline");
  });
});
