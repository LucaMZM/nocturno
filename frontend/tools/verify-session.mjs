import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch();
const context = await browser.newContext({ baseURL: 'http://localhost:4200' });
try {
  const page = await context.newPage();
  await page.goto('/auth/login');
  await page.locator('input[formcontrolname="email"]').fill('user@nocturno.test');
  await page.locator('input[formcontrolname="password"]').fill('UserDemo!2026');
  const consent = page.getByRole('button', { name: 'Recordar mi elección', exact: true });
  if (await consent.isVisible()) await consent.click();
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(url => !url.pathname.startsWith('/auth/login'));
  assert.equal((await context.request.get('/api/profile/me')).status(), 200);
  await page.goto('/dashboard');
  await page.waitForURL(url => url.pathname === '/error/403');
  const cookies = (await context.cookies()).filter(cookie => cookie.httpOnly);
  assert(cookies.length > 0);
  const oldCookie = cookies.map(cookie => cookie.name + '=' + cookie.value).join('; ');
  const logout = await context.request.post('/api/auth/logout', {
    headers: { 'x-nocturno-csrf': '1' },
  });
  assert.equal(logout.status(), 204);
  const replay = await fetch('http://localhost:4200/api/profile/me', {
    headers: { cookie: oldCookie },
  });
  assert.equal(replay.status, 401);
  assert.equal((await context.request.get('/api/profile/me')).status(), 401);
  console.log('Browser login, role boundary, logout and copied-cookie rejection passed.');
} finally {
  await browser.close();
}
