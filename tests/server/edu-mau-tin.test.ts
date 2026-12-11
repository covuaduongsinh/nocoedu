import { describe, expect, it } from 'vitest';

import {
  groupCallOffMessage,
  parentMessage,
  type MessageData,
} from '../../shared/edu-mau-tin.js';

// V-14: ready-made Zalo messages. A sentence without its fact is left out, never printed empty.

const full: MessageData = {
  ten: 'Nguyễn Văn Minh',
  soBuoiConLai: 2,
  dotChuaThu: false,
  buoiHoc: 8,
  buoiCoMat: 7,
  baiTap: 5,
  capDoMoi: 'Mã',
  ngayVangCuoi: '2027-02-22',
  hocThu: { ngay: '2027-02-27', gio: '17:30', lop: 'Lớp Mẫu' },
  hanBaoLuu: '2027-03-10',
};
const bare: MessageData = { ten: 'Nguyễn Văn Minh' };

const clean = (text: string | null): string => {
  expect(text).not.toBeNull();
  expect(text).not.toMatch(/undefined|null|NaN|\(\)| {2}|\s[.,]/u);
  return text as string;
};

describe('messages to a family', () => {
  it('tells the progress first, from facts only', () => {
    const text = clean(parentMessage('tien_bo', full));
    expect(text).toContain('Minh');
    expect(text).toContain('7/8 buổi');
    expect(text).toContain('bài tập về nhà ở 5 buổi');
    expect(text).toContain('Mã');
    expect(text).not.toMatch(/học phí/iu);
  });

  it('refuses to sum up progress from fewer than two facts', () => {
    expect(parentMessage('tien_bo', bare)).toBeNull();
    expect(
      parentMessage('tien_bo', { ...bare, buoiHoc: 8, buoiCoMat: 7 }),
    ).toBeNull();
    expect(
      parentMessage('tien_bo', {
        ...bare,
        buoiHoc: 8,
        buoiCoMat: 7,
        baiTap: 2,
      }),
    ).not.toBeNull();
  });

  it('then asks about the fee, with the sessions left when known', () => {
    expect(clean(parentMessage('hoc_phi', full))).toContain('còn 2 buổi');
    expect(clean(parentMessage('hoc_phi', bare))).not.toContain('còn');
    expect(
      clean(parentMessage('hoc_phi', { ...full, dotChuaThu: true })),
    ).toContain('đợt học phí tiếp theo');
  });

  it('asks after an absence, naming the day only when known', () => {
    expect(clean(parentMessage('vang', full))).toContain('22/02/2027');
    expect(clean(parentMessage('vang', bare))).not.toContain('ngày');
  });

  it('confirms tomorrow only when there is a trial lesson', () => {
    const text = clean(parentMessage('hoc_thu_mai', full));
    expect(text).toContain('17:30');
    expect(text).toContain('27/02/2027');
    expect(text).toContain('Lớp Mẫu');
    const timeless = clean(
      parentMessage('hoc_thu_mai', {
        ...bare,
        hocThu: { ngay: '2027-02-27', gio: null, lop: null },
      }),
    );
    expect(timeless).not.toContain('lúc');
    expect(parentMessage('hoc_thu_mai', bare)).toBeNull();
  });

  it('follows up after a trial lesson', () => {
    expect(clean(parentMessage('sau_hoc_thu', full))).toContain('học thử');
    expect(clean(parentMessage('sau_hoc_thu', bare))).toContain('Minh');
  });

  it('warns about a freeze only with its deadline', () => {
    expect(clean(parentMessage('bao_luu', full))).toContain('10/03/2027');
    expect(parentMessage('bao_luu', bare)).toBeNull();
  });
});

describe('the message for the group of a branch', () => {
  const session = {
    lop: 'Lớp Mẫu',
    ngay: '2027-02-27',
    gioBatDau: '17:30',
    gioKetThuc: '19:00',
  };

  it('names the class, the day and the time, and no child', () => {
    const cancelled = clean(groupCallOffMessage({ ...session, loai: 'huy' }));
    expect(cancelled).toContain('Lớp Mẫu');
    expect(cancelled).toContain('27/02/2027');
    expect(cancelled).toContain('17:30–19:00');
    expect(cancelled).toContain('nghỉ');
  });

  it('gives the make-up time of a postponed lesson only when it is set', () => {
    const later = clean(
      groupCallOffMessage({
        ...session,
        loai: 'hoan',
        buoiBu: { ngay: '2027-03-01', gioBatDau: '08:00' },
      }),
    );
    expect(later).toContain('01/03/2027');
    expect(later).toContain('08:00');
    expect(clean(groupCallOffMessage({ ...session, loai: 'hoan' }))).toContain(
      'thông báo sau',
    );
  });
});
