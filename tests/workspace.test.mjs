import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import puppeteer from 'puppeteer-core';
import { build } from 'vite';

// No requests leave this browser. Both accounts and the manuscript are synthetic.
test('signing out destroys the previous research workspace', async (t) => {
  const base = 'http://127.0.0.1:56666';
  const out = await mkdtemp(path.join(tmpdir(), 'delve-browser-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  await build({ logLevel: 'error', envFile: false, build: { outDir: out },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(base),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('mock'),
      'import.meta.env.VITE_API_BASE': JSON.stringify(base),
    }
  });
  const browser = await puppeteer.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.setRequestInterception(true);
  const session = { session_id: 'A', topic: 'Private topic A', status: 'complete', updated_at: new Date().toISOString() };
  let owner = 'first';
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
  page.on('request', async request => {
    const url = new URL(request.url());
    if (url.origin !== base) return request.abort();
    const route = url.pathname;
    if (route === '/' || route.startsWith('/assets/')) {
      const file = path.join(out, route === '/' ? 'index.html' : route);
      return request.respond({ contentType: types[path.extname(file)] || 'application/octet-stream', body: await readFile(file) });
    }
    let data = {};
    let status = 200;
    if (route.endsWith('/token')) data = {
      access_token: 'mock-' + owner, refresh_token: 'mock', token_type: 'bearer', expires_in: 3600,
      user: { id: owner, email: owner + '@example.com', app_metadata: {}, user_metadata: {} }
    };
    if (route.endsWith('/sessions/list')) data = { sessions: owner === 'first' ? [session] : [] };
    if (route.endsWith('/documents')) data = { documents: [] };
    if (route.startsWith('/research/A/')) {
      if (owner === 'second') status = 403;
      else data = { ...session, paper: '# Manuscript\n\nConfidential finding', bibliography: [], gaps: [], debate_log: [] };
    }
    return request.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });
  const click = async text => {
    const button = await page.waitForFunction(label =>
      [...document.querySelectorAll('button')].find(el => el.innerText.includes(label)), {}, text);
    await button.asElement().click();
  };
  const signIn = async () => {
    await click('Sign In to Workspace');
    await page.waitForSelector('#email-input');
    await page.type('#email-input', owner + '@example.com');
    await page.type('input[type=password]', 'synthetic');
    await page.click('form button[type=submit]');
  };
  await page.goto(base);
  await signIn();
  await page.waitForSelector('aside nav button');
  await page.focus('aside nav button');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.body.innerText.includes('Confidential finding'));
  await click('Sign out');
  owner = 'second';
  await signIn();
  await page.waitForFunction(() => document.body.innerText.includes('No previous research'));
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Private topic A|Confidential finding/);
});
