/**
 * Raccoglie console.error e pageerror durante uno scenario E2E.
 * @module tests/e2e/sim/helpers/console-guard
 */

const IGNORE = [
  /Download the React DevTools/i,
  /net::ERR_BLOCKED_BY_CLIENT/i,
  /Failed to load resource: the server responded with a status of 404/i,
];

/**
 * @param {import('@playwright/test').Page} page
 * @returns {{ errors: string[] }}
 */
export function attachConsoleGuard(page) {
  const bag = { errors: [] };
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text() || '';
    if (IGNORE.some((re) => re.test(text))) return;
    bag.errors.push(text);
  });
  page.on('pageerror', (err) => {
    bag.errors.push(String(err && err.message ? err.message : err));
  });
  return bag;
}

/**
 * @param {{ errors: string[] }} bag
 * @param {typeof import('@playwright/test').expect} expect
 */
export function expectNoConsoleErrors(bag, expect) {
  expect(bag.errors, bag.errors.join('\n')).toEqual([]);
}
