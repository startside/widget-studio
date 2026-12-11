// The studio's browser for checks: Playwright's own "Google Chrome for Testing", never the Google Chrome app people use.
// Adapted from Startside's agents/camille/tools/lib/browser.mjs (December 11, 2026), without the parts that open
// Camille's own profile.
//
//   import { STUDIO_HOME, chromium, testingChrome } from './lib/browser.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium as playwrightChromium } from 'playwright-core';

/** The studio's root folder. */
export const STUDIO_HOME = join(import.meta.dirname, '..', '..');

/**
 * The executable of the newest "Google Chrome for Testing" Playwright installed, as `executablePath`, so a
 * playwright-core that expects another build number still finds one; undefined when none is installed (Playwright then
 * looks for its own: `npx playwright-core install chromium`).
 */
export function testingChrome() {
  const cache = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  const builds = existsSync(cache)
    ? readdirSync(cache)
        .filter((d) => /^chromium-\d+$/.test(d))
        .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)))
    : [];
  for (const b of builds) {
    const exe = join(cache, b, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing');
    if (existsSync(exe)) {
      return exe;
    }
  }
  return undefined;
}

/** playwright-core's chromium, from the studio's own node_modules. */
export function chromium() {
  return playwrightChromium;
}
