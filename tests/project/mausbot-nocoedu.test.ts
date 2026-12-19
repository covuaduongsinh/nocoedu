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
let silent = false;
let echo: string | undefined;
// Pages like the real tool: 20 tasks unless asked, 50 at most, `tong` counts them all.
const server = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => (body += String(chunk)));
  request.on('end', () => {
    if (silent) return;
    const { params } = JSON.parse(body) as {
      params: { arguments: { limit?: number } };
    };
    const limit = Math.min(params.arguments.limit ?? 20, 50);
    const viec = tasks.slice(0, limit);
    const answer = { ok: true, tong: tasks.length, viec, echo };
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({
        result: { content: [{ text: JSON.stringify(answer) }] },
      }),
    );
  });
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

  const many = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: 100 + i,
      noiDung: `Việc số ${i + 1}.`,
    }));
  const fresh = () => ({
    NOCOEDU_STATE_FILE: path.join(dir, `state-${Math.random()}.json`),
  });

  it('reports the twenty-first task too', async () => {
    tasks = many(21);
    const report = await run([], fresh());
    expect(report).toContain('Việc số 21.');
    expect(report).not.toContain('chưa hiện');
  });

  it('says so when the list reaches the most the tool returns, not on every round', async () => {
    tasks = many(60);
    const state = fresh();
    const report = await run([], state);
    expect(report).toContain('Việc số 50.');
    expect(report).toContain('có thể còn việc chưa hiện');
    expect(report).toContain('tổng 60');
    expect(await run([], state)).toBe('');
  });

  // Everything a run leaves behind, whether it succeeds or not.
  const everything = async (args: string[], more: Record<string, string>) => {
    try {
      return { failed: false, text: await run(args, more) };
    } catch (error) {
      const { stdout, stderr } = error as { stdout: string; stderr: string };
      return { failed: true, text: stdout + stderr };
    }
  };
  /** A call by hand, then two scheduled rounds (the second one reports), and the state they leave. */
  const allOutput = async (more: Record<string, string>) => {
    const state = fresh();
    const goi = await everything(['goi', 'edu_bot_viec'], {
      ...state,
      ...more,
    });
    const first = await everything([], { ...state, ...more });
    const second = await everything([], { ...state, ...more });
    const saved = await readFile(state.NOCOEDU_STATE_FILE, 'utf8');
    return {
      goi,
      report: second.text,
      all: goi.text + first.text + second.text + saved,
    };
  };

  it.each([
    ['two lines', 'SECRETPARTONE\nSECRETPARTTWO\n'],
    ['odd characters', 'SECRETPARTONE é\u0001 SECRETPARTTWO\n'],
    ['an empty file', ''],
  ])('never shows a broken key file: %s', async (_, content) => {
    const file = path.join(dir, 'broken-key');
    await writeFile(file, content, { mode: 0o600 });
    const { goi, report, all } = await allOutput({ NOCOEDU_KEY_FILE: file });
    expect(all).not.toContain('SECRETPART');
    expect(goi.failed).toBe(true);
    expect(goi.text).toContain('Tệp khóa không hợp lệ');
    expect(report).toContain('(Tệp khóa không hợp lệ)');
  });

  it.each([
    [
      'a missing key file',
      { NOCOEDU_KEY_FILE: '/khong/co/tep' },
      'Không đọc được tệp khóa (NOCOEDU_KEY_FILE)',
    ],
    [
      'no key file named',
      { NOCOEDU_KEY_FILE: '' },
      'Thiếu biến NOCOEDU_KEY_FILE',
    ],
    ['no address', { NOCOEDU_URL: '' }, 'Thiếu biến NOCOEDU_URL'],
    [
      'a wrong address',
      { NOCOEDU_URL: 'sai-dia-chi' },
      'NOCOEDU_URL không phải địa chỉ hợp lệ',
    ],
  ])('names the cause of %s', async (_, more, cause) => {
    const { goi, report, all } = await allOutput(more);
    expect(goi.text).toContain(cause);
    expect(report).toContain(`(${cause})`);
    expect(all).not.toContain('khoa-gia');
  });

  it('does not echo arguments that are not JSON', async () => {
    const { text } = await everything(
      ['goi', 'edu_bot_viec', '{SECRETPART'],
      {},
    );
    expect(text).toContain('Tham số phải là JSON');
    expect(text).not.toContain('SECRETPART');
  });

  it('names a timeout, not its number', async () => {
    silent = true;
    try {
      const { goi, report } = await allOutput({ NOCOEDU_TIMEOUT_MS: '300' });
      expect(goi.text).toContain('Lỗi: TimeoutError');
      expect(report).toContain('(TimeoutError)');
    } finally {
      silent = false;
    }
  });

  it('hides the key when an answer to a call by hand repeats it', async () => {
    echo = 'khoa la khoa-gia, lap lai khoa-gia';
    try {
      const text = await run(['goi', 'edu_bot_viec']);
      expect(text).not.toContain('khoa-gia');
      expect(text).toContain('khoa la ***, lap lai ***');
    } finally {
      echo = undefined;
    }
  });

  it.each([
    ['cut off', '{"handled":['],
    ['empty object', '{}'],
    ['null', 'null'],
  ])(
    'tells COS about a broken state file and keeps it: %s',
    async (_, content) => {
      const state = fresh();
      await writeFile(state.NOCOEDU_STATE_FILE, content);
      const report = await run([], state);
      expect(report).toContain('Báo COS: tệp trạng thái');
      const marked = await everything(['da-xu-ly', '7'], state);
      expect(marked.failed).toBe(true);
      expect(marked.text).toContain('Báo COS: tệp trạng thái');
      expect(await readFile(state.NOCOEDU_STATE_FILE, 'utf8')).toBe(content);
    },
  );

  it('tells COS when the state file cannot be read', async () => {
    const report = await run([], { NOCOEDU_STATE_FILE: dir });
    expect(report).toContain('Báo COS: tệp trạng thái');
  });
});
