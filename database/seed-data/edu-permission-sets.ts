import { definePermissionSet } from '@nocobase/authorization/permission-sets';

import { BOT_RESOURCE_ID } from '../../server/edu/bot-resource.js';
import { PAGES } from '../../server/edu/pages.js';
import {
  baoCao,
  buoiHoc,
  coSo,
  coSoQuanLy,
  diemDanh,
  dongY,
  ext,
  goiHoc,
  heThong,
  hocVien,
  lienKet,
  lop,
  lopLich,
  lopNhom,
  chuongTrinh,
  kienThuc,
  kiemTra,
  nhanXet,
  phatSach,
  phuHuynh,
  sach,
  soDu,
  soQuy,
  bangGia,
  thanhToan,
  thanhToanHuy,
  thanhToanSuaNgay,
  khoLead,
  goiHocChuyen,
  soDuDieuChinh,
  goiHocHuy,
  tuyenSinh,
  hoSoGv,
  sachHoc,
  chamSoc,
  trangThaiHv,
  phanAnh,
  luatNhac,
  luong,
  deNghiThu,
  baoLuu,
  choXepLop,
  hocThu,
  suKien,
  marketing,
  gopTrung,
  baiTapCo,
  btvn,
  congPhuHuynh,
  giaHan,
  chungNhan,
  viec,
} from '../../server/edu/permissions.js';
import {
  MY_BRANCHES,
  MY_CLASSES,
  MY_SESSIONS,
} from '../../server/edu/record-access.js';

/**
 * The five permission sets of NocoEdu. They are initial, editable configuration: an administrator may change them in
 * the permission pages afterwards, and the seed never overwrites a set that already exists. None is assigned to
 * anybody here — roles are given to named people in User management.
 *
 * Scopes: `allRecords` (built in), `edu.myBranches` (branches the user manages), `edu.myClasses` (classes the user
 * teaches). Each composite has one data scope named `data` (levelUp also `history`; ext `student`, `class`, `parent`).
 */
const page = (id: string) => ({
  resource: { type: 'page' as const, id },
  actions: [{ action: 'access' }],
});

const ALL = 'allRecords';

// The books page was added after the first seed ran: it and its grant are the last ones of every set that has them
// (`202611130003_edu_sach_grant` appends them in this order).
const everyPage = Object.entries(PAGES)
  .filter(
    ([key]) =>
      key !== 'sach' &&
      key !== 'phatSach' &&
      key !== 'tuyenSinh' &&
      key !== 'hoSoGv' &&
      key !== 'heThong' &&
      key !== 'chuongTrinh' &&
      key !== 'kienThuc' &&
      key !== 'kiemTra' &&
      key !== 'soQuy' &&
      key !== 'bangGia' &&
      key !== 'phanAnh' &&
      key !== 'chamSoc' &&
      key !== 'luatNhac' &&
      key !== 'suKien' &&
      key !== 'hocThu' &&
      key !== 'marketing' &&
      key !== 'gopTrung' &&
      key !== 'baiTapCo' &&
      key !== 'viec',
  )
  .map(([, id]) => page(id));
const sachPage = page(PAGES.sach);
// The handouts page came after the books page: `202611140002_edu_phat_sach_grant` appends it after the books grants.
const phatSachPage = page(PAGES.phatSach);
// The admissions page came last: `202611140004_edu_tuyen_sinh_grant`.
const tuyenSinhPage = page(PAGES.tuyenSinh);
// The coach profile page is the last: `202611140005_edu_ho_so_gv_grant` (administrator only).
const hoSoGvPage = page(PAGES.hoSoGv);
// The backup page is the last: `202611170001_edu_he_thong_grant` (administrator only).
const heThongPage = page(PAGES.heThong);
// The curriculum and knowledge pages come last: `202611180005_edu_kien_thuc_grant` (GĐ 4).
const chuongTrinhPage = page(PAGES.chuongTrinh);
const kienThucPage = page(PAGES.kienThuc);
// The tests page is the last: `202611180006_edu_kiem_tra_grant` (GĐ 5). The accountant has neither it nor its grant.
const kiemTraPage = page(PAGES.kiemTra);
// The cash book page is the last: `202612090001_edu_so_quy_grant` (L2-1). The coach has neither it nor its grant.
const soQuyPage = page(PAGES.soQuy);
// The price list page is the last: `202612090004_edu_bang_gia_grant` (L3-1). The coach has neither it nor its grant.
const bangGiaPage = page(PAGES.bangGia);
// The complaints page is the last: `202612110009_edu_phan_anh_grant` (D2-07). The coach has neither it nor its grant.
const phanAnhPage = page(PAGES.phanAnh);
// The care queue page is the last: `202612110011_edu_cham_soc_page_grant` (D2-04b). The coach has no access.
const chamSocPage = page(PAGES.chamSoc);
// The reminder rules page is the last: `202612110012_edu_luat_nhac_grant` (D2-08). Administrator only.
const luatNhacPage = page(PAGES.luatNhac);
// The events page is the last: `202612110016_edu_su_kien_grant` (D2-10a). The accountant has neither it nor its grant.
const suKienPage = page(PAGES.suKien);
// The trial lessons page is the last: `202612110017_edu_hoc_thu_page_grant` (D2-02b).
const hocThuPage = page(PAGES.hocThu);
// The campaigns page is the last: `202612110019_edu_marketing_grant` (D2-09).
const marketingPage = page(PAGES.marketing);
// The duplicate parents page comes after the campaigns: `202612110021_edu_gop_trung_grant` (D2-05). Administrator only.
const gopTrungPage = page(PAGES.gopTrung);
// The exercise library is the last: `202612110024_edu_bai_tap_co_grant` (D3-05a). The accountant has neither.
const baiTapCoPage = page(PAGES.baiTapCo);
// The club's to-do list is the last: `202612120011_edu_viec_grant` (E-01), the page then `edu.viec`, in every set but the
// API one.
const viecPage = page(PAGES.viec);
const baiTapCoGrant = baiTapCo.reference().grant({
  view: { bai: ALL, bo: ALL, muc: ALL },
  manage: { bai: ALL, bo: ALL, muc: ALL },
});

// Saving one's own table settings: `202612070001_edu_table_views_grant` (not the coach set).
const tableViewsCustomize = {
  resource: { type: 'tableViews' as const, id: 'tableViews' },
  actions: [{ action: 'customize' }],
};

export const eduQuanTri = definePermissionSet('edu_quan_tri')
  .title('NocoEdu - Quản trị')
  .grant(...everyPage)
  .grant(coSo.reference().grant({ view: { data: ALL }, manage: { data: ALL } }))
  .grant(
    coSoQuanLy
      .reference()
      .grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(lop.reference().grant({ view: { data: ALL }, manage: { data: ALL } }))
  .grant(
    lopLich.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(
    hocVien.reference().grant({
      view: { data: ALL },
      manage: { data: ALL },
      updateNote: { data: ALL },
      levelUp: { data: ALL, history: ALL },
      import: {
        data: ALL,
        branches: ALL,
        classes: ALL,
        parents: ALL,
      },
      export: {
        data: ALL,
        branches: ALL,
        classes: ALL,
        parents: ALL,
        links: ALL,
      },
    }),
  )
  .grant(
    phuHuynh.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(
    lienKet.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(
    dongY.reference().grant({ view: { data: ALL }, record: { data: ALL } }),
  )
  .grant(
    buoiHoc.reference().grant({
      view: { data: ALL },
      manage: { data: ALL },
      nghi: { data: ALL },
      assignTeacher: { data: ALL },
      assignTeacherMarked: { data: ALL },
    }),
  )
  .grant(
    diemDanh.reference().grant({ view: { data: ALL }, record: { data: ALL } }),
  )
  .grant(
    goiHoc.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(
    thanhToan.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(soDu.reference().grant({ view: { data: ALL } }))
  .grant(
    nhanXet.reference().grant({
      view: { data: ALL },
      write: { data: ALL },
      // Releasing a comment to the parents (D4-02): `202612110030_edu_nhan_xet_phat_hanh_grant`.
      publish: { data: ALL },
    }),
  )
  .grant(baoCao.reference().grant({ export: { data: ALL } }))
  .grant(sachPage)
  .grant(sach.reference().grant({ view: { data: ALL }, manage: { data: ALL } }))
  .grant(phatSachPage)
  .grant(
    phatSach.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(tuyenSinhPage)
  .grant(
    tuyenSinh.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(hoSoGvPage)
  .grant(
    hoSoGv.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(sachHoc.reference().grant({ view: { data: ALL } }))
  // Backup and restore of the whole database: the administrator only (`202611170001_edu_he_thong_grant`).
  .grant(heThongPage)
  .grant(
    heThong
      .reference()
      .grant({ backup: { data: ALL }, restore: { data: ALL } }),
  )
  // Groups of level inside a class (GĐ 3): `202611180003_edu_lop_nhom_grant`.
  .grant(
    lopNhom.reference().grant({
      view: { data: ALL },
      manage: { data: ALL },
      // The move history of a student: `202611180004_edu_lop_nhom_history_grant`.
      history: { data: ALL },
    }),
  )
  // The curriculum and the knowledge matrix (GĐ 4): `202611180005_edu_kien_thuc_grant`.
  .grant(chuongTrinhPage, kienThucPage)
  .grant(
    chuongTrinh.reference().grant({
      view: { chuDe: ALL, kyNang: ALL },
      manage: { chuDe: ALL, kyNang: ALL },
    }),
  )
  .grant(
    kienThuc.reference().grant({
      view: { data: ALL, taught: ALL },
      record: { data: ALL, taught: ALL },
    }),
  )
  // The tests of a level (GĐ 5): `202611180006_edu_kiem_tra_grant`.
  .grant(kiemTraPage)
  .grant(
    kiemTra.reference().grant({
      view: { bai: ALL, ketQua: ALL },
      manage: { bai: ALL, ketQua: ALL, mucDo: ALL },
    }),
  )
  .grant(tableViewsCustomize)
  // The cash book (L2-1): `202612090001_edu_so_quy_grant`.
  .grant(soQuyPage)
  .grant(
    soQuy.reference().grant({
      view: { quy: ALL, entry: ALL },
      manage: { quy: ALL, entry: ALL },
      void: { quy: ALL, entry: ALL },
    }),
  )
  // The price list (L3-1): the administrator sets prices: `202612090004_edu_bang_gia_grant`.
  .grant(bangGiaPage)
  .grant(
    bangGia
      .reference()
      .grant({ view: { bangGia: ALL }, manage: { bangGia: ALL } }),
  )
  // Voiding a payment (L3-2): the administrator alone: `202612090005_edu_thanh_toan_huy_grant`.
  .grant(thanhToanHuy.reference().grant({ void: { data: ALL } }))
  // Turning an overdue 40 into a 20 (L3-4): `202612100002_edu_goi_hoc_chuyen_grant`.
  .grant(goiHocChuyen.reference().grant({ convert: { data: ALL } }))
  // Adjusting the sessions of a student (D1-01): administrator and accountant, `202612110001_edu_so_du_dieu_chinh_grant`.
  .grant(
    soDuDieuChinh.reference().grant({ adjust: { data: ALL, students: ALL } }),
  )
  // The care log (D2-01): `202612110002_edu_cham_soc_grant`.
  .grant(
    chamSoc.reference().grant({ view: { data: ALL }, record: { data: ALL } }),
  )
  // Voiding a package sold by mistake (D1-06a): the administrator alone, `202612110003_edu_goi_hoc_huy_grant`.
  .grant(goiHocHuy.reference().grant({ void: { data: ALL } }))
  // The status history (D2-06): `202612110004_edu_trang_thai_hv_grant`. Seeds apply in the order of their names.
  .grant(trangThaiHv.reference().grant({ view: { data: ALL } }))
  // The pay of the coaches (L5-1, L5-2): the administrator views, adjusts and closes: `202612110005_edu_luong_grant`.
  .grant(
    luong.reference().grant({
      view: { data: ALL },
      manage: { data: ALL },
      finalize: { data: ALL },
    }),
  )
  // The demands to pay (D1-09a): `202612110006_edu_de_nghi_thu_grant`.
  .grant(
    deNghiThu.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  // The freeze of the sessions (L4-1): `202612110007_edu_bao_luu_grant`.
  .grant(
    baoLuu.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  // The waiting list (L4-3): `202612110008_edu_cho_xep_lop_grant`.
  .grant(
    choXepLop.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  // Complaints (D2-07): the administrator does it all: `202612110009_edu_phan_anh_grant`.
  .grant(phanAnhPage)
  .grant(
    phanAnh.reference().grant({
      view: { data: ALL },
      record: { data: ALL },
      downgrade: { data: ALL },
    }),
  )
  // The care queue page (D2-04b): `202612110011_edu_cham_soc_page_grant`.
  .grant(chamSocPage)
  // The reminder rules (D2-08): only the administrator reads and changes them: `202612110012_edu_luat_nhac_grant`.
  .grant(luatNhacPage)
  .grant(
    luatNhac
      .reference()
      .grant({ view: { luatNhac: ALL }, manage: { luatNhac: ALL } }),
  )
  // The trial lessons (D2-02a): `202612110014_edu_hoc_thu_grant`.
  .grant(
    hocThu.reference().grant({
      view: { data: ALL },
      manage: { data: ALL },
      ghiNhanXet: { data: ALL },
    }),
  )
  // The events (D2-10a): `202612110016_edu_su_kien_grant`.
  .grant(suKienPage)
  .grant(
    suKien.reference().grant({
      view: { data: ALL, dangKy: ALL },
      manage: { data: ALL, dangKy: ALL },
      checkIn: { data: ALL, dangKy: ALL },
    }),
  )
  // The trial lessons page (D2-02b): `202612110017_edu_hoc_thu_page_grant`.
  .grant(hocThuPage)
  // The marketing campaigns (D2-09): `202612110019_edu_marketing_grant`.
  .grant(marketingPage)
  .grant(
    marketing.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  // Merging duplicate parents (D2-05), administrator only (decision 12): `202612110021_edu_gop_trung_grant`.
  .grant(gopTrungPage)
  .grant(
    gopTrung.reference().grant({
      view: { data: ALL, parents: ALL },
      merge: { data: ALL, parents: ALL },
    }),
  )
  // The exercise library (D3-05a): `202612110024_edu_bai_tap_co_grant`.
  .grant(baiTapCoPage)
  .grant(baiTapCoGrant)
  // Homework by link (D3-06): `202612110029_edu_btvn_grant`.
  .grant(
    btvn.reference().grant({
      view: { lop: ALL, hocVien: ALL },
      manage: { lop: ALL, hocVien: ALL },
    }),
  )
  // The parent portal (D4-01a): `202612110051_edu_cong_phu_huynh_grant`.
  .grant(
    congPhuHuynh.reference().grant({
      view: { data: ALL, parents: ALL },
      manage: { data: ALL, parents: ALL, students: ALL },
    }),
  )
  // Renewal requests of parents (D4-05): `202612110071_edu_gia_han_grant`.
  .grant(
    giaHan.reference().grant({ view: { data: ALL }, process: { data: ALL } }),
  )
  // Level-up certificates (D4-06): `202612110091_edu_chung_nhan_grant`.
  .grant(
    chungNhan.reference().grant({
      view: { data: ALL, levelUps: ALL, students: ALL },
      manage: { data: ALL, levelUps: ALL, students: ALL },
      revoke: { data: ALL },
    }),
  )
  // The to-do list (E-01): every task: `202612120011_edu_viec_grant`.
  .grant(viecPage)
  .grant(
    viec.reference().grant({
      use: { data: ALL },
      assign: { data: ALL },
      view: { data: ALL },
    }),
  )
  // Correcting the day money was received: administrator and accountant, `202612140002_edu_thanh_toan_sua_ngay_grant`.
  .grant(thanhToanSuaNgay.reference().grant({ editDate: { data: ALL } }))
  // The lead pool of a branch (G5): every branch, `202612160021_edu_kho_lead_grant`.
  .grant(
    khoLead.reference().grant({ nhan: { data: ALL }, giao: { data: ALL } }),
  )
  .build();

export const eduQuanLyCoSo = definePermissionSet('edu_quan_ly_co_so')
  .title('NocoEdu - Quản lý cơ sở')
  .grant(...everyPage)
  // A branch manager reads their branch; creating or editing branches is for administrators.
  .grant(coSo.reference().grant({ view: { data: MY_BRANCHES } }))
  .grant(
    lop
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  .grant(
    lopLich
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  .grant(
    hocVien.reference().grant({
      view: { data: MY_BRANCHES },
      manage: { data: MY_BRANCHES },
      updateNote: { data: MY_BRANCHES },
      levelUp: { data: MY_BRANCHES, history: MY_BRANCHES },
      import: {
        data: MY_BRANCHES,
        branches: MY_BRANCHES,
        classes: MY_BRANCHES,
        parents: MY_BRANCHES,
      },
      export: {
        data: MY_BRANCHES,
        branches: MY_BRANCHES,
        classes: MY_BRANCHES,
        parents: MY_BRANCHES,
        links: MY_BRANCHES,
      },
    }),
  )
  .grant(
    phuHuynh
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  .grant(
    lienKet
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  .grant(
    dongY
      .reference()
      .grant({ view: { data: MY_BRANCHES }, record: { data: MY_BRANCHES } }),
  )
  .grant(
    buoiHoc.reference().grant({
      view: { data: MY_BRANCHES },
      manage: { data: MY_BRANCHES },
      nghi: { data: MY_BRANCHES },
      assignTeacher: { data: MY_BRANCHES },
    }),
  )
  .grant(
    diemDanh
      .reference()
      .grant({ view: { data: MY_BRANCHES }, record: { data: MY_BRANCHES } }),
  )
  .grant(
    goiHoc
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  .grant(
    thanhToan
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  .grant(soDu.reference().grant({ view: { data: MY_BRANCHES } }))
  .grant(
    nhanXet.reference().grant({
      view: { data: MY_BRANCHES },
      write: { data: MY_BRANCHES },
      // Releasing a comment to the parents (D4-02): `202612110030_edu_nhan_xet_phat_hanh_grant`.
      publish: { data: MY_BRANCHES },
    }),
  )
  .grant(baoCao.reference().grant({ export: { data: MY_BRANCHES } }))
  .grant(sachPage)
  .grant(sach.reference().grant({ view: { data: ALL } }))
  .grant(phatSachPage)
  .grant(
    phatSach.reference().grant({
      view: { data: MY_BRANCHES },
      manage: { data: MY_BRANCHES },
    }),
  )
  .grant(tuyenSinhPage)
  .grant(
    tuyenSinh.reference().grant({
      view: { data: MY_BRANCHES },
      manage: { data: MY_BRANCHES },
    }),
  )
  .grant(sachHoc.reference().grant({ view: { data: MY_BRANCHES } }))
  // Groups of level inside a class (GĐ 3): `202611180003_edu_lop_nhom_grant`.
  .grant(
    lopNhom.reference().grant({
      view: { data: MY_BRANCHES },
      manage: { data: MY_BRANCHES },
      // The move history of a student: `202611180004_edu_lop_nhom_history_grant`.
      history: { data: MY_BRANCHES },
    }),
  )
  // The curriculum is read-only for a branch manager; the knowledge matrix is theirs over their branches.
  .grant(chuongTrinhPage, kienThucPage)
  .grant(chuongTrinh.reference().grant({ view: { chuDe: ALL, kyNang: ALL } }))
  .grant(
    kienThuc.reference().grant({
      view: { data: MY_BRANCHES, taught: MY_BRANCHES },
      record: { data: MY_BRANCHES, taught: MY_BRANCHES },
    }),
  )
  .grant(kiemTraPage)
  .grant(
    kiemTra.reference().grant({
      view: { bai: MY_BRANCHES, ketQua: MY_BRANCHES },
      manage: { bai: MY_BRANCHES, ketQua: MY_BRANCHES, mucDo: MY_BRANCHES },
    }),
  )
  .grant(tableViewsCustomize)
  // The cash book (L2-1): a branch manager sees and records the funds of their branches, never cancels.
  .grant(soQuyPage)
  .grant(
    soQuy.reference().grant({
      view: { quy: MY_BRANCHES, entry: MY_BRANCHES },
      manage: { quy: MY_BRANCHES, entry: MY_BRANCHES },
    }),
  )
  // The price list (L3-1): a branch manager reads it to sell a package.
  .grant(bangGiaPage)
  .grant(bangGia.reference().grant({ view: { bangGia: ALL } }))
  .grant(goiHocChuyen.reference().grant({ convert: { data: MY_BRANCHES } }))
  // The care log of the branch (D2-01): `202612110002_edu_cham_soc_grant`.
  .grant(
    chamSoc
      .reference()
      .grant({ view: { data: MY_BRANCHES }, record: { data: MY_BRANCHES } }),
    trangThaiHv.reference().grant({ view: { data: MY_BRANCHES } }),
  )
  // The demands to pay of the branch (D1-09a): the manager reads, the accountant makes them.
  .grant(deNghiThu.reference().grant({ view: { data: MY_BRANCHES } }))
  // The freeze of the sessions of the branch (L4-1): the manager makes and resumes them.
  .grant(
    baoLuu
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  // The waiting list of the branch (L4-3): the manager puts students on it and places them in a class.
  .grant(
    choXepLop
      .reference()
      .grant({ view: { data: MY_BRANCHES }, manage: { data: MY_BRANCHES } }),
  )
  // Complaints (D2-07): a branch manager sees and records those of their branches: `202612110009_edu_phan_anh_grant`.
  .grant(phanAnhPage)
  .grant(
    phanAnh.reference().grant({
      view: { data: MY_BRANCHES },
      record: { data: MY_BRANCHES },
      downgrade: { data: MY_BRANCHES },
    }),
  )
  // The care queue page (D2-04b): `202612110011_edu_cham_soc_page_grant`.
  .grant(chamSocPage)
  // The trial lessons of the branch (D2-02a): `202612110014_edu_hoc_thu_grant`.
  .grant(
    hocThu.reference().grant({
      view: { data: MY_BRANCHES },
      manage: { data: MY_BRANCHES },
      ghiNhanXet: { data: MY_BRANCHES },
    }),
  )
  // The events (D2-10a): `202612110016_edu_su_kien_grant`.
  .grant(suKienPage)
  .grant(
    suKien.reference().grant({
      view: { data: MY_BRANCHES, dangKy: MY_BRANCHES },
      manage: { data: MY_BRANCHES, dangKy: MY_BRANCHES },
      checkIn: { data: MY_BRANCHES, dangKy: MY_BRANCHES },
    }),
  )
  // The trial lessons page (D2-02b): `202612110017_edu_hoc_thu_page_grant`.
  .grant(hocThuPage)
  // The marketing campaigns (D2-09): `202612110019_edu_marketing_grant`.
  .grant(marketingPage)
  .grant(marketing.reference().grant({ view: { data: MY_BRANCHES } }))
  // The exercise library (D3-05a): `202612110024_edu_bai_tap_co_grant`.
  .grant(baiTapCoPage)
  .grant(baiTapCoGrant)
  // Homework by link (D3-06): `202612110029_edu_btvn_grant`.
  .grant(
    btvn.reference().grant({
      view: { lop: MY_BRANCHES, hocVien: MY_BRANCHES },
      manage: { lop: MY_BRANCHES, hocVien: MY_BRANCHES },
    }),
  )
  // The parent portal (D4-01a): `202612110051_edu_cong_phu_huynh_grant`.
  .grant(
    congPhuHuynh.reference().grant({
      view: { data: MY_BRANCHES, parents: MY_BRANCHES },
      manage: {
        data: MY_BRANCHES,
        parents: MY_BRANCHES,
        students: MY_BRANCHES,
      },
    }),
  )
  // Renewal requests of parents (D4-05): `202612110071_edu_gia_han_grant`.
  .grant(
    giaHan.reference().grant({
      view: { data: MY_BRANCHES },
      process: { data: MY_BRANCHES },
    }),
  )
  // Level-up certificates (D4-06): `202612110091_edu_chung_nhan_grant`.
  .grant(
    chungNhan.reference().grant({
      view: {
        data: MY_BRANCHES,
        levelUps: MY_BRANCHES,
        students: MY_BRANCHES,
      },
      manage: {
        data: MY_BRANCHES,
        levelUps: MY_BRANCHES,
        students: MY_BRANCHES,
      },
    }),
  )
  // The to-do list (E-01): the tasks of their branches: `202612120011_edu_viec_grant`.
  .grant(viecPage)
  .grant(
    viec.reference().grant({
      use: { data: ALL },
      assign: { data: MY_BRANCHES },
      view: { data: MY_BRANCHES },
    }),
  )
  // The lead pool of a branch (G5): their own branches, `202612160021_edu_kho_lead_grant`.
  .grant(
    khoLead.reference().grant({
      nhan: { data: MY_BRANCHES },
      giao: { data: MY_BRANCHES },
    }),
  )
  .build();

export const eduHlv = definePermissionSet('edu_hlv')
  .title('NocoEdu - Huấn luyện viên')
  .grant(
    page(PAGES.lop),
    page(PAGES.hocVien),
    page(PAGES.diemDanh),
    page(PAGES.nhanXet),
    page(PAGES.baoCao),
  )
  .grant(coSo.reference().grant({ view: { data: MY_CLASSES } }))
  .grant(lop.reference().grant({ view: { data: MY_CLASSES } }))
  .grant(lopLich.reference().grant({ view: { data: MY_CLASSES } }))
  .grant(
    hocVien.reference().grant({
      view: { data: MY_SESSIONS },
      updateNote: { data: MY_CLASSES },
      levelUp: { data: MY_CLASSES, history: MY_CLASSES },
    }),
  )
  .grant(
    buoiHoc
      .reference()
      .grant({ view: { data: MY_SESSIONS }, manage: { data: MY_CLASSES } }),
  )
  .grant(
    diemDanh
      .reference()
      .grant({ view: { data: MY_SESSIONS }, record: { data: MY_SESSIONS } }),
  )
  .grant(soDu.reference().grant({ view: { data: MY_CLASSES } }))
  .grant(
    nhanXet.reference().grant({
      view: { data: MY_CLASSES },
      write: { data: MY_CLASSES },
    }),
  )
  .grant(sachPage)
  .grant(sach.reference().grant({ view: { data: ALL } }))
  .grant(sachHoc.reference().grant({ view: { data: MY_CLASSES } }))
  // Groups of level inside a class (GĐ 3): `202611180003_edu_lop_nhom_grant`.
  .grant(
    lopNhom.reference().grant({
      view: { data: MY_CLASSES },
      manage: { data: MY_CLASSES },
      // The move history of a student: `202611180004_edu_lop_nhom_history_grant`.
      history: { data: MY_CLASSES },
    }),
  )
  .grant(chuongTrinhPage, kienThucPage)
  .grant(chuongTrinh.reference().grant({ view: { chuDe: ALL, kyNang: ALL } }))
  .grant(
    kienThuc.reference().grant({
      view: { data: MY_CLASSES, taught: MY_CLASSES },
      record: { data: MY_CLASSES, taught: MY_CLASSES },
    }),
  )
  .grant(kiemTraPage)
  .grant(
    kiemTra.reference().grant({
      view: { bai: MY_CLASSES, ketQua: MY_CLASSES },
      manage: { bai: MY_CLASSES, ketQua: MY_CLASSES, mucDo: MY_CLASSES },
    }),
  )
  // The trial lessons of the coach's classes (D2-02a): see them and write a note, never the contact or the phone.
  .grant(
    hocThu.reference().grant({
      view: { data: MY_CLASSES },
      ghiNhanXet: { data: MY_CLASSES },
    }),
  )
  // The events (D2-10a): `202612110016_edu_su_kien_grant`.
  .grant(suKienPage)
  .grant(
    suKien.reference().grant({
      view: { data: MY_CLASSES, dangKy: MY_CLASSES },
      checkIn: { data: MY_CLASSES, dangKy: MY_CLASSES },
    }),
  )
  // The trial lessons page (D2-02b): `202612110017_edu_hoc_thu_page_grant`.
  .grant(hocThuPage)
  // The exercise library (D3-05a): `202612110024_edu_bai_tap_co_grant`.
  .grant(baiTapCoPage)
  .grant(baiTapCoGrant)
  // Homework by link (D3-06): `202612110029_edu_btvn_grant`.
  .grant(
    btvn.reference().grant({
      view: { lop: MY_CLASSES, hocVien: MY_CLASSES },
      manage: { lop: MY_CLASSES, hocVien: MY_CLASSES },
    }),
  )
  // Level-up certificates (D4-06), the coach only sees them: `202612110091_edu_chung_nhan_grant`.
  .grant(
    chungNhan.reference().grant({
      view: { data: MY_CLASSES, levelUps: MY_CLASSES, students: MY_CLASSES },
    }),
  )
  // The to-do list (E-01): only their own tasks, never given to somebody else: `202612120011_edu_viec_grant`.
  .grant(viecPage)
  .grant(
    viec.reference().grant({
      use: { data: ALL },
    }),
  )
  .build();

export const eduKeToan = definePermissionSet('edu_ke_toan')
  .title('NocoEdu - Kế toán')
  .grant(
    page(PAGES.coSo),
    page(PAGES.lop),
    page(PAGES.hocVien),
    page(PAGES.phuHuynh),
    page(PAGES.hocPhi),
    page(PAGES.baoCao),
  )
  .grant(coSo.reference().grant({ view: { data: ALL } }))
  .grant(lop.reference().grant({ view: { data: ALL } }))
  .grant(lopLich.reference().grant({ view: { data: ALL } }))
  .grant(hocVien.reference().grant({ view: { data: ALL } }))
  .grant(phuHuynh.reference().grant({ view: { data: ALL } }))
  .grant(lienKet.reference().grant({ view: { data: ALL } }))
  .grant(buoiHoc.reference().grant({ view: { data: ALL } }))
  .grant(diemDanh.reference().grant({ view: { data: ALL } }))
  .grant(
    goiHoc.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(
    thanhToan.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  .grant(soDu.reference().grant({ view: { data: ALL } }))
  .grant(baoCao.reference().grant({ export: { data: ALL } }))
  .grant(sachPage)
  .grant(sach.reference().grant({ view: { data: ALL } }))
  .grant(phatSachPage)
  .grant(phatSach.reference().grant({ view: { data: ALL } }))
  .grant(sachHoc.reference().grant({ view: { data: ALL } }))
  // Groups of level inside a class (GĐ 3): `202611180003_edu_lop_nhom_grant`.
  .grant(lopNhom.reference().grant({ view: { data: ALL } }))
  // The accountant may read the curriculum, nothing of what a student has learned.
  .grant(chuongTrinhPage)
  .grant(chuongTrinh.reference().grant({ view: { chuDe: ALL, kyNang: ALL } }))
  .grant(tableViewsCustomize)
  // The cash book (L2-1): the accountant keeps it, including cancelling an entry: `202612090001_edu_so_quy_grant`.
  .grant(soQuyPage)
  .grant(
    soQuy.reference().grant({
      view: { quy: ALL, entry: ALL },
      manage: { quy: ALL, entry: ALL },
      void: { quy: ALL, entry: ALL },
    }),
  )
  // The price list (L3-1): the accountant reads it to sell a package.
  .grant(bangGiaPage)
  .grant(bangGia.reference().grant({ view: { bangGia: ALL } }))
  .grant(
    soDuDieuChinh.reference().grant({ adjust: { data: ALL, students: ALL } }),
  )
  // The care log (D2-01): the accountant reads and writes it for every branch: `202612110002_edu_cham_soc_grant`.
  .grant(
    chamSoc.reference().grant({ view: { data: ALL }, record: { data: ALL } }),
    trangThaiHv.reference().grant({ view: { data: ALL } }),
  )
  // The pay of the coaches (L5-1): the accountant reads the work and the pay: `202612110005_edu_luong_grant`.
  .grant(luong.reference().grant({ view: { data: ALL } }))
  // The demands to pay (D1-09a): `202612110006_edu_de_nghi_thu_grant`.
  .grant(
    deNghiThu.reference().grant({ view: { data: ALL }, manage: { data: ALL } }),
  )
  // Complaints (D2-07): the accountant only reads: `202612110009_edu_phan_anh_grant`.
  .grant(phanAnhPage)
  .grant(phanAnh.reference().grant({ view: { data: ALL } }))
  // The care queue page (D2-04b): the accountant sees the items of the sources they read: `202612110011_edu_cham_soc_page_grant`.
  .grant(chamSocPage)
  // The marketing campaigns (D2-09): `202612110019_edu_marketing_grant`.
  .grant(marketingPage)
  .grant(marketing.reference().grant({ view: { data: ALL } }))
  // The parent portal (D4-01a), the accountant only sees who has a link: `202612110051_edu_cong_phu_huynh_grant`.
  .grant(congPhuHuynh.reference().grant({ view: { data: ALL, parents: ALL } }))
  // Renewal requests of parents (D4-05): `202612110071_edu_gia_han_grant`.
  .grant(
    giaHan.reference().grant({ view: { data: ALL }, process: { data: ALL } }),
  )
  // The to-do list (E-01): their own tasks, may give one to somebody: `202612120011_edu_viec_grant`.
  .grant(viecPage)
  .grant(
    viec.reference().grant({
      use: { data: ALL },
      assign: { data: ALL },
    }),
  )
  // Correcting the day money was received: administrator and accountant, `202612140002_edu_thanh_toan_sua_ngay_grant`.
  .grant(thanhToanSuaNgay.reference().grant({ editDate: { data: ALL } }))
  .build();

export const eduApiDoc = definePermissionSet('edu_api_doc')
  .title('NocoEdu - API chỉ đọc cho ứng dụng khác')
  .grant(
    ext.reference().grant({
      readStudents: { student: ALL, class: ALL },
      readParents: { parent: ALL },
    }),
  )
  .build();

// The AI assistant account, reading and writing apart: `202612170001_edu_bot_grant`.
export const eduBot = definePermissionSet('edu_bot')
  .title('NocoEdu - Trợ lý AI (đọc)')
  .grant({
    resource: { type: 'settings', id: 'mcpServer.configuration' },
    actions: [{ action: 'use' }],
  })
  .grant({
    resource: { type: 'settings', id: BOT_RESOURCE_ID },
    actions: [{ action: 'read' }],
  })
  .build();

export const eduBotGhi = definePermissionSet('edu_bot_ghi')
  .title('NocoEdu - Trợ lý AI (ghi)')
  .grant({
    resource: { type: 'settings', id: BOT_RESOURCE_ID },
    actions: [{ action: 'write' }],
  })
  .build();

export const EDU_PERMISSION_SETS = [
  eduQuanTri,
  eduQuanLyCoSo,
  eduHlv,
  eduKeToan,
  eduApiDoc,
  eduBot,
  eduBotGhi,
] as const;
