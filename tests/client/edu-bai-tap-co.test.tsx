import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
  type AuthorizationSnapshot,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { playMove } from '@nocoedu/edu-chess';

import BaiTapCoPage from '../../client/pages/edu/bai-tap-co/index.js';
import {
  GRID,
  buildWorksheet,
  numberedLine,
  paginate,
} from '../../client/pages/edu/bai-tap-co/in-phieu/model.js';
import {
  lichessIds,
  moveOnBoard,
  placePiece,
  replay,
  splitRecording,
  usableFen,
} from '../../client/pages/edu/bai-tap-co/model.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

/**
 * The chess exercise library on the client (D3-05b): the list, the editor, the set editor and the Lichess import; and
 * the A4 worksheet of a set (D3-07).
 */
const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
const own = {
  id: 1,
  ten: 'Chiếu hết hàng cuối',
  fen: MATE,
  nuocMoDau: null,
  loiGiai: 'a1a8',
  goiY: null,
  giaiThich: null,
  kyNangId: 11,
  doKho: 400,
  nguon: 'hlv',
  nguonMa: null,
  chiaSe: false,
  trangThai: 'hoat_dong',
  cuaToi: true,
  coTheSua: true,
};
const shared = {
  ...own,
  id: 2,
  ten: 'Bài chia sẻ của HLV khác',
  kyNangId: null,
  doKho: null,
  chiaSe: true,
  cuaToi: false,
  coTheSua: false,
};
const tree = {
  capDo: [],
  chuDe: [{ id: 1, levelKey: 'tot' }],
  kyNang: [
    {
      id: 11,
      chuDeId: 1,
      ma: 'T01-01',
      ten: 'Chiếu hết',
      trangThai: 'hoat_dong',
    },
    { id: 12, chuDeId: 1, ma: 'T01-02', ten: 'Cũ', trangThai: 'an' },
  ],
};
const lichessAnswer = {
  baiTap: [
    {
      ma: 'K69di',
      fen: '8/8/8/7p/5rpk/5p1r/5K2/4Q3 w - - 0 1',
      loiGiai: 'e1e7 f4f6 e7f6',
      startFen: '8/8/8/7p/5rpk/5p1r/5K2/4Q3 w - - 0 1',
      nguoiGiai: 'white',
      nuocSan: ['Qe7', 'Rf6', 'Qxf6#'],
      doKho: 1830,
      chuDe: ['mateIn2'],
      daCo: false,
    },
  ],
  loi: [{ ma: 'BBBBB', code: 'NOT_FOUND' }],
  dungLai: false,
};

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));
const baseApi = ({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'chuongTrinh/cay') return { data: tree };
  if (path === 'baiTapCo/danhSach')
    return { data: { tong: 2, trang: 1, limit: 25, baiTap: [own, shared] } };
  if (path === 'baiTapCo/luu') return { data: { id: 9 } };
  if (path === 'baiTapCo/lichess') return { data: lichessAnswer };
  if (path === 'boBaiTap/danhSach')
    return {
      data: {
        tong: 1,
        trang: 1,
        limit: 25,
        boBaiTap: [
          {
            id: 5,
            ten: 'Bộ chiếu hết',
            moTa: null,
            kyNangId: 11,
            chiaSe: false,
            trangThai: 'hoat_dong',
            soBai: 1,
            cuaToi: true,
            coTheSua: true,
          },
        ],
      },
    };
  if (path === 'boBaiTap/chiTiet')
    return {
      data: {
        id: 5,
        ten: 'Bộ chiếu hết',
        moTa: null,
        kyNangId: 11,
        chiaSe: false,
        trangThai: 'hoat_dong',
        soBai: 1,
        cuaToi: true,
        coTheSua: true,
        baiTap: [{ ...own, startFen: MATE, nguoiGiai: 'white', nuocSan: [] }],
        anBot: 0,
      },
    };
  if (path === 'boBaiTap/luu') return { data: { id: 5 } };
  return new Response(null, { status: 404 });
};
const api = vi.fn(baseApi);

async function render(route = '/bai-tap-co') {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/bai-tap-co' element={<BaiTapCoPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
        app.container.singleton(
          authorizationClientToken,
          (resolver) =>
            new AuthorizationClient(resolver.resolve(apiClientToken)),
        );
      },
    },
  );
}

const grants = (...actions: string[]): AuthorizationSnapshot => ({
  unrestricted: false,
  permissions: [
    { resource: { type: 'composite', id: 'edu.baiTapCo' }, actions },
    {
      resource: { type: 'composite', id: 'edu.chuongTrinh' },
      actions: ['view'],
    },
  ],
});
const callsTo = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(baseApi);
  permissions = grants('view', 'manage');
});

describe('the editor model', () => {
  it('places and removes pieces and keeps only castling the board allows', () => {
    const withRook = placePiece('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'h1', 'wR');
    expect(usableFen(withRook)).toBe('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(usableFen(placePiece(withRook, 'h1', null))).toBe(
      '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
    );
    // Two white kings is not a position an exercise may start from.
    expect(usableFen(placePiece(withRook, 'a1', 'wK'))).toBeUndefined();
  });

  it('records moves by the rules, promotes as chosen and splits off the setup move', () => {
    expect(moveOnBoard(MATE, 'a1', 'a8')).toBe('a1a8');
    expect(moveOnBoard(MATE, 'a1', 'b2')).toBeUndefined();
    expect(moveOnBoard('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7', 'a8', 'n')).toBe(
      'a7a8n',
    );
    expect(replay(MATE, ['a1a8', 'h1h2']).san).toEqual(['Ra8#']);
    expect(splitRecording(['f2g3', 'e6e7'], true)).toEqual({
      nuocMoDau: 'f2g3',
      loiGiai: ['e6e7'],
    });
    expect(splitRecording(['a1a8'], false)).toEqual({
      nuocMoDau: null,
      loiGiai: ['a1a8'],
    });
  });

  it('reads Lichess ids and links, once each', () => {
    expect(
      lichessIds(
        'K69di, https://lichess.org/training/AbCd1\nK69di ../x toolongid123',
      ),
    ).toEqual(['K69di', 'AbCd1']);
  });
});

describe('the library page', () => {
  it('lists what the coach sees: their own to edit, a shared one to view', async () => {
    await render();
    expect(await screen.findByText('Chiếu hết hàng cuối')).toBeInTheDocument();
    const ownRow = screen.getByText('Chiếu hết hàng cuối').closest('tr');
    const sharedRow = screen
      .getByText('Bài chia sẻ của HLV khác')
      .closest('tr');
    expect(within(ownRow!).getByText('Riêng')).toBeInTheDocument();
    expect(within(ownRow!).getByText('T01-01 · Chiếu hết')).toBeInTheDocument();
    expect(within(ownRow!).getByText('Trắng đi')).toBeInTheDocument();
    expect(
      within(ownRow!).getByRole('button', { name: 'Sửa Chiếu hết hàng cuối' }),
    ).toBeInTheDocument();
    expect(within(sharedRow!).getByText('Đã chia sẻ')).toBeInTheDocument();
    expect(
      within(sharedRow!).getByRole('button', {
        name: 'Xem Bài chia sẻ của HLV khác',
      }),
    ).toBeInTheDocument();
    expect(callsTo('baiTapCo/danhSach')[0]?.json).toMatchObject({
      cuaToi: false,
      an: false,
      trang: 1,
    });

    // A shared exercise opens read-only: the solution, no save button.
    await userEvent.click(
      within(sharedRow!).getByRole('button', {
        name: 'Xem Bài chia sẻ của HLV khác',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Ra8#')).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Lưu' }),
    ).not.toBeInTheDocument();
  });

  it('shows no writing button to a person who may only view', async () => {
    permissions = grants('view');
    await render();
    await screen.findByText('Chiếu hết hàng cuối');
    for (const name of ['Thêm bài', 'Nhập CSV', 'Nhập từ Lichess'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Xem Chiếu hết hàng cuối' }),
    ).toBeInTheDocument();
  });

  it('writes an exercise: paste a FEN, play the solution on the board, save', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Thêm bài' }),
    );
    const dialog = await screen.findByRole('dialog');
    const fen = within(dialog).getByLabelText('FEN');
    await userEvent.clear(fen);
    await userEvent.type(fen, MATE);
    await userEvent.click(
      within(dialog).getByRole('tab', { name: 'Ghi lời giải' }),
    );
    // An illegal move is refused by the board; the legal one is recorded.
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'a1: Xe trắng' }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'b2' }));
    expect(within(dialog).getByText('Chưa ghi nước nào.')).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'a1: Xe trắng' }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'a8' }));
    expect(within(dialog).getByText('Ra8#')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText('Tên bài'), 'Bài mới');
    await userEvent.selectOptions(
      within(dialog).getByLabelText('Kỹ năng'),
      '11',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(callsTo('baiTapCo/luu')[0]?.json).toEqual({
        ten: 'Bài mới',
        fen: MATE,
        nuocMoDau: null,
        loiGiai: ['a1a8'],
        goiY: null,
        giaiThich: null,
        kyNangId: 11,
        doKho: null,
        chiaSe: false,
        trangThai: 'hoat_dong',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('reads puzzles from Lichess only on a press and saves them as the coach’s own', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nhập từ Lichess' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText('Mã bài Lichess'),
      'K69di BBBBB',
    );
    expect(callsTo('baiTapCo/lichess')).toHaveLength(0);
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Đọc từ Lichess' }),
    );
    expect(await within(dialog).findByText('K69di · 1830')).toBeInTheDocument();
    expect(
      within(dialog).getByText('BBBBB: Lichess không có bài này'),
    ).toBeInTheDocument();
    expect(callsTo('baiTapCo/lichess')[0]?.json).toEqual({
      ma: ['K69di', 'BBBBB'],
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Lưu 1 bài' }),
    );
    await waitFor(() =>
      expect(callsTo('baiTapCo/luu')[0]?.json).toMatchObject({
        ten: 'Lichess K69di',
        fen: '8/8/8/7p/5rpk/5p1r/5K2/4Q3 w - - 0 1',
        nuocMoDau: null,
        loiGiai: 'e1e7 f4f6 e7f6',
        doKho: 1830,
        chiaSe: false,
        nguon: 'lichess',
        nguonMa: 'K69di',
      }),
    );
    expect(
      await within(dialog).findByText('Đã lưu 1 bài vào thư viện.'),
    ).toBeInTheDocument();
  });

  it('builds a set: finds exercises, orders them and saves their ids', async () => {
    await render('/bai-tap-co?tab=bo');
    expect(await screen.findByText('Bộ chiếu hết')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Thêm bộ bài' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText('Tên bộ bài'),
      'Bộ 10 bài',
    );
    await userEvent.click(
      await within(dialog).findByRole('button', {
        name: 'Thêm Bài chia sẻ của HLV khác vào bộ',
      }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: 'Thêm Chiếu hết hàng cuối vào bộ',
      }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: 'Đưa Chiếu hết hàng cuối lên',
      }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(callsTo('boBaiTap/luu')[0]?.json).toEqual({
        ten: 'Bộ 10 bài',
        moTa: null,
        kyNangId: null,
        chiaSe: false,
        trangThai: 'hoat_dong',
        baiTapCoIds: [1, 2],
      }),
    );
  });
});

describe('the A4 worksheet (D3-07)', () => {
  const LICHESS = {
    ten: 'Bài Lichess',
    fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
    nuocMoDau: 'f2g3',
    loiGiai: 'e6e7 b2b1 b3c1 b1c1 h6c1',
  };

  it('puts 4, 6, 9 or 12 boards on a page and the answers on pages of their own', () => {
    expect(GRID).toEqual({
      4: { columns: 2, rows: 2 },
      6: { columns: 2, rows: 3 },
      9: { columns: 3, rows: 3 },
      12: { columns: 3, rows: 4 },
    });
    expect(paginate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    const thirteen = Array.from({ length: 13 }, (_, index) => ({
      ten: `Bài ${index + 1}`,
      fen: MATE,
      nuocMoDau: null,
      loiGiai: 'a1a8',
    }));
    const six = buildWorksheet(thirteen, 6, true);
    expect(six.pages.map((page) => page.length)).toEqual([6, 6, 1]);
    expect(six.pages[2]?.[0]).toMatchObject({ so: 13, ten: 'Bài 13' });
    expect(six.answerPages.map((page) => page.length)).toEqual([13]);
    expect(buildWorksheet(thirteen, 12, false)).toMatchObject({
      answerPages: [],
    });
    expect(
      buildWorksheet(thirteen, 4, false).pages.map((page) => page.length),
    ).toEqual([4, 4, 4, 1]);
    expect(
      buildWorksheet(thirteen, 9, false).pages.map((page) => page.length),
    ).toEqual([9, 4]);
  });

  it('draws the position after the setup move, with the solver to move and the answer numbered', () => {
    const sheet = buildWorksheet(
      [
        LICHESS,
        { ...LICHESS, ten: 'Hỏng', loiGiai: 'h1h8' },
        {
          ten: 'Đen đi',
          fen: MATE.replace(' w ', ' b '),
          nuocMoDau: null,
          loiGiai: 'g8h8',
        },
      ],
      6,
      true,
    );
    const afterSetup = playMove(LICHESS.fen, 'f2g3')?.fen;
    expect(afterSetup).toBeDefined();
    expect(sheet.pages[0]?.[0]).toEqual({
      so: 1,
      ten: 'Bài Lichess',
      fen: afterSetup,
      player: 'white',
      answer: '25. Rxe7 Qb1+ 26. Nc1 Qxc1+ 27. Qxc1',
    });
    // An exercise that no longer replays is left out and counted; the numbers stay consecutive.
    expect(sheet.skipped).toBe(1);
    expect(sheet.pages[0]?.[1]).toMatchObject({
      so: 2,
      player: 'black',
      answer: '1... Kh8',
    });
    expect(numberedLine('8/8/8/8/8/8/8/8 b - - 0 12', ['Rf6', 'Qe7'])).toBe(
      '12... Rf6 13. Qe7',
    );
  });

  it('prints a set in three presses: Print worksheet, Print, then the browser', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    try {
      await render('/bai-tap-co?tab=bo');
      await userEvent.click(
        await screen.findByRole('button', { name: 'In phiếu Bộ chiếu hết' }),
      );
      const dialog = await screen.findByRole('dialog');
      expect(
        await within(dialog).findByText('1 bàn trên 1 trang, 1 trang đáp án.'),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Số bàn mỗi trang')).toHaveValue(
        '6',
      );
      await userEvent.click(within(dialog).getByRole('button', { name: 'In' }));
      await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
      const sheet = document.querySelector('[data-print-sheet]');
      expect(sheet).not.toBeNull();
      expect(
        sheet?.querySelectorAll('[data-sheet-page="boards"] img'),
      ).toHaveLength(1);
      expect(sheet?.textContent).toContain('Trắng đi');
      expect(sheet?.textContent).toContain('1. Ra8#');
      expect(
        sheet?.querySelectorAll('[data-sheet-page="answers"]'),
      ).toHaveLength(1);
      // The sheet holds no student: nothing but the set's boards and blank lines to write on.
      expect(callsTo('boBaiTap/chiTiet')[0]?.json).toEqual({ id: 5 });
    } finally {
      print.mockRestore();
    }
  });
});
