import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  LINK_KEEP_DAYS,
  WORK_KEEP_DAYS,
  purgeOldHomework,
} from '../../server/edu/btvn-don.js';
import {
  MAX_TRIES,
  MAX_WRONG_PER_STEP,
  TOKEN_PATTERN,
  commonWrongMoves,
  freezeExercise,
  hashToken,
  judgeStudentMove,
  newToken,
  publicExercise,
  readFrozen,
} from '../../server/edu/btvn.js';
import { resetHomeworkLimits } from '../../server/routes/edu-btvn-cong-khai.js';
import {
  adminSession,
  post,
  seedSchool,
  test,
  userWithRole,
} from '../helpers/edu.js';

// D3-06: homework by link, graded on the server. The routes exist only with the switch on; this file turns it on before
// the application starts (`edu-btvn-tat.test.ts` covers the switch off). Every name is made up.
process.env.EDU_BTVN_PUBLIC_PAGE = '1';
afterAll(() => {
  delete process.env.EDU_BTVN_PUBLIC_PAGE;
});

/** From the sample of the library: White's three moves win the queen with a double check. */
const COMBO = {
  ten: 'Bắt hậu bằng chiếu đôi',
  fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
  nuocMoDau: 'f2g3',
  loiGiai: 'e6e7 b2b1 b3c1 b1c1 h6c1',
};
const MATE = {
  ten: 'Chiếu hết hàng cuối',
  fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
  nuocMoDau: null,
  loiGiai: 'a1a8',
};
const SOLUTION_MOVES = ['e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1', 'a1a8'];

describe('the rules of homework by link', () => {
  const combo = freezeExercise({ ...COMBO, goiY: null })!;

  it('makes unguessable tokens and stores only their hash', () => {
    const token = newToken();
    expect(token).toMatch(TOKEN_PATTERN);
    expect(newToken()).not.toBe(token);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/u);
    expect(hashToken(token)).not.toContain(token);
  });

  it('shows a student the position and the progress, never a move of the solution', () => {
    const shown = JSON.stringify(publicExercise(combo, 0, undefined));
    for (const move of SOLUTION_MOVES) expect(shown).not.toContain(move);
    expect(publicExercise(combo, 0, undefined)).toMatchObject({
      nguoiGiai: 'white',
      soNuocCanTim: 3,
      buoc: 0,
      nuocMoDau: 'f2g3',
    });
  });

  it('refuses a jump ahead, a finished exercise and a flood of moves; keeps every move tried', () => {
    const start = {
      trangThai: 'dang_lam' as const,
      buoc: 0,
      soLanSai: 0,
      soLanThu: 0,
      fen: 'x',
      nuocThu: [],
    };
    expect(judgeStudentMove(combo, start, { buoc: 1, nuoc: 'b3c1' })).toEqual({
      kind: 'step',
      buoc: 0,
    });
    expect(
      judgeStudentMove(
        combo,
        { ...start, trangThai: 'dung' },
        { buoc: 0, nuoc: 'e6e7' },
      ),
    ).toEqual({ kind: 'closed' });
    expect(
      judgeStudentMove(
        combo,
        {
          ...start,
          nuocThu: Array.from({ length: MAX_TRIES }, () => [0, 'h6h7', 0]),
        },
        { buoc: 0, nuoc: 'e6e7' },
      ),
    ).toEqual({ kind: 'tooMany' });
    const wrong = judgeStudentMove(combo, start, { buoc: 0, nuoc: 'h6h7' });
    expect(wrong.kind === 'judged' && wrong.next).toMatchObject({
      buoc: 0,
      soLanSai: 1,
      soLanThu: 1,
      nuocThu: [[0, 'h6h7', 0]],
    });
    const right = judgeStudentMove(combo, start, { buoc: 0, nuoc: 'e6e7' });
    expect(right.kind === 'judged' && right.next).toMatchObject({
      trangThai: 'dang_lam',
      buoc: 1,
      soLanSai: 0,
      nuocThu: [[0, 'e6e7', 1]],
    });
  });

  it('closes an exercise as not solved after too many wrong moves at one step', () => {
    const at = (buoc: number, wrong: number) => ({
      trangThai: 'dang_lam' as const,
      buoc,
      soLanSai: wrong,
      soLanThu: wrong,
      fen: 'x',
      nuocThu: Array.from({ length: wrong }, (): [number, string, 0] => [
        0,
        'h6h7',
        0,
      ]),
    });
    const ninth = judgeStudentMove(combo, at(0, MAX_WRONG_PER_STEP - 2), {
      buoc: 0,
      nuoc: 'h6h7',
    });
    expect(ninth.kind === 'judged' && ninth.next.trangThai).toBe('dang_lam');
    const last = judgeStudentMove(combo, at(0, MAX_WRONG_PER_STEP - 1), {
      buoc: 0,
      nuoc: 'h6h7',
    });
    expect(last.kind === 'judged' && last.next).toMatchObject({
      trangThai: 'xem_loi_giai',
      buoc: 0,
      soLanSai: MAX_WRONG_PER_STEP,
    });
    // Wrong moves at an earlier step do not count against the next one.
    const nextStep = judgeStudentMove(
      combo,
      { ...at(0, MAX_WRONG_PER_STEP - 1), buoc: 1 },
      { buoc: 1, nuoc: 'h6h7' },
    );
    expect(nextStep.kind === 'judged' && nextStep.next.trangThai).toBe(
      'dang_lam',
    );
  });

  it('counts the common wrong moves of a class by students, then by times', () => {
    expect(
      commonWrongMoves(combo, [
        {
          hocVienId: 1,
          nuocThu: [
            [0, 'h6h7', 0],
            [0, 'h6h7', 0],
            [0, 'e6e7', 1],
          ],
        },
        {
          hocVienId: 2,
          nuocThu: [
            [0, 'h6h7', 0],
            [0, 'e6e8', 0],
          ],
        },
        { hocVienId: 3, nuocThu: [[0, 'e6e8', 0]] },
        { hocVienId: 4, nuocThu: [[0, 'e6e8', 0]] },
      ]),
    ).toEqual([
      // Not legal there (the black rook stands on e7): counted under its UCI text.
      { buoc: 0, uci: 'e6e8', san: 'e6e8', soHocVien: 3, soLan: 3 },
      { buoc: 0, uci: 'h6h7', san: 'Qxh7+', soHocVien: 2, soLan: 3 },
    ]);
  });

  it('reads a damaged copy of the exercises as none', () => {
    expect(readFrozen('not json')).toEqual([]);
    expect(readFrozen(JSON.stringify([{ fen: 1 }]))).toEqual([]);
  });
});

const dataOf = async (response: Response): Promise<any> =>
  ((await response.json()) as { data: unknown }).data;
const errorOf = async (response: Response) =>
  ((await response.json()) as { error: { reason: string; message: string } })
    .error;

async function arrange(
  testApp: Parameters<typeof adminSession>[0],
  connection: unknown,
  options: { choXemLoiGiai?: boolean } = {},
) {
  resetHomeworkLimits();
  const admin = await adminSession(testApp);
  const hlvA = await userWithRole(testApp, admin, 'bt-hlv-a', 'edu_hlv');
  const hlvB = await userWithRole(testApp, admin, 'bt-hlv-b', 'edu_hlv');
  const managerA = await userWithRole(
    testApp,
    admin,
    'bt-ql-a',
    'edu_quan_ly_co_so',
  );
  const ids = await seedSchool(connection as never, {
    hlvA: hlvA.id,
    hlvB: hlvB.id,
    managerA: managerA.id,
  });
  const exerciseIds: number[] = [];
  for (const exercise of [COMBO, MATE]) {
    const saved = await post(hlvA.session, '/baiTapCo/luu', exercise);
    expect(saved.status).toBe(200);
    exerciseIds.push((await dataOf(saved)).id as number);
  }
  const set = await post(hlvA.session, '/boBaiTap/luu', {
    ten: 'Bộ BTVN Mẫu',
    baiTapCoIds: exerciseIds,
  });
  expect(set.status).toBe(200);
  const boBaiTapId = (await dataOf(set)).id as number;
  const made = await post(hlvA.session, '/btvn/tao', {
    ten: 'BTVN tuần Mẫu',
    boBaiTapId,
    lopId: ids.lopA,
    choXemLoiGiai: options.choXemLoiGiai ?? false,
  });
  expect(made.status).toBe(200);
  const btvnId = (await dataOf(made)).id as number;
  const links = await post(hlvA.session, '/btvn/taoLink', { id: btvnId });
  expect(links.status).toBe(200);
  expect(links.headers.get('cache-control')).toBe('no-store');
  const [link] = (await dataOf(links)).link as {
    hocVienId: number;
    token: string;
  }[];
  return { admin, hlvA, hlvB, managerA, ids, boBaiTapId, btvnId, link: link! };
}

const publicPost = (
  request: (path: string, init?: RequestInit) => Promise<Response>,
  path: string,
  body: object,
) =>
  request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  resetHomeworkLimits();
});

test('a child opens the link, is graded move by move on the server and sees no name and no answer', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, ids, btvnId, link } = await arrange(testApp, connection);
  expect(link.hocVienId).toBe(ids.hocVienA);
  // Only the hash is stored.
  const stored = await (connection as { query: any }).query
    .selectFrom('eduBtvnLink')
    .selectAll()
    .execute();
  expect(JSON.stringify(stored)).not.toContain(link.token);
  expect(stored[0].tokenHash).toBe(hashToken(link.token));

  const opened = await publicPost(request, '/btvnCongKhai/mo', {
    token: link.token,
  });
  expect(opened.status).toBe(200);
  expect(opened.headers.get('cache-control')).toBe('no-store');
  expect(opened.headers.get('x-robots-tag')).toBe('noindex');
  expect(opened.headers.get('referrer-policy')).toBe('no-referrer');
  const raw = await opened.text();
  for (const hidden of [
    ...SOLUTION_MOVES,
    'Học viên Mẫu A',
    'HS-A',
    'Lớp Mẫu A1',
    'Cơ sở Mẫu A',
  ])
    expect(raw).not.toContain(`"${hidden}`);
  expect(raw).not.toMatch(/hocVien|lopId|coSoId|hoTen/u);
  const view = (JSON.parse(raw) as { data: any }).data;
  expect(view.ten).toBe('BTVN tuần Mẫu');
  expect(view.baiTap).toHaveLength(2);
  expect(view.baiTap[0]).toMatchObject({ buoc: 0, soNuocCanTim: 3 });

  const move = (bai: number, buoc: number, nuoc: string) =>
    publicPost(request, '/btvnCongKhai/nuoc', {
      token: link.token,
      bai,
      buoc,
      nuoc,
    });
  // A jump ahead is refused and records nothing.
  const jump = await move(0, 1, 'b3c1');
  expect(jump.status).toBe(409);
  expect((await errorOf(jump)).reason).toBe('EDU_BTVN_STEP_MISMATCH');
  // A wrong move is recorded.
  const wrong = await move(0, 0, 'h6h7');
  expect(await dataOf(wrong)).toMatchObject({ ketQua: 'sai', soLanSai: 1 });
  // A right move answers the opponent's reply only now.
  const right = await dataOf(await move(0, 0, 'e6e7'));
  expect(right).toMatchObject({
    ketQua: 'dung',
    buoc: 1,
    xong: false,
    traLoi: { from: 'b2', to: 'b1' },
  });
  await move(0, 1, 'b3c1');
  expect(await dataOf(await move(0, 2, 'h6c1'))).toMatchObject({
    ketQua: 'dung',
    xong: true,
  });
  const done = await move(0, 3, 'a1a2');
  expect(done.status).toBe(400);
  expect((await errorOf(done)).reason).toBe('EDU_BTVN_EXERCISE_DONE');

  // Reopening resumes where the child stopped.
  const again = await dataOf(
    await publicPost(request, '/btvnCongKhai/mo', { token: link.token }),
  );
  expect(again.baiTap[0]).toMatchObject({ trangThai: 'dung', buoc: 3 });

  // Every move tried is kept, in order.
  const work = await (connection as { query: any }).query
    .selectFrom('eduBtvnLuotLam')
    .selectAll()
    .where('btvnId', '=', btvnId)
    .where('baiSo', '=', 0)
    .executeTakeFirstOrThrow();
  expect(JSON.parse(work.nuocThu)).toEqual([
    [0, 'h6h7', 0],
    [0, 'e6e7', 1],
    [1, 'b3c1', 1],
    [2, 'h6c1', 1],
  ]);

  // The coach sees the result and the common wrong move of the class, with the student's name.
  const detail = await dataOf(
    await post(hlvA.session, '/btvn/chiTiet', { id: btvnId }),
  );
  expect(detail.hocVien).toEqual([
    expect.objectContaining({
      hocVienId: ids.hocVienA,
      hoTen: 'Học viên Mẫu A',
      soDung: 1,
      soLanSai: 1,
      link: expect.objectContaining({ trangThai: 'hoat_dong' }),
    }),
  ]);
  expect(detail.baiTap[0].nuocSaiPhoBien).toEqual([
    { buoc: 0, uci: 'h6h7', san: 'Qxh7+', soHocVien: 1, soLan: 1 },
  ]);
  expect(detail.baiTap[0].nuocSan).toEqual([
    'Rxe7',
    'Qb1+',
    'Nc1',
    'Qxc1+',
    'Qxc1',
  ]);
});

test('two moves sent at once record one', async ({
  testApp,
  connection,
  request,
}) => {
  const { btvnId, link } = await arrange(testApp, connection);
  const send = () =>
    publicPost(request, '/btvnCongKhai/nuoc', {
      token: link.token,
      bai: 0,
      buoc: 0,
      nuoc: 'e6e7',
    });
  const answers = await Promise.all([send(), send()]);
  expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
  const work = await (connection as { query: any }).query
    .selectFrom('eduBtvnLuotLam')
    .selectAll()
    .where('btvnId', '=', btvnId)
    .where('baiSo', '=', 0)
    .executeTakeFirstOrThrow();
  expect(JSON.parse(work.nuocThu)).toEqual([[0, 'e6e7', 1]]);
  expect(Number(work.soLanThu)).toBe(1);
});

test('a wrong, expired or revoked link and a closed homework give the same 404', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, btvnId, ids, link } = await arrange(testApp, connection);
  const q = (connection as { query: any }).query;
  const open = (token: string) =>
    publicPost(request, '/btvnCongKhai/mo', { token });
  const answers: { status: number; reason: string; message: string }[] = [];
  const record = async (response: Response) => {
    const error = await errorOf(response);
    answers.push({
      status: response.status,
      reason: error.reason,
      message: error.message,
    });
  };

  await record(await open(newToken()));

  await q
    .updateTable('eduBtvnLink')
    .set({ hetHan: new Date(Date.now() - 1000) })
    .where('btvnId', '=', btvnId)
    .execute();
  await record(await open(link.token));

  // A new link revokes the one before; the old token then answers the same.
  const renewed = (
    await dataOf(
      await post(hlvA.session, '/btvn/taoLink', {
        id: btvnId,
        hocVienIds: [ids.hocVienA],
      }),
    )
  ).link[0].token as string;
  expect((await open(renewed)).status).toBe(200);
  expect(
    await dataOf(await post(hlvA.session, '/btvn/thuHoi', { id: btvnId })),
  ).toEqual({ soLink: 1 });
  await record(await open(renewed));

  const third = (
    await dataOf(await post(hlvA.session, '/btvn/taoLink', { id: btvnId }))
  ).link[0].token as string;
  expect((await open(third)).status).toBe(200);
  expect((await post(hlvA.session, '/btvn/dong', { id: btvnId })).status).toBe(
    200,
  );
  await record(await open(third));

  expect(answers).toHaveLength(4);
  for (const answer of answers)
    expect(answer).toEqual({
      status: 404,
      reason: 'EDU_BTVN_LINK_UNAVAILABLE',
      message: 'This link does not exist or is no longer available.',
    });
  // A closed homework makes no new link.
  expect(
    (await post(hlvA.session, '/btvn/taoLink', { id: btvnId })).status,
  ).toBe(400);
});

test('guessing links is limited, and a token never goes in an address', async ({
  testApp,
  connection,
  request,
}) => {
  await arrange(testApp, connection);
  const statuses: number[] = [];
  for (let i = 0; i < 21; i += 1)
    statuses.push(
      (await publicPost(request, '/btvnCongKhai/mo', { token: newToken() }))
        .status,
    );
  expect(statuses.slice(0, 20).every((status) => status === 404)).toBe(true);
  expect(statuses[20]).toBe(429);
  // A malformed token or an unknown field is refused before any lookup.
  expect(
    (await publicPost(request, '/btvnCongKhai/mo', { token: 'short' })).status,
  ).toBe(400);
  expect(
    (
      await publicPost(request, '/btvnCongKhai/mo', {
        token: newToken(),
        hocVienId: 1,
      })
    ).status,
  ).toBe(400);
  // The public paths take no token in the address.
  expect(
    (await request(`/btvnCongKhai/mo/${newToken()}`, { method: 'GET' })).status,
  ).toBe(404);
});

test('the solution is shown only when the homework allows it, and only after a wrong try', async ({
  testApp,
  connection,
  request,
}) => {
  const closed = await arrange(testApp, connection);
  const refused = await publicPost(request, '/btvnCongKhai/xemLoiGiai', {
    token: closed.link.token,
    bai: 0,
  });
  expect(refused.status).toBe(403);
  expect((await errorOf(refused)).reason).toBe('EDU_BTVN_REVEAL_OFF');

  const { link } = await arrange(testApp, connection, { choXemLoiGiai: true });
  const reveal = () =>
    publicPost(request, '/btvnCongKhai/xemLoiGiai', {
      token: link.token,
      bai: 0,
    });
  const early = await reveal();
  expect(early.status).toBe(400);
  expect((await errorOf(early)).reason).toBe('EDU_BTVN_TRY_FIRST');
  await publicPost(request, '/btvnCongKhai/nuoc', {
    token: link.token,
    bai: 0,
    buoc: 0,
    nuoc: 'h6h7',
  });
  const shown = await dataOf(await reveal());
  expect(shown.trangThai).toBe('xem_loi_giai');
  expect(shown.nuoc.map((m: { san: string }) => m.san)).toEqual([
    'Rxe7',
    'Qb1+',
    'Nc1',
    'Qxc1+',
    'Qxc1',
  ]);
  // A revealed exercise takes no more moves.
  const after = await publicPost(request, '/btvnCongKhai/nuoc', {
    token: link.token,
    bai: 0,
    buoc: 0,
    nuoc: 'e6e7',
  });
  expect((await errorOf(after)).reason).toBe('EDU_BTVN_EXERCISE_DONE');
});

test('trying every move does not solve an exercise: too many wrong moves at one step close it', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, btvnId, link } = await arrange(testApp, connection);
  const move = (nuoc: string) =>
    publicPost(request, '/btvnCongKhai/nuoc', {
      token: link.token,
      bai: 0,
      buoc: 0,
      nuoc,
    });
  const answers: { ketQua: string; trangThai: string }[] = [];
  for (let i = 0; i < MAX_WRONG_PER_STEP; i += 1)
    answers.push(await dataOf(await move('h6h7')));
  expect(answers.slice(0, -1).every((a) => a.trangThai === 'dang_lam')).toBe(
    true,
  );
  expect(answers.at(-1)).toMatchObject({
    ketQua: 'sai',
    trangThai: 'xem_loi_giai',
  });
  // The right move now is refused: the exercise is closed, not solved.
  const late = await move('e6e7');
  expect((await errorOf(late)).reason).toBe('EDU_BTVN_EXERCISE_DONE');
  const detail = await dataOf(
    await post(hlvA.session, '/btvn/chiTiet', { id: btvnId }),
  );
  expect(detail.hocVien[0]).toMatchObject({ soDung: 0, soXemLoiGiai: 1 });
});

test('the coach can clear a student’s work with a new link, the old link then dead', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, btvnId, ids, link } = await arrange(testApp, connection);
  await publicPost(request, '/btvnCongKhai/nuoc', {
    token: link.token,
    bai: 0,
    buoc: 0,
    nuoc: 'h6h7',
  });
  await publicPost(request, '/btvnCongKhai/nuoc', {
    token: link.token,
    bai: 0,
    buoc: 0,
    nuoc: 'e6e7',
  });
  // A reset names its students.
  const unnamed = await post(hlvA.session, '/btvn/taoLink', {
    id: btvnId,
    datLai: true,
  });
  expect(unnamed.status).toBe(400);
  expect((await errorOf(unnamed)).reason).toBe('EDU_BTVN_RESET_NEEDS_STUDENT');

  const reset = await post(hlvA.session, '/btvn/taoLink', {
    id: btvnId,
    hocVienIds: [ids.hocVienA],
    datLai: true,
  });
  expect(reset.status).toBe(200);
  const fresh = (await dataOf(reset)).link[0].token as string;
  expect(
    (await publicPost(request, '/btvnCongKhai/mo', { token: link.token }))
      .status,
  ).toBe(404);
  const view = await dataOf(
    await publicPost(request, '/btvnCongKhai/mo', { token: fresh }),
  );
  expect(view.baiTap[0]).toMatchObject({
    trangThai: 'dang_lam',
    buoc: 0,
    soLanSai: 0,
    nuocMoDau: 'f2g3',
  });
  const works = await (connection as { query: any }).query
    .selectFrom('eduBtvnLuotLam')
    .selectAll()
    .where('btvnId', '=', btvnId)
    .execute();
  for (const work of works) {
    expect(Number(work.soLanThu)).toBe(0);
    expect(work.nuocThu).toBeNull();
  }
});

test('a student who left the class loses the link: revoked one by one or all at once', async ({
  testApp,
  connection,
  request,
}) => {
  const q = (connection as { query: any }).query;
  const leave = (hocVienId: number, lopId: number) =>
    q
      .updateTable('eduHocVien')
      .set({ lopId })
      .where('id', '=', hocVienId)
      .execute();
  const open = (token: string) =>
    publicPost(request, '/btvnCongKhai/mo', { token });

  // One by one.
  const first = await arrange(testApp, connection);
  await leave(first.ids.hocVienA, first.ids.lopB);
  const detail = await dataOf(
    await post(first.hlvA.session, '/btvn/chiTiet', { id: first.btvnId }),
  );
  // Listed without a name, so the coach can revoke it.
  expect(detail.roiLop).toEqual([
    expect.objectContaining({ hocVienId: first.ids.hocVienA }),
  ]);
  expect(JSON.stringify(detail.roiLop)).not.toContain('Học viên Mẫu A');
  expect(
    await dataOf(
      await post(first.hlvA.session, '/btvn/thuHoi', {
        id: first.btvnId,
        hocVienId: first.ids.hocVienA,
      }),
    ),
  ).toEqual({ soLink: 1 });
  expect((await open(first.link.token)).status).toBe(404);
  // A student who never had a link of this homework is not found; another class's coach still gets 404.
  expect(
    (
      await post(first.hlvA.session, '/btvn/thuHoi', {
        id: first.btvnId,
        hocVienId: first.ids.hocVienB,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await post(first.hlvB.session, '/btvn/thuHoi', {
        id: first.btvnId,
        hocVienId: first.ids.hocVienA,
      })
    ).status,
  ).toBe(404);

  // All at once.
  const second = await arrange(testApp, connection);
  await leave(second.ids.hocVienA, second.ids.lopB);
  expect(
    await dataOf(
      await post(second.hlvA.session, '/btvn/thuHoi', { id: second.btvnId }),
    ),
  ).toEqual({ soLink: 1 });
  expect((await open(second.link.token)).status).toBe(404);
});

test('the coach side follows the class scope and the permission', async ({
  testApp,
  connection,
  request,
}) => {
  const { admin, hlvB, managerA, btvnId, ids, boBaiTapId } = await arrange(
    testApp,
    connection,
  );
  // Another class's coach does not see it, cannot link or close it.
  for (const path of ['/btvn/chiTiet', '/btvn/taoLink', '/btvn/dong'])
    expect((await post(hlvB.session, path, { id: btvnId })).status).toBe(404);
  expect(
    (await dataOf(await post(hlvB.session, '/btvn/danhSach', {}))).tong,
  ).toBe(0);
  // Nor give homework to a class that is not theirs, nor use a private set of another coach.
  expect(
    (
      await post(hlvB.session, '/btvn/tao', {
        ten: 'Không được',
        boBaiTapId,
        lopId: ids.lopA,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await post(hlvB.session, '/btvn/tao', {
        ten: 'Không được',
        boBaiTapId,
        lopId: ids.lopB,
      })
    ).status,
  ).toBe(404);
  // The branch manager of the class sees it; the accountant holds nothing.
  expect(
    (await dataOf(await post(managerA.session, '/btvn/danhSach', {}))).tong,
  ).toBe(1);
  const accountant = await userWithRole(testApp, admin, 'bt-kt', 'edu_ke_toan');
  expect((await post(accountant.session, '/btvn/danhSach', {})).status).toBe(
    403,
  );
  // Without a session.
  expect((await publicPost(request, '/btvn/danhSach', {})).status).toBe(401);
});

test('switched off while running, every path answers like a path that does not exist', async ({
  testApp,
  connection,
  request,
}) => {
  const { hlvA, btvnId, link } = await arrange(testApp, connection);
  // What the application answers for a path that does not exist, minus the request id.
  const answerOf = async (response: Response) => {
    const { requestId: _id, ...error } = (
      (await response.json()) as { error: Record<string, unknown> }
    ).error;
    return { status: response.status, error };
  };
  const unknown = await answerOf(
    await publicPost(request, '/btvnCongKhaiKhongCo', {}),
  );
  expect(unknown).toMatchObject({
    status: 404,
    error: { reason: 'ROUTE_NOT_FOUND' },
  });
  const like = (path: string) => ({
    ...unknown,
    error: {
      ...unknown.error,
      message: `No API route matches POST /api${path}.`,
    },
  });
  process.env.EDU_BTVN_PUBLIC_PAGE = '0';
  try {
    expect(
      await answerOf(
        await publicPost(request, '/btvnCongKhai/mo', { token: link.token }),
      ),
    ).toEqual(like('/btvnCongKhai/mo'));
    expect(
      await answerOf(
        await publicPost(request, '/btvnCongKhai/nuoc', {
          token: link.token,
          bai: 0,
          buoc: 0,
          nuoc: 'e6e7',
        }),
      ),
    ).toEqual(like('/btvnCongKhai/nuoc'));
    expect(
      await answerOf(await post(hlvA.session, '/btvn/chiTiet', { id: btvnId })),
    ).toEqual(like('/btvn/chiTiet'));
    expect(
      await answerOf(await post(hlvA.session, '/btvn/taoLink', { id: btvnId })),
    ).toEqual(like('/btvn/taoLink'));
  } finally {
    process.env.EDU_BTVN_PUBLIC_PAGE = '1';
  }
});

test('the nightly clean-up deletes old dead links and the work of homework long unused, nothing else', async ({
  testApp,
  connection,
}) => {
  const ids = await seedSchool(connection, {
    hlvA: 'none',
    hlvB: 'none',
    managerA: 'none',
  });
  const q = connection.query;
  const now = new Date('2027-06-01T00:00:00.000Z');
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  /** A homework given `days` ago with one student's work on it; returns its id. */
  const homework = async (ten: string, days: number, movedDaysAgo: number) => {
    await q
      .insertInto('eduBtvn')
      .values({
        ten,
        lopId: ids.lopA,
        coSoId: ids.coSoA,
        boBaiTapId: 1,
        baiTap: '[]',
        soBai: 1,
        choXemLoiGiai: false,
        hanNop: null,
        trangThai: 'mo',
        nguoiTaoId: 'u1',
        createdAt: ago(days),
        updatedAt: ago(days),
      })
      .execute();
    const row = await q
      .selectFrom('eduBtvn')
      .select('id')
      .where('ten', '=', ten)
      .executeTakeFirstOrThrow();
    const id = Number(row.id);
    await q
      .insertInto('eduBtvnLuotLam')
      .values({
        btvnId: id,
        hocVienId: ids.hocVienA,
        baiSo: 0,
        trangThai: 'dang_lam',
        buoc: 0,
        soLanSai: 0,
        soLanThu: 1,
        fen: MATE.fen,
        nuocThu: null,
        capNhatLuc: ago(movedDaysAgo),
      })
      .execute();
    return id;
  };
  const link = (btvnId: number, hetHan: Date, thuHoiLuc: Date | null = null) =>
    q
      .insertInto('eduBtvnLink')
      .values({
        btvnId,
        hocVienId: ids.hocVienA,
        tokenHash: hashToken(newToken()),
        hetHan,
        thuHoiLuc,
        nguoiTaoId: 'u1',
        createdAt: ago(300),
      })
      .execute();

  const old = await homework('Cũ', WORK_KEEP_DAYS + 40, WORK_KEEP_DAYS + 20);
  // Given long ago, but a student still moved last month.
  const used = await homework('Còn dùng', WORK_KEEP_DAYS + 40, 20);
  // As old as the first one, but a link of it still works.
  const open = await homework(
    'Còn link',
    WORK_KEEP_DAYS + 40,
    WORK_KEEP_DAYS + 20,
  );
  await link(old, ago(WORK_KEEP_DAYS + 25));
  await link(used, ago(LINK_KEEP_DAYS - 1));
  await link(used, ago(-5), ago(LINK_KEEP_DAYS + 1));
  await link(open, ago(-5));

  const database = testApp.application.container.resolve(databaseManagerToken);
  expect(await purgeOldHomework(database, now)).toEqual({
    soLink: 2,
    soBtvn: 1,
    soLuotLam: 1,
  });
  const kept = await q.selectFrom('eduBtvnLuotLam').select('btvnId').execute();
  expect(kept.map((row) => Number(row.btvnId)).sort((a, b) => a - b)).toEqual([
    used,
    open,
  ]);
  const links = await q.selectFrom('eduBtvnLink').select('btvnId').execute();
  expect(links.map((row) => Number(row.btvnId)).sort((a, b) => a - b)).toEqual([
    used,
    open,
  ]);
  // The homework itself stays, and a second run finds nothing.
  expect(await q.selectFrom('eduBtvn').select('id').execute()).toHaveLength(3);
  expect(await purgeOldHomework(database, now)).toEqual({
    soLink: 0,
    soBtvn: 0,
    soLuotLam: 0,
  });
});
