// Small helpers shared by the scripts. Needs Node 20 or later and nothing else.
export const BASE = process.env.BASE_URL ?? 'http://localhost:8080';

export async function call(method, path, { token, body, raw = false, headers = {} } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      ...(body && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const json = response.headers.get('content-type')?.includes('json');
  return { status: response.status, data: text && json ? JSON.parse(text) : null, headers: response.headers };
}

export async function ok(method, path, options) {
  const result = await call(method, path, options);
  if (result.status >= 300) {
    throw new Error(`${method} ${path} answered ${result.status}: ${JSON.stringify(result.data)}`);
  }
  return result.data;
}

/** Repeats a check until it returns something, because messages take a moment. */
export async function until(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for: ${what}`);
}

export const adminLogin = () => {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD, for example: node --env-file=.env scripts/seed.mjs');
  return ok('POST', '/api/auth/login', { body: { email, password } });
};
