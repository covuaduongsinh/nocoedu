import { describe, expect, it, vi } from 'vitest';

import { checkExercise, planExerciseCsv } from '../../server/edu/bai-tap-co.js';
import {
  adminSession,
  jsonHeaders,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D3-05a: the chess exercise library. A coach's exercise is private until shared; only its author edits it; a position
// and its solution are checked by the rules before anything is written.

const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
const LICHESS = {
  fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
  nuocMoDau: 'f2g3',
  loiGiai: 'e6e7 b2b1 b3c1 b1c1 h6c1',
};

describe('the rules of an exercise', () => {
  it('stores the canonical FEN and the solution as UCI separated by one space', () => {
    expect(
      checkExercise({ fen: '6k1/5ppp/8/8/8/8/8/R5K1', loiGiai: ' A1A8 ' }),
    ).toMatchObject({ ok: true, fen: MATE, loiGiai: 'a1a8', sans: ['Ra8#'] });
    expect(checkExercise(LICHESS)).toMatchObject({
      ok: true,
      player: 'white',
    });
  });

  it('names the field that breaks the rules', () => {
    expect(checkExercise({ fen: 'x', loiGiai: 'a1a8' })).toMatchObject({
      ok: false,
      reason: 'EDU_INVALID_FEN',
      field: 'fen',
    });
    expect(checkExercise({ ...LICHESS, nuocMoDau: 'a1a2' })).toMatchObject({
      reason: 'EDU_INVALID_SETUP_MOVE',
    });
    expect(
      checkExercise({ ...LICHESS, loiGiai: 'e6e7 b2b1 h1h8' }),
    ).toMatchObject({ reason: 'EDU_INVALID_SOLUTION', index: 2 });
    expect(checkExercise({ fen: MATE, loiGiai: 'a1' })).toMatchObject({
      reason: 'EDU_INVALID_SOLUTION',
      index: 0,
    });
  });

  it('plans a CSV import with line numbers and reason codes only', () => {
    const skills = new Map([['KN-1', 7]]);
    const plan = planExerciseCsv(
      [
        'ten,fen,nuocMoDau,loiGiai,maKyNang,doKho',
        `Bài 1,${MATE},,a1a8,KN-1,400`,
        `Bài 2,${MATE},,a1a7,,`,
        `Bài 3,${MATE},,a1a8,KN-X,`,
        `,${MATE},,a1a8,,`,
        '',
      ].join('\n'),
      skills,
    );
    expect(plan.report).toEqual({
      rows: 4,
      problems: [
        { line: 4, code: 'UNKNOWN_SKILL' },
        { line: 5, code: 'MISSING_FIELD' },
      ],
      moi: 2,
      written: 0,
    });
    expect(plan.rows[0]).toMatchObject({ kyNangId: 7, doKho: 400 });
    expect(planExerciseCsv('ten,fen\nx,y', skills).report.problems).toEqual([
      { line: 1, code: 'MISSING_COLUMN' },
    ]);
  });
});

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;
const reasonOf = async (response: Response): Promise<string | undefined> =>
  ((await response.json()) as { error?: { reason?: string } }).error?.reason;

test('a coach’s exercise is private until shared and only its author edits it', async ({
  testApp,
  connection,
  request,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'btc-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'btc-hlv-b', 'edu_hlv');
  const manager = await userWithRole(
    testApp,
    admin,
    'btc-ql',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(
    testApp,
    admin,
    'btc-kt',
    'edu_ke_toan',
  );
  await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: manager.id,
  });

  const created = await post(hlvA.session, '/baiTapCo/luu', {
    ten: '  Chiếu hết   hàng cuối ',
    fen: '6k1/5ppp/8/8/8/8/8/R5K1',
    loiGiai: ['a1a8'],
  });
  expect(created.status).toBe(200);
  const id = (await dataOf(created)).id as number;

  // The rules are checked before anything is written.
  const illegal = await post(hlvA.session, '/baiTapCo/luu', {
    ten: 'Sai luật',
    fen: MATE,
    loiGiai: 'a1h8',
  });
  expect(illegal.status).toBe(400);
  expect(await reasonOf(illegal)).toBe('EDU_INVALID_SOLUTION');
  const badFen = await post(hlvA.session, '/baiTapCo/luu', {
    ten: 'Sai thế cờ',
    fen: '8/8/8/8/8/8/8/8 w - - 0 1',
    loiGiai: 'a1a8',
  });
  expect(badFen.status).toBe(400);
  expect(await reasonOf(badFen)).toBe('EDU_INVALID_FEN');

  // The author sees it, replayed; nobody else does.
  const mine = await dataOf(
    await post(hlvA.session, '/baiTapCo/chiTiet', { id }),
  );
  expect(mine).toMatchObject({
    ten: 'Chiếu hết hàng cuối',
    fen: MATE,
    loiGiai: 'a1a8',
    chiaSe: false,
    coTheSua: true,
    startFen: MATE,
    nguoiGiai: 'white',
    nuocSan: ['Ra8#'],
  });
  expect((await post(hlvB.session, '/baiTapCo/chiTiet', { id })).status).toBe(
    404,
  );
  expect(
    (await dataOf(await post(hlvB.session, '/baiTapCo/danhSach', {}))).tong,
  ).toBe(0);
  const edit = { id, ten: 'Đổi tên', fen: MATE, loiGiai: 'a1a8' };
  expect((await post(hlvB.session, '/baiTapCo/luu', edit)).status).toBe(404);

  // Shared: everybody with the library sees it; still only the author edits.
  expect(
    (
      await post(hlvA.session, '/baiTapCo/luu', {
        ...edit,
        ten: 'Chiếu hết hàng cuối',
        chiaSe: true,
      })
    ).status,
  ).toBe(200);
  const seen = await dataOf(await post(hlvB.session, '/baiTapCo/danhSach', {}));
  expect(seen.tong).toBe(1);
  expect(seen.baiTap[0]).toMatchObject({ id, coTheSua: false });
  const notMine = await post(hlvB.session, '/baiTapCo/luu', edit);
  expect(notMine.status).toBe(403);
  expect(await reasonOf(notMine)).toBe('EDU_NOT_AUTHOR');
  expect(
    (await dataOf(await post(manager.session, '/baiTapCo/danhSach', {}))).tong,
  ).toBe(1);

  // Hidden by its author: gone for everybody else, still listed for the author among the hidden ones.
  await post(hlvA.session, '/baiTapCo/luu', {
    ...edit,
    ten: 'Chiếu hết hàng cuối',
    chiaSe: true,
    trangThai: 'an',
  });
  expect((await post(hlvB.session, '/baiTapCo/chiTiet', { id })).status).toBe(
    404,
  );
  expect(
    (await dataOf(await post(hlvA.session, '/baiTapCo/danhSach', { an: true })))
      .tong,
  ).toBe(1);

  // Without the library: the accountant is refused; without a session, 401.
  expect(
    (await post(accountant.session, '/baiTapCo/danhSach', {})).status,
  ).toBe(403);
  expect(
    (await post(accountant.session, '/boBaiTap/danhSach', {})).status,
  ).toBe(403);
  const anonymous = await request('/baiTapCo/danhSach', {
    method: 'POST',
    headers: jsonHeaders(),
    body: '{}',
  });
  expect(anonymous.status).toBe(401);
});

test('a set shows its author’s exercises and drops one its author no longer shares', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bbt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bbt-hlv-b', 'edu_hlv');
  const manager = await userWithRole(
    testApp,
    admin,
    'bbt-ql',
    'edu_quan_ly_co_so',
  );
  await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: manager.id,
  });
  const save = async (session: typeof hlvA.session, body: object) =>
    (await dataOf(await post(session, '/baiTapCo/luu', body))).id as number;
  const ownPrivate = await save(hlvA.session, {
    ten: 'Riêng của A',
    fen: MATE,
    loiGiai: 'a1a8',
  });
  const sharedByB = await save(hlvB.session, {
    ten: 'Của B, đã chia sẻ',
    ...LICHESS,
    chiaSe: true,
  });
  const privateOfB = await save(hlvB.session, {
    ten: 'Riêng của B',
    fen: MATE,
    loiGiai: 'a1a8',
  });

  // Another coach's private exercise cannot go into a set.
  const refused = await post(hlvA.session, '/boBaiTap/luu', {
    ten: 'Bộ thử',
    baiTapCoIds: [ownPrivate, privateOfB],
  });
  expect(refused.status).toBe(404);
  expect(await reasonOf(refused)).toBe('EDU_EXERCISE_NOT_FOUND');
  expect(
    (
      await post(hlvA.session, '/boBaiTap/luu', {
        ten: 'Bộ thử',
        baiTapCoIds: [ownPrivate, ownPrivate],
      })
    ).status,
  ).toBe(400);

  const created = await post(hlvA.session, '/boBaiTap/luu', {
    ten: 'Bộ chiếu hết',
    chiaSe: true,
    baiTapCoIds: [sharedByB, ownPrivate],
  });
  expect(created.status).toBe(200);
  const setId = (await dataOf(created)).id as number;

  // Shared: B sees it with both exercises, in order, the Lichess one starting after its setup move.
  const fromB = await dataOf(
    await post(hlvB.session, '/boBaiTap/chiTiet', { id: setId }),
  );
  expect(fromB).toMatchObject({ soBai: 2, anBot: 0, coTheSua: false });
  expect(fromB.baiTap.map((item: { id: number }) => item.id)).toEqual([
    sharedByB,
    ownPrivate,
  ]);
  expect(fromB.baiTap[0]).toMatchObject({
    nuocMoDau: 'f2g3',
    nguoiGiai: 'white',
    startFen: expect.stringMatching(/ w - - 0 25$/u) as unknown,
  });
  const list = await dataOf(await post(hlvB.session, '/boBaiTap/danhSach', {}));
  expect(list.boBaiTap[0]).toMatchObject({ id: setId, soBai: 2 });
  expect(
    (
      await post(hlvB.session, '/boBaiTap/luu', {
        id: setId,
        ten: 'Của B',
        baiTapCoIds: [],
      })
    ).status,
  ).toBe(403);

  // B stops sharing: the exercise drops out of A's set.
  await post(hlvB.session, '/baiTapCo/luu', {
    id: sharedByB,
    ten: 'Của B, đã chia sẻ',
    ...LICHESS,
    chiaSe: false,
  });
  const after = await dataOf(
    await post(hlvA.session, '/boBaiTap/chiTiet', { id: setId }),
  );
  expect(after).toMatchObject({ soBai: 1, anBot: 1 });

  // A private set of A is not B's to see.
  const privateSet = await dataOf(
    await post(hlvA.session, '/boBaiTap/luu', {
      ten: 'Bộ riêng',
      baiTapCoIds: [ownPrivate],
    }),
  );
  expect(
    (await post(hlvB.session, '/boBaiTap/chiTiet', { id: privateSet.id }))
      .status,
  ).toBe(404);
});

test('a CSV preview writes nothing and a confirmation writes every row or none', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'csv-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'csv-hlv-b', 'edu_hlv');
  const manager = await userWithRole(
    testApp,
    admin,
    'csv-ql',
    'edu_quan_ly_co_so',
  );
  await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: manager.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const count = async () =>
    (await q.selectFrom('eduBaiTapCo').select('id').execute()).length;

  const sample = await dataOf(
    await post(hlvA.session, '/baiTapCo/nhapCsv/mau', {}),
  );
  const preview = await post(hlvA.session, '/baiTapCo/nhapCsv/xemTruoc', {
    csv: sample.csv,
  });
  expect(preview.status).toBe(200);
  expect(await dataOf(preview)).toMatchObject({
    rows: 2,
    problems: [],
    moi: 2,
    written: 0,
  });
  expect(await count()).toBe(0);

  const broken = `${sample.csv}Sai,${MATE},,a1h8,,,,\r\n`;
  const refused = await post(hlvA.session, '/baiTapCo/nhapCsv/xacNhan', {
    csv: broken,
  });
  expect(refused.status).toBe(400);
  expect(await count()).toBe(0);

  const confirmed = await post(hlvA.session, '/baiTapCo/nhapCsv/xacNhan', {
    csv: sample.csv,
  });
  expect(confirmed.status).toBe(200);
  expect(await dataOf(confirmed)).toMatchObject({ written: 2 });
  expect(await count()).toBe(2);
  // Imported exercises are the importer's own and private.
  expect(
    (await dataOf(await post(hlvB.session, '/baiTapCo/danhSach', {}))).tong,
  ).toBe(0);
  const log = await q
    .selectFrom('eduNhapLarkNhatKy')
    .select(['trangThai', 'tongKet'])
    .execute();
  const text = JSON.stringify(log);
  expect(text).toContain('csv_bai_tap_co');
  expect(text).not.toContain('Chiếu hết');
});

test('a Lichess read asks one puzzle at a time, stops on 429 and writes nothing', async ({
  testApp,
  connection,
}) => {
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'li-hlv-a', 'edu_hlv');
  const manager = await userWithRole(
    testApp,
    admin,
    'li-ql',
    'edu_quan_ly_co_so',
  );
  const accountant = await userWithRole(testApp, admin, 'li-kt', 'edu_ke_toan');
  await seedSchool(connection as never, {
    hlvA: hlvA.id,
    managerA: manager.id,
  });
  const q = (connection as unknown as { query: any }).query;
  const count = async () =>
    (await q.selectFrom('eduBaiTapCo').select('id').execute()).length;

  // The Lichess answer of puzzle K69di (CC0), trimmed to what is read.
  const puzzle = {
    game: { id: 'VpVdGbna', pgn: 'd4 Nf6' },
    puzzle: {
      id: 'K69di',
      rating: 1830,
      solution: ['e1e7', 'f4f6', 'e7f6'],
      themes: ['mateIn2', 'endgame'],
      fen: '8/8/8/7p/5rpk/5p1r/5K2/4Q3 w - - 0 1',
    },
  };
  const asked: string[] = [];
  const original = globalThis.fetch;
  vi.stubGlobal(
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith('https://lichess.org/')) return original(input, init);
      const id = url.split('/').at(-1) ?? '';
      asked.push(id);
      // AAAAA answers the puzzle of another id.
      if (id === 'K69di' || id === 'AAAAA') return Response.json(puzzle);
      if (id === 'BBBBB') return new Response('', { status: 404 });
      return new Response('', { status: 429 });
    },
  );
  try {
    const read = await post(hlvA.session, '/baiTapCo/lichess', {
      ma: ['K69di', 'AAAAA', 'BBBBB', 'CCCCC', 'DDDDD'],
    });
    expect(read.status).toBe(200);
    const data = await dataOf(read);
    expect(data.baiTap).toEqual([
      expect.objectContaining({
        ma: 'K69di',
        fen: '8/8/8/7p/5rpk/5p1r/5K2/4Q3 w - - 0 1',
        loiGiai: 'e1e7 f4f6 e7f6',
        nguoiGiai: 'white',
        doKho: 1830,
        daCo: false,
      }),
    ]);
    expect(data.loi).toEqual([
      { ma: 'AAAAA', code: 'INVALID' },
      { ma: 'BBBBB', code: 'NOT_FOUND' },
      { ma: 'CCCCC', code: 'RATE_LIMITED' },
      { ma: 'DDDDD', code: 'RATE_LIMITED' },
    ]);
    expect(data.dungLai).toBe(true);
    // DDDDD was never asked: the 429 stopped the run.
    expect(asked).toEqual(['K69di', 'AAAAA', 'BBBBB', 'CCCCC']);
    expect(await count()).toBe(0);

    // Saved as the coach's own Lichess exercise; reading it again says so, and a second copy is refused.
    const exercise = {
      ten: 'Lichess K69di',
      fen: data.baiTap[0].fen,
      loiGiai: data.baiTap[0].loiGiai,
      nguon: 'lichess',
      nguonMa: 'K69di',
    };
    expect((await post(hlvA.session, '/baiTapCo/luu', exercise)).status).toBe(
      200,
    );
    const again = await dataOf(
      await post(hlvA.session, '/baiTapCo/lichess', { ma: ['K69di'] }),
    );
    expect(again.baiTap[0].daCo).toBe(true);
    expect((await post(hlvA.session, '/baiTapCo/luu', exercise)).status).toBe(
      409,
    );

    // Not an id, or not allowed to write the library: refused before anything is asked.
    const before = asked.length;
    const notAnId = await post(hlvA.session, '/baiTapCo/lichess', {
      ma: ['../admin'],
    });
    expect(notAnId.status).toBe(400);
    const refused = await post(accountant.session, '/baiTapCo/lichess', {
      ma: ['K69di'],
    });
    expect(refused.status).toBe(403);
    expect(asked.length).toBe(before);
  } finally {
    vi.unstubAllGlobals();
  }
});
