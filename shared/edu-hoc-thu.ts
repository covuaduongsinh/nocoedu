/**
 * The words of a trial lesson (D2-02a), shared by the server and the pages so a value is spelled in one place.
 */
export const HOC_THU_BOOKED = 'da_hen';
export const HOC_THU_CANCELLED = 'huy';

/** What came of a trial lesson; written after it. */
export const HOC_THU_KET_QUA = [
  'dang_ky',
  'can_nhac',
  'khong_dang_ky',
] as const;
export type HocThuKetQua = (typeof HOC_THU_KET_QUA)[number];

/** Whether the child came, read from the attendance of the day (never stored). */
export type HocThuDen = 'da_den' | 'vang' | 'chua_diem_danh';

/** The words the parent agrees to when a trial lesson is booked: change them and this together. */
export const HOC_THU_DIEU_KHOAN = 'hoc-thu-1';

export const HOC_THU_NHAN_XET_MAX = 500;

/** The name a child who never enrolled gets after a year (decision 19). */
export const HOC_THU_TEN_DA_AN = 'Trẻ học thử (đã ẩn tên)';
