const SHA_RE = /^[0-9a-f]{40}$/;

/** Validate deployment identity and local binding readiness without sending mail. */
export function validateDeploymentHealth(payload, sourceSha) {
  if (typeof sourceSha !== 'string' || !SHA_RE.test(sourceSha)) throw new Error('Health verification requires an exact 40-hex source SHA');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Health response must be a JSON object');
  }
  if (payload.service !== 'vaportown' || payload.status !== 'ok') {
    throw new Error('Health response does not identify a healthy vaportown Worker');
  }
  if (payload.commitSha !== sourceSha) {
    throw new Error('Health response does not identify the expected source SHA');
  }
  if (payload.auth?.mode !== 'live' || payload.auth?.emailBindingReady !== true) {
    throw new Error('Health response does not confirm live authentication with its email binding');
  }
  return { service: payload.service, commitSha: payload.commitSha, authMode: 'live', emailBindingReady: true };
}

export async function verifyHealth(appOrigin, sourceSha, options = {}) {
  if (typeof sourceSha !== 'string' || !SHA_RE.test(sourceSha)) throw new Error('Health verification requires an exact 40-hex source SHA');
  const healthUrl = `${appOrigin}/api/health`;
  const maxAttempts = options.maxAttempts ?? 6;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 6) throw new Error('Health verification allows one to six attempts');
  const fetchImpl = options.fetchImpl ?? fetch;
  const delay = options.delay ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastStatus = null, lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchImpl(healthUrl, {
        method: 'GET', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
        headers: { 'user-agent': 'vaportown-deploy-verifier/1.0', accept: 'application/json' },
      });
      lastStatus = res.status;
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      if (res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
        throw new Error('Health response must have an application/json content type');
      }
      const metadata = validateDeploymentHealth(await res.json(), sourceSha);
      return { url: healthUrl, status: res.status, attempt, ...metadata };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    if (attempt < maxAttempts) await delay(2500);
  }
  throw new Error(`Health check failed for ${healthUrl} after ${maxAttempts} attempts (lastStatus=${lastStatus}, lastError=${lastError})`);
}
