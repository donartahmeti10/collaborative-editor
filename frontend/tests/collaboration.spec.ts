import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import WebSocket from 'ws';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';

const getText = (page: Page) => page.locator('.tiptap').evaluate((element) => {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.collaboration-carets__caret').forEach((caret) => caret.remove());
  return copy.textContent?.trim() || '';
});

const startServer = () => new Promise<ChildProcess>((resolve, reject) => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return reject(new Error('TEST_DATABASE_URL is required'));
  const database = new URL(url);
  if (!['127.0.0.1', 'localhost'].includes(database.hostname) ||
      !database.pathname.endsWith('_test')) return reject(new Error('Use an isolated test database'));

  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: path.resolve('..', 'backend'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const timeout = setTimeout(() => { server.kill(); reject(new Error('Backend did not start')); }, 15000);
  server.stdout.on('data', (chunk) => {
    if (chunk.toString().includes('API listening on')) {
      clearTimeout(timeout);
      resolve(server);
    }
  });
  server.stderr.on('data', (chunk) => console.error(chunk.toString()));
  server.once('error', (error) => { clearTimeout(timeout); reject(error); });
  server.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Backend exited: ' + code)); });
});

const stopServer = (server?: ChildProcess) => new Promise<void>((resolve) => {
  if (!server || server.exitCode !== null) return resolve();
  server.once('exit', () => resolve());
  server.kill();
});

class TestSocket extends WebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols, { origin: 'http://127.0.0.1:3000' });
  }
}

test('accounts, document access, collaboration and version history', async ({ browser }) => {
  let server: ChildProcess | undefined;
  const tag = randomUUID();
  const password = 'test-password-123';
  const email = (name: string) => name + '+' + tag + '@example.test';
  const api = await request.newContext({ baseURL: 'http://127.0.0.1:3002' });
  const providers: HocuspocusProvider[] = [];
  const docs: Y.Doc[] = [];
  const newUser = async (name: string) => {
    const response = await api.post('/api/register', { data: { name, email: email(name), password } });
    expect(response.status()).toBe(201);
    return (await response.json()) as { token: string; user: { id: string } };
  };
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  const login = async (page: Page, name: string) => {
    await page.getByLabel('Email', { exact: true }).fill(email(name));
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  };
  try {
    server = await startServer();
    const first = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const second = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const viewerContext = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const a = await first.newPage();
    const b = await second.newPage();
    const viewer = await viewerContext.newPage();

    await a.goto('/');
    await a.getByRole('button', { name: 'Create an account' }).click();
    await a.getByLabel('Name', { exact: true }).fill('Alice');
    await a.getByLabel('Email', { exact: true }).fill(email('Alice'));
    await a.getByLabel('Password', { exact: true }).fill(password);
    await a.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(a.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await a.getByLabel('Document name').fill('Team notes');
    await a.getByRole('button', { name: 'Create document' }).click();
    await expect(a.locator('.tiptap')).toBeVisible();
    const id = new URL(a.url()).searchParams.get('doc')!;
    expect(id).toBeTruthy();

    const ownerToken: string = await a.evaluate(() => JSON.parse(sessionStorage.getItem('editor-session') || '{}').token);
    const editor = await newUser('Bob');
    const reader = await newUser('Charlie');
    const outsider = await newUser('David');
    const badLogin = await api.post('/api/login', {
      data: { email: email('Bob'), password: 'wrong-password' },
    });
    expect(badLogin.status()).toBe(401);

    await a.getByRole('button', { name: 'Share / History' }).click();
    await a.getByLabel('Share email').fill(email('Bob'));
    await a.getByLabel('Role').selectOption('EDITOR');
    await a.getByRole('button', { name: 'Share', exact: true }).click();
    await expect(a.getByText('Access updated')).toBeVisible();
    const invite = await api.post('/api/documents/' + id + '/members', {
      headers: auth(ownerToken), data: { email: email('Charlie'), role: 'VIEWER' },
    });
    expect(invite.status()).toBe(204);
    expect((await api.get('/api/documents/' + id + '/history', { headers: auth(outsider.token) })).status()).toBe(403);
    expect((await api.post('/api/documents/' + id + '/members', {
      headers: auth(reader.token), data: { email: email('David'), role: 'EDITOR' },
    })).status()).toBe(403);

    await b.goto('/?doc=' + id);
    await login(b, 'Bob');
    await viewer.goto('/?doc=' + id);
    await login(viewer, 'Charlie');
    await expect(viewer.locator('.tiptap')).toHaveAttribute('contenteditable', 'false');
    await expect(a.locator('.tiptap')).toBeVisible();
    await expect(b.locator('.tiptap')).toBeVisible();

    await a.locator('.tiptap').click();
    await a.keyboard.type('Team notes');
    await expect.poll(() => getText(b)).toBe('Team notes');
    await expect.poll(() => getText(viewer)).toBe('Team notes');

    await a.keyboard.press('Control+a');
    await a.getByRole('button', { name: 'Bold', exact: true }).click();
    await expect(b.locator('.tiptap strong')).toContainText('Team notes');

    const readDoc = new Y.Doc();
    docs.push(readDoc);
    const readProvider = new HocuspocusProvider({
      url: 'ws://127.0.0.1:3001', name: id, token: reader.token,
      document: readDoc, WebSocketPolyfill: TestSocket,
    });
    providers.push(readProvider);
    await expect.poll(() => readProvider.authorizedScope).toBe('readonly');
    await expect.poll(() => readProvider.isSynced).toBe(true);
    const forged = new Y.XmlElement('paragraph');
    const forgedText = new Y.XmlText();
    forgedText.insert(0, 'UNAUTHORIZED EDIT');
    forged.insert(0, [forgedText]);
    readDoc.getXmlFragment('default').insert(0, [forged]);
    await a.waitForTimeout(800);
    expect(await getText(a)).toBe('Team notes');
    readProvider.destroy();

    let refused = false;
    const outsideDoc = new Y.Doc();
    docs.push(outsideDoc);
    const outsideProvider = new HocuspocusProvider({
      url: 'ws://127.0.0.1:3001', name: id, token: outsider.token,
      document: outsideDoc, WebSocketPolyfill: TestSocket,
      onAuthenticationFailed: () => { refused = true; },
    });
    providers.push(outsideProvider);
    await expect.poll(() => refused).toBe(true);
    outsideProvider.destroy();

    const other = await api.post('/api/documents', {
      headers: auth(editor.token), data: { title: 'Different document' },
    });
    const otherId = (await other.json()).id;
    expect(other.status()).toBe(201);
    expect((await api.get('/api/documents/' + otherId + '/history', { headers: auth(ownerToken) })).status()).toBe(403);

    const savedText = async () => {
      const response = await api.get('/api/documents/' + id + '/history', { headers: auth(ownerToken) });
      if (!response.ok()) return '';
      const versions = await response.json() as { id: string }[];
      if (!versions.length) return '';
      const version = await api.get('/api/documents/' + id + '/history/' + versions[0].id, {
        headers: auth(ownerToken),
      });
      return (await version.json()).text || '';
    };

    await expect.poll(savedText).toContain('Team notes');
    await stopServer(server);
    await expect(a.getByText('Offline · changes kept in this tab')).toBeVisible();
    await expect(b.getByText('Offline · changes kept in this tab')).toBeVisible();
    await a.locator('.tiptap').click();
    await a.keyboard.press('End');
    await a.keyboard.type(' ALPHA');
    await b.locator('.tiptap').click();
    await b.keyboard.press('End');
    await b.keyboard.type(' BETA');

    server = await startServer();
    await expect.poll(() => getText(a), { timeout: 15000 }).toContain('BETA');
    await expect.poll(() => getText(b), { timeout: 15000 }).toContain('ALPHA');
    const merged = await getText(a);
    expect(merged).toContain('ALPHA');
    expect(merged).toContain('BETA');
    await expect.poll(() => getText(b)).toBe(merged);
    await expect.poll(savedText).toContain('ALPHA');
    await expect.poll(savedText).toContain('BETA');

    await first.close();
    await second.close();
    await viewerContext.close();
    await stopServer(server);
    server = await startServer();

    const restored = await browser.newPage({ baseURL: 'http://127.0.0.1:3000' });
    await restored.goto('/?doc=' + id);
    await login(restored, 'Bob');
    await expect.poll(() => getText(restored)).toBe(merged);
    await expect(restored.locator('.tiptap strong')).toContainText('Team notes');

    const downgrade = await api.post('/api/documents/' + id + '/members', {
      headers: auth(ownerToken), data: { email: email('Bob'), role: 'VIEWER' },
    });
    expect(downgrade.status()).toBe(204);
    await expect(restored.locator('.tiptap')).toHaveAttribute('contenteditable', 'false', { timeout: 15000 });
    await expect(restored.getByText('VIEWER', { exact: true })).toBeVisible();
    const upgrade = await api.post('/api/documents/' + id + '/members', {
      headers: auth(ownerToken), data: { email: email('Bob'), role: 'EDITOR' },
    });
    expect(upgrade.status()).toBe(204);
    await expect(restored.locator('.tiptap')).toHaveAttribute('contenteditable', 'true', { timeout: 15000 });
    await expect(restored.getByText('EDITOR', { exact: true })).toBeVisible();
    const remove = await api.delete('/api/documents/' + id + '/members/' + editor.user.id, {
      headers: auth(ownerToken),
    });
    expect(remove.status()).toBe(204);
    await expect(restored.getByText('Document not found or access not granted.')).toBeVisible();
    expect((await api.get('/api/documents/' + id + '/history', { headers: auth(editor.token) })).status()).toBe(403);
    const loggedOut = await api.post('/api/logout', { headers: auth(outsider.token) });
    expect(loggedOut.status()).toBe(204);
    expect((await api.get('/api/me', { headers: auth(outsider.token) })).status()).toBe(401);
    await restored.close();
  } finally {
    providers.forEach((provider) => provider.destroy());
    docs.forEach((document) => document.destroy());
    await api.dispose();
    await stopServer(server);
  }
});
