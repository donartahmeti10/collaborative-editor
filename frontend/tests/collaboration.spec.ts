import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import * as Y from 'yjs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const getText = (page: Page) => page.locator('.tiptap').evaluate((element) => {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.collaboration-carets__caret').forEach((caret) => caret.remove());
  return copy.textContent?.trim() || '';
});

const savedText = async (directory: string) => {
  const document = new Y.Doc();
  try {
    const data = await readFile(path.join(directory, 'team-notes.bin'));
    Y.applyUpdate(document, data);
    return document.getXmlFragment('default').toString();
  } catch {
    return '';
  } finally {
    document.destroy();
  }
};

const startServer = (directory: string) => new Promise<ChildProcess>((resolve, reject) => {
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: path.resolve('..', 'backend'),
    env: { ...process.env, EDITOR_DATA_DIR: directory },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const timeout = setTimeout(() => { server.kill(); reject(new Error('Backend did not start')); }, 10000);
  server.stdout.on('data', (chunk) => {
    if (chunk.toString().includes('listening on')) {
      clearTimeout(timeout);
      resolve(server);
    }
  });
  server.once('error', (error) => { clearTimeout(timeout); reject(error); });
  server.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Backend exited: ' + code)); });
});

const stopServer = (server?: ChildProcess) => new Promise<void>((resolve) => {
  if (!server || server.exitCode !== null) return resolve();
  server.once('exit', () => resolve());
  server.kill();
});

test('editing, formatting, rooms, offline merge and persistence', async ({ browser }) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'editor-e2e-'));
  let server: ChildProcess | undefined;
  try {
    server = await startServer(directory);
    const first = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const second = await browser.newContext({ baseURL: 'http://127.0.0.1:3000' });
    const a = await first.newPage();
    const b = await second.newPage();
    const url = '/?doc=team-notes';

    await a.goto(url);
    await b.goto(url);
    await expect(a.locator('.tiptap')).toBeVisible();
    await expect(b.getByText('2 editing')).toBeVisible();

    await a.getByLabel('Your name').fill('Alice');
    await b.getByLabel('Your name').fill('Bob');
    await a.locator('.tiptap').click();
    await a.keyboard.type('Team notes');
    await expect.poll(() => getText(b)).toBe('Team notes');

    await a.keyboard.press('Control+a');
    await a.getByRole('button', { name: 'Bold', exact: true }).click();
    await expect(b.locator('.tiptap strong')).toContainText('Team notes');

    const late = await browser.newPage({ baseURL: 'http://127.0.0.1:3000' });
    await late.goto(url);
    await expect.poll(() => getText(late)).toBe('Team notes');
    await late.close();

    const other = await browser.newPage({ baseURL: 'http://127.0.0.1:3000' });
    await other.goto('/?doc=other-room');
    await expect.poll(() => getText(other)).toBe('');
    await other.locator('.tiptap').click();
    await other.keyboard.type('Different document');
    await expect.poll(() => getText(a)).toBe('Team notes');
    await other.close();


    await expect.poll(() => savedText(directory)).toContain('Team notes');
    await stopServer(server);
    await expect(a.getByText('Offline · changes kept in this tab')).toBeVisible();
    await expect(b.getByText('Offline · changes kept in this tab')).toBeVisible();
    await a.locator('.tiptap').click();
    await a.keyboard.press('End');
    await a.keyboard.type(' ALPHA');
    await b.locator('.tiptap').click();
    await b.keyboard.press('End');
    await b.keyboard.type(' BETA');

    server = await startServer(directory);
    await expect.poll(() => getText(a), { timeout: 15000 }).toContain('BETA');
    await expect.poll(() => getText(b), { timeout: 15000 }).toContain('ALPHA');
    const merged = await getText(a);
    expect(merged).toContain('ALPHA');
    expect(merged).toContain('BETA');
    await expect.poll(() => getText(b)).toBe(merged);
    await expect(a.getByText('Synced', { exact: true })).toBeVisible();
    await expect.poll(() => savedText(directory)).toContain('ALPHA');
    await expect.poll(() => savedText(directory)).toContain('BETA');

    await first.close();
    await second.close();
    await stopServer(server);
    server = await startServer(directory);

    const restored = await browser.newPage({ baseURL: 'http://127.0.0.1:3000' });
    await restored.goto(url);
    await expect.poll(() => getText(restored)).toBe(merged);
    await expect(restored.locator('.tiptap strong')).toContainText('Team notes');
    await restored.close();
  } finally {
    await stopServer(server);
    await rm(directory, { recursive: true, force: true });
  }
});
