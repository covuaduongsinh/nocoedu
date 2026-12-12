/** Page ids used in route `authz` declarations (client/routes.ts) and in the page grants of the seeded roles. */
export const PAGES = {
  coSo: 'edu.coSo',
  lop: 'edu.lop',
  hocVien: 'edu.hocVien',
  phuHuynh: 'edu.phuHuynh',
  diemDanh: 'edu.diemDanh',
  hocPhi: 'edu.hocPhi',
  nhanXet: 'edu.nhanXet',
  baoCao: 'edu.baoCao',
  // Added after the first seed ran: granted by `202611130003_edu_sach_grant` (see the generator of the seed).
  sach: 'edu.sach',
  // Granted by `202611140002_edu_phat_sach_grant`.
  phatSach: 'edu.phatSach',
  // Granted by `202611140004_edu_tuyen_sinh_grant`.
  tuyenSinh: 'edu.tuyenSinh',
  // Granted by `202611140005_edu_ho_so_gv_grant`.
  hoSoGv: 'edu.hoSoGv',
  // Granted by `202611170001_edu_he_thong_grant` (administrator only: backup and restore of the whole database).
  heThong: 'edu.heThong',
  // Granted by `202611180005_edu_kien_thuc_grant` (GĐ 4): the curriculum and the knowledge matrix.
  chuongTrinh: 'edu.chuongTrinh',
  kienThuc: 'edu.kienThuc',
  // Granted by `202611180006_edu_kiem_tra_grant` (GĐ 5): the tests of a level.
  kiemTra: 'edu.kiemTra',
  // Granted by `202612090001_edu_so_quy_grant` (L2-1): the cash book.
  soQuy: 'edu.soQuy',
  // Granted by `202612090004_edu_bang_gia_grant` (L3-1): the price list.
  bangGia: 'edu.bangGia',
  // Granted by `202612110009_edu_phan_anh_grant` (D2-07): the complaints. The coach has no access.
  phanAnh: 'edu.phanAnh',
  // Granted by `202612110011_edu_cham_soc_page_grant` (D2-04b): the care queue `/cham-soc`. The coach has no access.
  chamSoc: 'edu.chamSoc',
  // Granted by `202612110012_edu_luat_nhac_grant` (D2-08): the reminder rules. Administrator only.
  luatNhac: 'edu.luatNhac',
  // Granted by `202612110016_edu_su_kien_grant` (D2-10a): the events.
  suKien: 'edu.suKien',
  // Granted by `202612110017_edu_hoc_thu_page_grant` (D2-02b): the week of trial lessons `/hoc-thu`.
  hocThu: 'edu.hocThu',
  // Granted by `202612110019_edu_marketing_grant` (D2-09): the campaigns `/marketing`.
  marketing: 'edu.marketing',
  // Granted by `202612110021_edu_gop_trung_grant` (D2-05): merging duplicate parents `/settings/gop-trung`. Administrator only.
  gopTrung: 'edu.gopTrung',
  // Granted by `202612110024_edu_bai_tap_co_grant` (D3-05a): the exercise library `/bai-tap-co` (page in D3-05b).
  baiTapCo: 'edu.baiTapCo',
  // Granted by `202612120011_edu_viec_grant` (E-01): the club's to-do list `/viec`, every NocoEdu set but the API one.
  viec: 'edu.viec',
} as const;
