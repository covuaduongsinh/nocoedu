import { describe, expect, it } from 'vitest';

import {
  computeCareQueue,
  type QueueContact,
  type QueueInput,
  type QueueTalk,
} from '../../server/edu/cham-soc-queue.js';

// V-15: a prospect nobody follows up comes back after a week, and tomorrow's trial lesson is confirmed today.

const NOW = new Date('2027-02-10T03:00:00Z');

const empty: QueueInput = {
  contacts: [],
  students: [],
  talks: [],
  parentsOf: new Map(),
  absences: new Map(),
  firstDay: new Map(),
  leftDay: new Map(),
  told: new Map(),
  reviews: [],
};
const keys = (input: Partial<QueueInput>): string[] =>
  computeCareQueue({ ...empty, ...input }, NOW).map(
    (item) => `${item.tinHieu}:${item.id}`,
  );
const talk = (values: Partial<QueueTalk>): QueueTalk => ({
  lienHeId: null,
  phuHuynhId: null,
  hocVienId: null,
  chieu: 'di',
  ngay: '2027-02-10',
  henLai: null,
  ketQua: 'lien_lac_duoc',
  ...values,
});

describe('a prospect that was left alone', () => {
  const contact = (values: Partial<QueueContact> = {}): QueueContact => ({
    id: 1,
    coSoId: 1,
    trangThai: 'dang_cham_soc',
    ngayTao: '2027-01-01',
    ngayNhac: null,
    ...values,
  });

  it('comes back after seven days with no talk and no appointment', () => {
    const talks = [talk({ lienHeId: 1, ngay: '2027-02-03' })];
    expect(keys({ contacts: [contact()], talks })).toEqual(['lead_bo_quen:1']);
  });

  it('stays away inside the week, with a day ahead, or once closed', () => {
    const recent = [talk({ lienHeId: 1, ngay: '2027-02-04' })];
    expect(keys({ contacts: [contact()], talks: recent })).toEqual([]);
    expect(keys({ contacts: [contact({ ngayNhac: '2027-02-20' })] })).toEqual(
      [],
    );
    expect(keys({ contacts: [contact({ trangThai: 'khong_chot' })] })).toEqual(
      [],
    );
  });

  it('is not counted as followed up by a call nobody answered, which only quiets it for the day', () => {
    const old = talk({ lienHeId: 1, ngay: '2027-01-20' });
    const missed = (ngay: string) =>
      talk({ lienHeId: 1, ngay, ketQua: 'khong_nghe' });
    expect(
      keys({ contacts: [contact()], talks: [old, missed('2027-02-10')] }),
    ).toEqual([]);
    expect(
      keys({ contacts: [contact()], talks: [old, missed('2027-02-09')] }),
    ).toEqual(['lead_bo_quen:1']);
  });

  it('comes back a week after a call-back day that was dealt with', () => {
    const contacts = [contact({ ngayNhac: '2027-02-01' })];
    const talks = [talk({ lienHeId: 1, ngay: '2027-02-01' })];
    expect(keys({ contacts, talks })).toEqual(['lead_bo_quen:1']);
  });

  it('is shown once while its call-back day is still waiting', () => {
    expect(keys({ contacts: [contact({ ngayNhac: '2027-02-01' })] })).toEqual([
      'lead_den_hen:1',
    ]);
  });
});

describe('a trial lesson tomorrow', () => {
  const students = [
    { id: 5, coSoId: 1, trangThai: 'hoc_thu', soBuoiConLai: 0 },
  ];
  const trials = [
    { hocVienId: 5, ngay: '2027-02-11', trangThai: 'da_hen', ketQua: null },
  ];
  // The row the booking writes itself.
  const booking = talk({
    hocVienId: 5,
    ngay: '2027-02-05',
    ketQua: 'hen_lai',
    henLai: '2027-02-11',
  });

  it('is to be confirmed today, whatever the booking itself wrote', () => {
    expect(keys({ students, trials, talks: [booking] })).toEqual([
      'hoc_thu_ngay_mai:5',
    ]);
    expect(
      keys({ students, trials, talks: [{ ...booking, ngay: '2027-02-10' }] }),
    ).toEqual(['hoc_thu_ngay_mai:5']);
  });

  it('is done once the family is reached or messaged, not by a call nobody answered', () => {
    for (const ketQua of ['lien_lac_duoc', 'da_nhan'])
      expect(
        keys({
          students,
          trials,
          talks: [booking, talk({ hocVienId: 5, ketQua })],
        }),
      ).toEqual([]);
    expect(
      keys({
        students,
        trials,
        talks: [booking, talk({ hocVienId: 5, ketQua: 'khong_nghe' })],
      }),
    ).toEqual(['hoc_thu_ngay_mai:5']);
  });
});
