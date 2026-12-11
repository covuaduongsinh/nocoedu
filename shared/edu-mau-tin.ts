/**
 * The ready-made Zalo messages (V-14). A person copies and sends them; nothing is sent by the system. In Vietnamese,
 * like every message to a family. Every sentence comes from a fact: without the fact there is no sentence, and a
 * message that would say nothing true is not offered (`null`).
 */
export const MAU_TIN = [
  'tien_bo',
  'hoc_phi',
  'vang',
  'hoc_thu_mai',
  'sau_hoc_thu',
  'bao_luu',
] as const;
export type MauTin = (typeof MAU_TIN)[number];

/** What is known about a child. No score of attitude and no skill still weak is ever part of it. */
export interface MessageData {
  readonly ten: string;
  readonly soBuoiConLai?: number | null;
  /** What is due is the next instalment, not a new package. */
  readonly dotChuaThu?: boolean;
  /** Lessons of the last two months, and how many the child came to. */
  readonly buoiHoc?: number;
  readonly buoiCoMat?: number;
  /** Lessons where the homework was done. */
  readonly baiTap?: number;
  /** The level reached in the last six months. */
  readonly capDoMoi?: string | null;
  readonly ngayVangCuoi?: string | null;
  readonly hocThu?: {
    readonly ngay: string;
    readonly gio: string | null;
    readonly lop: string | null;
  } | null;
  readonly hanBaoLuu?: string | null;
}

/** The facts the summary of progress needs at least. */
export const PROGRESS_FACTS_MIN = 2;

const day = (value: string): string => value.split('-').reverse().join('/');
/** The given name: the last word of a Vietnamese full name. */
const given = (name: string): string =>
  name.trim().split(/\s+/u).at(-1) ?? name;

const HELLO = 'Chào anh/chị, em ở CLB Cờ vua Dương Sinh.';
const join = (...sentences: (string | false | null | undefined)[]): string =>
  sentences.filter(Boolean).join(' ');

export function parentMessage(mau: MauTin, data: MessageData): string | null {
  const ten = given(data.ten);
  switch (mau) {
    case 'tien_bo': {
      const facts = [
        data.buoiHoc && data.buoiCoMat
          ? `Hai tháng qua con tham gia ${data.buoiCoMat}/${data.buoiHoc} buổi học.`
          : null,
        data.baiTap ? `Con đã làm bài tập về nhà ở ${data.baiTap} buổi.` : null,
        data.capDoMoi ? `Con vừa lên cấp độ ${data.capDoMoi}.` : null,
      ].filter(Boolean);
      if (facts.length < PROGRESS_FACTS_MIN) return null;
      return join(
        HELLO,
        `Em gửi anh/chị tình hình học của bé ${ten}.`,
        ...facts,
        'Cảm ơn anh/chị đã đồng hành cùng con.',
      );
    }
    case 'hoc_phi':
      return join(
        HELLO,
        data.dotChuaThu
          ? `Em xin nhắc đợt học phí tiếp theo của bé ${ten}.`
          : data.soBuoiConLai != null && data.soBuoiConLai > 0
            ? `Gói học của bé ${ten} còn ${data.soBuoiConLai} buổi.`
            : `Gói học của bé ${ten} sắp hết.`,
        'Anh/chị xem giúp em để việc học của con không bị gián đoạn nhé.',
      );
    case 'vang':
      return join(
        HELLO,
        data.ngayVangCuoi
          ? `Buổi học ngày ${day(data.ngayVangCuoi)} em không thấy bé ${ten} đến lớp.`
          : `Gần đây em không thấy bé ${ten} đến lớp.`,
        'Con vẫn khỏe chứ ạ? Nếu cần học bù hay đổi lịch anh/chị nhắn em nhé.',
      );
    case 'hoc_thu_mai': {
      const trial = data.hocThu;
      if (!trial) return null;
      const when = `${trial.gio ? `lúc ${trial.gio} ` : ''}ngày ${day(trial.ngay)}`;
      return join(
        HELLO,
        `Em xin nhắc bé ${ten} có buổi học thử ${when}${trial.lop ? ` tại ${trial.lop}` : ''}.`,
        'Anh/chị đưa con đến sớm vài phút giúp em nhé.',
      );
    }
    case 'sau_hoc_thu':
      return join(
        HELLO,
        `Cảm ơn anh/chị đã cho bé ${ten} đến học thử.`,
        'Con về nhà thấy thế nào ạ? Anh/chị cần em tư vấn thêm về lớp và lịch học thì nhắn em nhé.',
      );
    case 'bao_luu':
      if (!data.hanBaoLuu) return null;
      return join(
        HELLO,
        `Thời gian bảo lưu của bé ${ten} đến hết ngày ${day(data.hanBaoLuu)}.`,
        'Anh/chị dự định cho con học lại khi nào để em xếp lớp ạ?',
      );
  }
}

export interface CallOffNotice {
  readonly loai: 'hoan' | 'huy';
  readonly lop: string;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
  readonly buoiBu?: { readonly ngay: string; readonly gioBatDau: string };
}

/** The notice for the Zalo group of a branch: the class, the day and the time, never a child's name. */
export function groupCallOffMessage(notice: CallOffNotice): string {
  const time = [notice.gioBatDau, notice.gioKetThuc]
    .filter(Boolean)
    .map((t) => t.slice(0, 5))
    .join('–');
  const lesson = `buổi học của ${notice.lop} ${time ? `lúc ${time} ` : ''}ngày ${day(notice.ngay)}`;
  return join(
    'Kính gửi quý phụ huynh,',
    notice.loai === 'huy'
      ? `CLB xin phép cho các con nghỉ ${lesson}.`
      : `CLB xin phép hoãn ${lesson}.`,
    notice.loai === 'hoan'
      ? notice.buoiBu
        ? `Lịch học bù: ${notice.buoiBu.gioBatDau.slice(0, 5)} ngày ${day(notice.buoiBu.ngay)}.`
        : 'Lịch học bù CLB sẽ thông báo sau.'
      : null,
    'Mong quý phụ huynh thông cảm.',
  );
}
