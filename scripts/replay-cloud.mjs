import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { openBrowser, inspectPage } = await import(pathToFileURL(join(dirname(require.resolve('@hraness/ra/package.json')), 'dist/index.js')));
const goal = process.argv[2];
const base = process.env.VAPOR_JOURNEY_URL;
assert.ok(base && /^http:\/\/127\.0\.0\.1:\d+$/.test(base), 'Start scripts/serve-cloud-journeys.mjs and pass its VAPOR_JOURNEY_URL; keep the server outside the browser lane.');
const output = resolve(process.env.RA_WALK_DIR ?? `artifacts/cloud-journeys/${goal}`);
await mkdir(output, { recursive: true });
const owned = await openBrowser({ from: process.cwd(), timeout: 15000 });
console.log(JSON.stringify({ browser: owned.receipt }));
let context;
try {
  context = await owned.browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  let authenticated = goal !== 'billing-signin', active = false, checkoutCalls = 0;
  let devices = [{ id: 'fixture-phone', name: 'Fixture iPhone', kind: 'ios', hostId: null, hasPushToken: true, apnsEnvironment: 'sandbox', createdAtMs: 1765000120000, lastSeenAtMs: 1765000120000 }];
  const user = { id: 'fixture-user', email: 'fixture@example.test' };
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) { await route.abort(); return; }
    if (!url.pathname.startsWith('/api/')) { await route.continue(); return; }
    const respond = (json, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
    switch (url.pathname) {
      case '/api/auth/session': return respond({ authenticated, authMode: 'live', user: authenticated ? user : null, session: null, passkeys: [] });
      case '/api/auth/magic-link': return respond({ ok: true, message: 'Check your inbox for your sign-in link.' });
      case '/api/auth/verify': authenticated = true; return respond({ ok: true, user });
      case '/api/billing/status': return respond({ plan: active ? 'pro' : 'free', status: active ? 'active' : 'inactive', active, currentPeriodEndMs: null, cancelAtPeriodEnd: false, priceMonthlyUsd: 10, configured: true });
      case '/api/billing/checkout':
        checkoutCalls++;
        if (goal === 'billing-recovery' && checkoutCalls === 1) return respond({ ok: false, error: { code: 'STRIPE_ERROR', message: 'Checkout is temporarily unavailable. Please try again.' } }, 503);
        active = true; return respond({ ok: true, url: `${base}/account?checkout=success` });
      case '/api/devices': return respond({ devices });
      case '/api/devices/fixture-phone': devices = []; return respond({ ok: true, id: 'fixture-phone' });
      case '/api/device/approve': {
        const body = route.request().postDataJSON();
        if (body.userCode === 'ABCD-EFGH') return respond({ ok: false, error: { code: 'EXPIRED', message: 'Pairing code expired. Start again on your device for a new code.' } }, 410);
        assert.equal(body.userCode, 'WXYZ-2345'); return respond({ ok: true, device: { name: 'Fixture iPhone', kind: 'ios' } });
      }
      default: return respond({ ok: false, error: { code: 'UNMOCKED_ENDPOINT' } }, 404);
    }
  });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    const inspection = await page.evaluate(inspectPage, { scope: null, touch: true, tapTarget: 24, scroll: false, scripts: false });
    const offCenter = inspection.findings.filter((f) => f.kind === 'off-center');
    assert.deepEqual(offCenter, [], `Vertical alignment findings at ${name}`);
    await page.screenshot({ path: join(output, name), fullPage: true });
  };
  const cta = () => page.getByRole('button', { name: 'Start Vapor Pro — $10/mo' });
  if (goal === 'billing-signin') {
    await page.goto(`${base}/pricing`);
    await cta().waitFor();
    const rect = await cta().boundingBox(); assert.ok(rect && rect.y + rect.height <= 844, 'The subscription action must be visible in the initial phone viewport.');
    await shot('01-pricing.png');
    await cta().click(); await page.getByLabel('Email Address').fill(user.email);
    await page.getByRole('button', { name: 'Send Sign-In Link & Continue' }).click();
    await page.getByText('Check your inbox for your sign-in link.', { exact: true }).waitFor(); await shot('02-signin-sent.png');
    await page.goto(`${base}/auth?token=fixture-link`);
    await page.waitForURL('**/account?checkout=success');
    await page.getByText('STATUS: VAPOR PRO · ACTIVE', { exact: true }).waitFor();
    assert.equal(checkoutCalls, 1); await shot('03-account-active.png');
  } else if (goal === 'billing-recovery') {
    await page.goto(`${base}/pricing?checkout=canceled`);
    await page.getByText(/canceled\. No charge was made/).waitFor(); await shot('01-checkout-canceled.png');
    await cta().click(); await page.getByText('Checkout is temporarily unavailable. Please try again.', { exact: true }).waitFor();
    await shot('02-checkout-error.png'); await cta().click();
    await page.waitForURL('**/account?checkout=success'); await page.getByText('STATUS: VAPOR PRO · ACTIVE', { exact: true }).waitFor();
    assert.equal(checkoutCalls, 2); await shot('03-checkout-recovered.png');
  } else if (goal === 'device-recovery') {
    await page.goto(`${base}/device?code=ABCD-EFGH`);
    const code = page.getByLabel('Pairing Code (XXXX-XXXX)'); await code.waitFor(); assert.equal(await code.inputValue(), 'ABCD-EFGH');
    await shot('01-device-code.png'); await page.getByRole('button', { name: 'Approve Device', exact: true }).click();
    await page.getByText('Pairing code expired. Start again on your device for a new code.', { exact: true }).waitFor();
    await shot('02-device-expired.png'); await code.fill('WXYZ-2345');
    await page.getByRole('button', { name: 'Approve Device', exact: true }).click();
    await page.getByText(/You can return to your Mac or iPhone now/).waitFor(); await shot('03-device-approved.png');
  } else throw new Error(`Unknown journey ${goal}`);
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'browser.json'), JSON.stringify(owned.receipt, null, 2) + '\n');
  console.log(`Journey ${goal}: passed. ${output}`);
} finally {
  await context?.close(); await owned.close();
}
