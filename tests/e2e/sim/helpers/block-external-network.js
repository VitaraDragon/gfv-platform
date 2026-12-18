/**
 * I test non chiamano la produzione.
 * Cloud Functions: 503 subito.
 * Stub esm.sh lasciato innocuo (Tony non importa più firebase/ai dal browser).
 * @param {import('playwright-core').BrowserContext} context
 * @param {{ blockCloudFunctions?: boolean }} [opts]
 */
export async function blockExternalTestNetwork(context, opts = {}) {
  const blockCloudFunctions = opts.blockCloudFunctions !== false;
  if (blockCloudFunctions) {
    await context.route(/https:\/\/[^/]*cloudfunctions\.net\//i, (route) => route.fulfill({
      status: 503,
      contentType: 'text/plain',
      body: 'e2e: cloud functions bloccate',
    }));
  }
  await context.route(/https:\/\/esm\.sh\//i, (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript; charset=utf-8',
    body: 'export {};\n',
  }));
}
