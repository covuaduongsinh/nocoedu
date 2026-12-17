import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const script = path.resolve('tools/mausbot-nocoedu/nocoedu.mjs');
let status = 200;
let tasks: { id: number; noiDung: string }[] = [];
const server = createServer((_request, response) => {
  response.writeHead(status, { 'content-type': 'application/json' });
  const answer = { ok: true, tong: tasks.length, viec: tasks };
  response.end(
    JSON.stringify({
      result: { content: [{ text: JSON.stringify(answer) }] },
    }),
  );
});

let dir = '';
let env: Record<string, string> = {};
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  dir = await mkdtemp(path.join(tmpdir(), 'mausbot-'));
  await writeFile(path.join(dir, 'key'), 'khoa-gia\n', { mode: 0o600 });
  env = {
    NOCOEDU_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/main/api`,
    NOCOEDU_KEY_FILE: path.join(dir, 'key'),
    NOCOEDU_STATE_FILE: path.join(dir, 'state.json'),
  };
});
afterAll(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

const run = async (args: string[] = [], more: Record<string, string> = {}) =>
  (
    await promisify(execFile)(process.execPath, [script, ...args], {
      env: { ...env, ...more },
    })
  ).stdout;

describe('the MausBot side of the NocoEdu link', () => {
  it('is silent without tasks, tells a task once, and again after four hours unless handled', async () => {
    expect(await run()).toBe('');
    tasks = [{ id: 7, noiDung: 'Việc thử' }];
    expect(await run()).toContain('Việc thử');
    expect(await run()).toBe('');
    const age = async () => {
      const state = JSON.parse(
        await readFile(env.NOCOEDU_STATE_FILE!, 'utf8'),
      ) as {
        told: Record<string, number>;
      };
      state.told['7'] = 0;
      await writeFile(env.NOCOEDU_STATE_FILE!, JSON.stringify(state));
    };
    await age();
    expect(await run()).toContain('Việc thử');
    await run(['da-xu-ly', '7']);
    await age();
    expect(await run()).toBe('');
  });

  it('reports on the second failed round in a row, without the key, and starts over after a good one', async () => {
    status = 401;
    expect(await run()).toBe('');
    const report = await run();
    expect(report).toContain('2 lượt liên tiếp (HTTP 401)');
    expect(report).not.toContain('khoa-gia');
    expect(await run()).toBe('');
    status = 200;
    tasks = [];
    await run();
    status = 503;
    expect(await run()).toBe('');
    status = 200;
  });

  it('warns ten days before the key expires and calls no other host', async () => {
    const soon = new Date(Date.now() + 5 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    expect(await run([], { NOCOEDU_KEY_EXPIRES: soon })).toContain('thay khóa');
    await expect(
      run(['goi', 'edu_bot_viec'], { NOCOEDU_URL: 'https://example.com/api' }),
    ).rejects.toThrow(/được phép/u);
  });
});
