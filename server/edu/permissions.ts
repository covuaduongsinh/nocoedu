import { defineCompositeResource } from '@nocobase/authorization/core';
import { defineDatabasePermission } from '@nocobase/app-plugin-authorization/server';

/**
 * Business permission model of NocoEdu. Code defines what each action may read and write; the permission sets
 * seeded by `database/main/seeds` choose who holds an action and over which records (`edu.all`, `edu.myBranches`,
 * `edu.myClasses`). Nothing here grants access to anybody.
 */

export const COLLECTIONS = {
  coSo: { name: 'eduCoSo', title: 'Cơ sở' },
  coSoQuanLy: { name: 'eduCoSoQuanLy', title: 'Người quản lý cơ sở' },
  lop: { name: 'eduLop', title: 'Lớp' },
  lopLich: { name: 'eduLopLich', title: 'Lịch học của lớp' },
  hocVien: { name: 'eduHocVien', title: 'Học viên' },
  lenCap: { name: 'eduHocVienLenCap', title: 'Lịch sử lên cấp' },
  phuHuynh: { name: 'eduPhuHuynh', title: 'Phụ huynh' },
  lienKet: { name: 'eduHocVienPhuHuynh', title: 'Phụ huynh của học viên' },
  dongY: { name: 'eduDongY', title: 'Đồng ý của phụ huynh' },
  buoiHoc: { name: 'eduBuoiHoc', title: 'Buổi học' },
  diemDanh: { name: 'eduDiemDanh', title: 'Điểm danh' },
  goiHoc: { name: 'eduGoiHoc', title: 'Gói buổi' },
  thanhToan: { name: 'eduThanhToan', title: 'Thanh toán' },
  soDuNhatKy: { name: 'eduSoDuNhatKy', title: 'Nhật ký số dư buổi' },
  nhanXetThang: { name: 'eduNhanXetThang', title: 'Nhận xét tháng' },
  xuatDuLieu: { name: 'eduXuatDuLieuNhatKy', title: 'Nhật ký xuất dữ liệu' },
  sach: { name: 'eduSach', title: 'Sách' },
  phatSach: { name: 'eduPhatSach', title: 'Phát sách' },
  lienHe: { name: 'eduLienHe', title: 'Liên hệ tuyển sinh' },
  hoSoGv: { name: 'eduHoSoGv', title: 'Hồ sơ giáo viên' },
  sachHoc: { name: 'eduSachHoc', title: 'Sách đã và đang học' },
  lopNhom: { name: 'eduLopNhom', title: 'Nhóm trong lớp' },
  chuyenNhom: {
    name: 'eduHocVienChuyenNhom',
    title: 'Lịch sử chuyển nhóm',
  },
  chuDe: { name: 'eduChuDe', title: 'Chủ đề kiến thức' },
  kyNang: { name: 'eduKyNang', title: 'Kỹ năng' },
  buoiKyNang: { name: 'eduBuoiHocKyNang', title: 'Kỹ năng đã dạy trong buổi' },
  hocVienKyNang: { name: 'eduHocVienKyNang', title: 'Mức nắm kỹ năng' },
  baiKiemTra: { name: 'eduBaiKiemTra', title: 'Bài kiểm tra' },
  ketQuaKiemTra: { name: 'eduKetQuaKiemTra', title: 'Kết quả kiểm tra' },
  quy: { name: 'eduQuy', title: 'Quỹ' },
  soQuy: { name: 'eduSoQuy', title: 'Sổ quỹ' },
  bangGia: { name: 'eduBangGia', title: 'Bảng giá gói học' },
  tuongTac: { name: 'eduTuongTac', title: 'Tương tác chăm sóc' },
  deNghiThu: { name: 'eduDeNghiThu', title: 'Đề nghị thu' },
  baoLuu: { name: 'eduBaoLuu', title: 'Bảo lưu' },
  choXepLop: { name: 'eduChoXepLop', title: 'Danh sách chờ xếp lớp' },
  trangThaiHv: {
    name: 'eduHocVienTrangThai',
    title: 'Lịch sử trạng thái học viên',
  },
  chamCong: { name: 'eduChamCong', title: 'Công giáo viên' },
  phanAnh: { name: 'eduPhanAnh', title: 'Phản ánh của phụ huynh' },
  luatNhac: { name: 'eduLuatNhac', title: 'Luật nhắc việc' },
  hocThu: { name: 'eduHocThu', title: 'Học thử' },
  suKien: { name: 'eduSuKien', title: 'Sự kiện' },
  suKienDangKy: { name: 'eduSuKienDangKy', title: 'Đăng ký sự kiện' },
  chienDich: { name: 'eduChienDich', title: 'Chiến dịch marketing' },
  gopTrung: { name: 'eduGopTrung', title: 'Sổ gộp trùng phụ huynh' },
  baiTapCo: { name: 'eduBaiTapCo', title: 'Bài tập cờ' },
  boBaiTap: { name: 'eduBoBaiTap', title: 'Bộ bài tập cờ' },
  boBaiTapMuc: { name: 'eduBoBaiTapMuc', title: 'Bài trong bộ bài tập' },
  linkPhuHuynh: { name: 'eduLinkPhuHuynh', title: 'Link cổng phụ huynh' },
  yeuCauGiaHan: { name: 'eduYeuCauGiaHan', title: 'Yêu cầu gia hạn' },
  chungNhan: { name: 'eduChungNhan', title: 'Chứng nhận lên cấp' },
  viec: { name: 'eduViec', title: 'Việc cần xử lý' },
} as const;

export type CollectionKey = keyof typeof COLLECTIONS;

/** Fields a client may read and (separately) write, per collection. `id` is never writable. */
export const FIELDS = {
  coSo: {
    read: [
      'id',
      'ma',
      'ten',
      'diaChi',
      'nguoiPhuTrachId',
      'truBuoiVangCoPhep',
      'truVangKhongPhepTuNgay',
      'vangKhongBuTuNgay',
      'trangThai',
    ],
    write: [
      'ma',
      'ten',
      'diaChi',
      'nguoiPhuTrachId',
      'truBuoiVangCoPhep',
      'truVangKhongPhepTuNgay',
      'vangKhongBuTuNgay',
      'trangThai',
    ],
  },
  coSoQuanLy: {
    read: ['id', 'coSoId', 'userId'],
    write: ['coSoId', 'userId'],
  },
  lop: {
    read: [
      'id',
      'ma',
      'ten',
      'coSoId',
      'hlvId',
      'levelKey',
      'levelOrder',
      'trangThai',
      'siSoToiDa',
    ],
    write: [
      'ma',
      'ten',
      'coSoId',
      'hlvId',
      'levelKey',
      'levelOrder',
      'trangThai',
      'siSoToiDa',
    ],
    // What an edit may change: the main coach changes only through `/lop/moc/tao` (E-07), with the day it applies from.
    edit: [
      'ma',
      'ten',
      'coSoId',
      'levelKey',
      'levelOrder',
      'trangThai',
      'siSoToiDa',
    ],
  },
  lopLich: {
    read: ['id', 'lopId', 'thu', 'gioBatDau', 'gioKetThuc'],
    write: ['lopId', 'thu', 'gioBatDau', 'gioKetThuc'],
  },
  hocVien: {
    read: [
      'id',
      'ma',
      'hoTen',
      'namSinh',
      'levelKey',
      'levelOrder',
      'lopId',
      'coSoId',
      'trangThai',
      'ghiChuHlv',
      'soBuoiConLai',
      // The group changes only through `/hocVien/chuyenNhom` (and `/hocVien/chuyenLop` clears it).
      'nhomId',
    ],
    // The balance and the level are only changed by the services that keep their history.
    write: [
      'ma',
      'hoTen',
      'namSinh',
      'lopId',
      'coSoId',
      'trangThai',
      'ghiChuHlv',
      'levelKey',
      'levelOrder',
      'soBuoiConLai',
    ],
    // The class and the branch change through `/hocVien/chuyenLop`, which checks both stay in the caller's scope.
    edit: ['hoTen', 'namSinh', 'trangThai', 'ghiChuHlv'],
  },
  lenCap: {
    read: [
      'id',
      'hocVienId',
      'tuLevelKey',
      'denLevelKey',
      'ngay',
      'nguoiXacNhanId',
      'ghiChu',
    ],
    write: [
      'hocVienId',
      'tuLevelKey',
      'denLevelKey',
      'ngay',
      'nguoiXacNhanId',
      'ghiChu',
    ],
  },
  phuHuynh: {
    // `gopVaoId` (D2-05) is set only by `/gopTrung/gop`: readable so a list can leave the merged parents out.
    read: ['id', 'ma', 'hoTen', 'soDienThoai', 'zalo', 'ghiChu', 'gopVaoId'],
    write: ['ma', 'hoTen', 'soDienThoai', 'zalo', 'ghiChu'],
    edit: ['hoTen', 'soDienThoai', 'zalo', 'ghiChu'],
  },
  lienKet: {
    read: ['id', 'hocVienId', 'phuHuynhId', 'quanHe', 'lienHeChinh'],
    write: ['hocVienId', 'phuHuynhId', 'quanHe', 'lienHeChinh'],
  },
  dongY: {
    read: [
      'id',
      'hocVienId',
      'phuHuynhId',
      'mucDich',
      'dongY',
      'treDongY',
      'phienBanDieuKhoan',
      'thoiDiem',
      'kenh',
      'nguoiGhiNhanId',
      'rutLaiLuc',
      'lyDoRut',
    ],
    write: [
      'hocVienId',
      'phuHuynhId',
      'mucDich',
      'dongY',
      'treDongY',
      'phienBanDieuKhoan',
      'thoiDiem',
      'kenh',
      'nguoiGhiNhanId',
      'rutLaiLuc',
      'lyDoRut',
    ],
  },
  buoiHoc: {
    read: [
      'id',
      'lopId',
      'ngay',
      'gioBatDau',
      'gioKetThuc',
      'hlvId',
      'loai',
      'trangThai',
      'lyDoNghi',
      'nghiLuc',
      'buoiBuChoId',
      'buSauHan',
    ],
    write: [
      'lopId',
      'ngay',
      'gioBatDau',
      'gioKetThuc',
      'hlvId',
      'loai',
      'trangThai',
    ],
  },
  diemDanh: {
    read: [
      'id',
      'buoiHocId',
      'hocVienId',
      'trangThai',
      'daLamBtvn',
      'nhanXet',
      'soBuoiDaTru',
      'nguoiDiemDanhId',
    ],
    write: [
      'buoiHocId',
      'hocVienId',
      'trangThai',
      'daLamBtvn',
      'nhanXet',
      'soBuoiDaTru',
      'nguoiDiemDanhId',
    ],
  },
  goiHoc: {
    read: [
      'id',
      'hocVienId',
      'soBuoi',
      'donGia',
      'thanhTien',
      'ngayMua',
      'trangThai',
      'nguoiTaoId',
      'bangGiaId',
      'tienSach',
      'qua',
      'giaTriQua',
      'giaTriSachMien',
      'giaNgoaiBang',
      'lyDoGiaNgoai',
      // D1-06a: a package sold by mistake stays, marked `da_huy`, with who voided it and why.
      'lyDoHuy',
      'huyBoiId',
      'huyLuc',
    ],
    write: [
      'hocVienId',
      'soBuoi',
      'donGia',
      'thanhTien',
      'ngayMua',
      'trangThai',
      'nguoiTaoId',
      'bangGiaId',
      'tienSach',
      'qua',
      'giaTriQua',
      'giaTriSachMien',
      'giaNgoaiBang',
      'lyDoGiaNgoai',
    ],
  },
  thanhToan: {
    read: [
      'id',
      'goiHocId',
      'hocVienId',
      'coSoId',
      'soTien',
      'hinhThuc',
      'ngay',
      'thang',
      'noiDungCk',
      'nguoiGhiNhanId',
      'soPhieu',
      'trangThai',
      'lyDoHuy',
      'huyBoiId',
      'huyLuc',
    ],
    write: [
      'goiHocId',
      'hocVienId',
      'coSoId',
      'soTien',
      'hinhThuc',
      'ngay',
      'thang',
      'noiDungCk',
      'nguoiGhiNhanId',
    ],
  },
  nhanXetThang: {
    read: [
      'id',
      'hocVienId',
      'lopId',
      'hlvId',
      'thang',
      'noiDung',
      'trangThai',
      'phatHanhLuc',
      'nguoiPhatHanhId',
    ],
    // The status is not a field of `write`: only the `publish` action changes it (D4-02).
    write: ['hocVienId', 'lopId', 'hlvId', 'thang', 'noiDung'],
    publish: ['trangThai', 'phatHanhLuc', 'nguoiPhatHanhId'],
  },
  sach: {
    read: ['id', 'kyHieu', 'ten', 'giaBia', 'giaBan', 'trangThai'],
    write: ['kyHieu', 'ten', 'giaBia', 'giaBan', 'trangThai'],
  },
  phatSach: {
    read: [
      'id',
      'hocVienId',
      'sachId',
      'coSoId',
      'ngay',
      'uuDai',
      'tienSach',
      'ghiChu',
      'nguoiTaoId',
      'createdAt',
      'trangThai',
      'lyDoHuy',
    ],
    write: [
      'hocVienId',
      'sachId',
      'coSoId',
      'ngay',
      'uuDai',
      'tienSach',
      'ghiChu',
      'nguoiTaoId',
      'createdAt',
    ],
  },
  sachHoc: {
    read: ['id', 'hocVienId', 'sachId', 'trangThai'],
    write: [],
  },
  // The care log (D2-01): written only by `POST /tuongTac/ghi`, which sets the branch and the author on the server;
  // the log only grows (no update, no delete through a record API).
  tuongTac: {
    read: [
      'id',
      'coSoId',
      'lienHeId',
      'phuHuynhId',
      'hocVienId',
      'kenh',
      'chieu',
      'ketQua',
      'loai',
      'diemHaiLong',
      'noiDung',
      'ngay',
      'gio',
      'henLai',
      'nguoiGhiId',
      'createdAt',
    ],
    write: [
      'coSoId',
      'lienHeId',
      'phuHuynhId',
      'hocVienId',
      'kenh',
      'chieu',
      'ketQua',
      'loai',
      'diemHaiLong',
      'noiDung',
      'ngay',
      'gio',
      'henLai',
      'nguoiGhiId',
      'createdAt',
    ],
  },
  // The reminder rules (D2-08): written only by `/luatNhac/luu`; the administrator is the only one who reads them.
  luatNhac: {
    read: [
      'id',
      'loai',
      'batDat',
      'mocNgay',
      'nguoiNhan',
      'capNhatBoiId',
      'capNhatLuc',
    ],
    write: [],
  },
  // A complaint (D2-07): written only by the routes of `/phanAnh/*` (the deadline and the number are the server's). A coach
  // has no right to it: a complaint may be about the coach.
  phanAnh: {
    read: [
      'id',
      'ma',
      'coSoId',
      'phuHuynhId',
      'hocVienId',
      'lopId',
      'kenh',
      'noiDung',
      'mucDo',
      'trangThai',
      'nguyenNhan',
      'nguoiPhuTrachId',
      'ngay',
      'hanXuLy',
      'cachGiaiQuyet',
      'giaiQuyetLuc',
      'nangCapLuc',
      'diemHaiLong',
      'nguoiGhiId',
      'createdAt',
    ],
    write: [],
  },
  // A renewal request of a parent (D4-05): made by the portal, answered by `/giaHan/xuLy`; no record API writes it.
  yeuCauGiaHan: {
    read: [
      'id',
      'coSoId',
      'hocVienId',
      'phuHuynhId',
      'trangThai',
      'nguoiXuLyId',
      'ghiChuXuLy',
      'xuLyLuc',
      'createdAt',
    ],
    write: [],
  },
  // A level-up certificate (D4-06): written only by `/chungNhan/*`; no record API writes it. It holds no name.
  chungNhan: {
    read: [
      'id',
      'ma',
      'lenCapId',
      'hocVienId',
      'coSoId',
      'tuLevelKey',
      'denLevelKey',
      'ngayLenCap',
      'ngayCap',
      'nguoiCapId',
      'trangThai',
      'thuHoiLuc',
      'nguoiThuHoiId',
      'lyDoThuHoi',
      'createdAt',
    ],
    write: [],
  },
  // The club's to-do list (E-01): written only by `/viec/*`, which set the author, the state and the days on the server;
  // no record API reads or writes it (the people who may see a task are its author, the person it is given to and, by
  // the data scope of `view`, the managers of its branch).
  viec: {
    read: [
      'id',
      'noiDung',
      'coSoId',
      'nguoiTaoId',
      'nguoiDuocGiaoId',
      'trangThai',
      'hanXuLy',
      'hocVienId',
      'lopId',
      'lienHeId',
      'ngayTao',
      'createdAt',
      'ngayXong',
      'xongLuc',
      'nguoiXongId',
      'lyDoXong',
    ],
    // Written by `/viec/tao` only, through the policy of `use` or `assign`; the server sets every value.
    write: [
      'noiDung',
      'coSoId',
      'nguoiTaoId',
      'nguoiDuocGiaoId',
      'trangThai',
      'hanXuLy',
      'hocVienId',
      'lopId',
      'lienHeId',
      'ngayTao',
      'createdAt',
    ],
  },
  // The status history of a student (D2-06): append only, written by the routes that change a status (never by a record
  // API). The reason of a pause or a stop is read by the administrator, the accountant and the branch manager only.
  trangThaiHv: {
    read: [
      'id',
      'hocVienId',
      'coSoId',
      'tuTrangThai',
      'denTrangThai',
      'lyDo',
      'ghiChu',
      'ngay',
      'nguon',
      'nguoiThucHienId',
      'createdAt',
    ],
    write: [],
  },
  // The work record of the coaches (L5-1): written only by `/chamCong/chinhTay` (and, from L5-2, by closing a period);
  // the table only grows, and the reason and the note of a manual row are read through those routes, not here.
  chamCong: {
    read: [
      'id',
      'thang',
      'userId',
      'buoiHocId',
      'soBuoi',
      'vaiTro',
      'donGia',
      'nguon',
      'lyDo',
      'daoNguocId',
      'nguoiGhiId',
      'createdAt',
    ],
    write: [],
  },
  // The demand to pay (D1-09a): written only by `/deNghiThu/*`, which works the amount out on the server; no record API
  // writes it and the table is never deleted from (a cancelled demand stays, with who and why).
  deNghiThu: {
    read: [
      'id',
      'ma',
      'hocVienId',
      'coSoId',
      'bangGiaId',
      'goiHocId',
      'dotThu',
      'tenGoi',
      'soBuoiGoi',
      'soBuoi',
      'donGia',
      'giamGia',
      'soTien',
      'tienSach',
      'hanNop',
      'noiDungCk',
      'trangThai',
      'thanhToanId',
      'lyDoHuy',
      'huyBoiId',
      'huyLuc',
      'nguoiTaoId',
      'createdAt',
    ],
    write: [],
  },
  // The freeze of the sessions of a student (L4-1): written only by `/baoLuu/*`; never deleted from.
  baoLuu: {
    read: [
      'id',
      'hocVienId',
      'coSoId',
      'lopCuId',
      'lopMoiId',
      'ngayBatDau',
      'hanCuoi',
      'ngayThuGanNhat',
      'soBuoiDongBang',
      'soBuoiCho',
      'soBuoiMat',
      'trangThai',
      'lyDo',
      'ghiChu',
      'ngayHocLai',
      'ngayHenQuayLai',
      'nguoiTaoId',
      'nguoiHocLaiId',
      'createdAt',
    ],
    write: [],
  },
  // The waiting list (L4-3): where a waiting student came from and since when; written only by `/choXepLop/*`.
  choXepLop: {
    read: [
      'id',
      'hocVienId',
      'coSoId',
      'nguon',
      'ngayVaoCho',
      'ghiChu',
      'trangThai',
      'lopId',
      'ngayXepLop',
      'nguoiTaoId',
      'nguoiXepId',
      'createdAt',
    ],
    write: [],
  },
  // A trial lesson (D2-02a): written only by the routes of `edu-hoc-thu.ts`. The contact it came from is not a field of
  // it, so a coach who reads it learns nothing about the family.
  // Events (D2-10a): written only by the routes of `/suKien/*` (the seats and the waiting list are the server's).
  suKien: {
    read: [
      'id',
      'coSoId',
      'ten',
      'loai',
      'ngay',
      'gio',
      'diaDiem',
      'moTa',
      'sucChua',
      'hanDangKy',
      'hanKhach',
      'trangThai',
      'choCongKhai',
    ],
    write: [],
  },
  suKienDangKy: {
    read: [
      'id',
      'suKienId',
      'coSoId',
      'hocVienId',
      'hoTenThamGia',
      'namSinh',
      'fideId',
      'soNguoi',
      'trangThai',
      'congKhaiTen',
      'createdAt',
    ],
    write: [],
  },
  gopTrung: {
    read: [
      'id',
      'loai',
      'phuHuynhGiuId',
      'phuHuynhBoId',
      'khoa',
      'nguoiThucHienId',
      'createdAt',
    ],
    write: [],
  },
  chienDich: {
    read: [
      'id',
      'ten',
      'utmCampaign',
      'kenh',
      'coSoId',
      'batDau',
      'ketThuc',
      'trangThai',
      'chiPhiUocTinh',
      'maPhieuChi',
    ],
    write: [],
  },
  // The chess exercise library (D3-05a): written only by `/baiTapCo/*` and `/boBaiTap/*`, which check the author.
  baiTapCo: {
    read: [
      'id',
      'ten',
      'fen',
      'nuocMoDau',
      'loiGiai',
      'goiY',
      'giaiThich',
      'kyNangId',
      'doKho',
      'nguon',
      'nguonMa',
      'chiaSe',
      'trangThai',
      'nguoiTaoId',
      'createdAt',
      'updatedAt',
    ],
    write: [],
  },
  boBaiTap: {
    read: [
      'id',
      'ten',
      'moTa',
      'kyNangId',
      'chiaSe',
      'trangThai',
      'nguoiTaoId',
      'createdAt',
      'updatedAt',
    ],
    write: [],
  },
  boBaiTapMuc: {
    read: ['id', 'boBaiTapId', 'baiTapCoId', 'thuTu'],
    write: [],
  },
  hocThu: {
    read: [
      'id',
      'hocVienId',
      'lopId',
      'coSoId',
      'ngay',
      'gio',
      'trangThai',
      'ketQua',
      'nhanXetNgan',
      'nguoiTaoId',
      'createdAt',
    ],
    write: [],
  },
  // A group of one class: hidden (`an`), never deleted. The class of a group never changes.
  lopNhom: {
    read: ['id', 'lopId', 'ten', 'thuTu', 'trangThai'],
    write: ['lopId', 'ten', 'thuTu', 'trangThai'],
    edit: ['ten', 'thuTu', 'trangThai'],
  },
  // Append only; written by `/hocVien/chuyenNhom` and `/hocVien/chuyenLop`.
  chuyenNhom: {
    read: [
      'id',
      'hocVienId',
      'tuNhomId',
      'denNhomId',
      'ngay',
      'nguoiThucHienId',
      'ghiChu',
    ],
    write: [],
  },
  // The curriculum (GĐ 4): a topic of one level and its skills. Hidden (`an`), never deleted; the level, the code and
  // the topic of a skill never change after creation.
  chuDe: {
    read: ['id', 'levelKey', 'ma', 'ten', 'thuTu', 'trangThai'],
    write: ['levelKey', 'ma', 'ten', 'thuTu', 'trangThai'],
    edit: ['ten', 'thuTu', 'trangThai'],
  },
  kyNang: {
    read: [
      'id',
      'chuDeId',
      'ma',
      'ten',
      'moTa',
      'thuTu',
      'trangThai',
      'sachId',
    ],
    write: ['chuDeId', 'ma', 'ten', 'moTa', 'thuTu', 'trangThai', 'sachId'],
    edit: ['ten', 'moTa', 'thuTu', 'trangThai', 'sachId'],
  },
  // A skill taught in a session, for the whole class (`nhomId` null) or one group of it.
  buoiKyNang: {
    read: ['id', 'buoiHocId', 'lopId', 'kyNangId', 'nhomId'],
    write: ['buoiHocId', 'lopId', 'kyNangId', 'nhomId'],
  },
  // What one student has learned of one skill. `da_hoc` is written by the register, the others by a coach's grading.
  hocVienKyNang: {
    read: [
      'id',
      'hocVienId',
      'kyNangId',
      'mucDo',
      'nguon',
      'buoiHocId',
      'nguoiChamId',
      'capNhatLuc',
    ],
    write: [
      'hocVienId',
      'kyNangId',
      'mucDo',
      'nguon',
      'buoiHocId',
      'nguoiChamId',
      'capNhatLuc',
    ],
    edit: ['mucDo', 'nguon', 'buoiHocId', 'nguoiChamId', 'capNhatLuc'],
  },
  // A test of one level for one class (GĐ 5). `eduBaiKiemTraKyNang` (its skills and top marks) has no permission of its
  // own: it is read and written by the id of a test the caller's `baiKiemTra` policy returned.
  baiKiemTra: {
    read: [
      'id',
      'ten',
      'loai',
      'levelKey',
      'lopId',
      'coSoId',
      'ngay',
      'diemDat',
      'trangThai',
      'nguoiTaoId',
      'chotLuc',
      'createdAt',
    ],
    write: [
      'ten',
      'loai',
      'levelKey',
      'lopId',
      'coSoId',
      'ngay',
      'diemDat',
      'trangThai',
      'nguoiTaoId',
      'chotLuc',
      'createdAt',
    ],
    edit: [
      'ten',
      'loai',
      'levelKey',
      'lopId',
      'coSoId',
      'ngay',
      'diemDat',
      'trangThai',
      'chotLuc',
    ],
  },
  // One mark of one student on one skill of a test.
  ketQuaKiemTra: {
    read: [
      'id',
      'baiKiemTraId',
      'hocVienId',
      'kyNangId',
      'diem',
      'nguoiNhapId',
      'capNhatLuc',
    ],
    write: [
      'baiKiemTraId',
      'hocVienId',
      'kyNangId',
      'diem',
      'nguoiNhapId',
      'capNhatLuc',
    ],
    edit: ['diem', 'nguoiNhapId', 'capNhatLuc'],
  },
  // The cash book (L2-1). Both are written only by the routes of `edu-so-quy.ts` (the voucher counter, the opening
  // balance and the rules of an entry live there), so nothing is writable through a record API: `write` is empty.
  quy: {
    read: [
      'id',
      'ten',
      'loai',
      'coSoId',
      'soDuDau',
      'ngayBatDau',
      'trangThai',
      'nguoiTaoId',
      'createdAt',
    ],
    write: [],
  },
  soQuy: {
    read: [
      'id',
      'quyId',
      'quyDenId',
      'coSoId',
      'loai',
      'danhMuc',
      'soTien',
      'ngay',
      'thang',
      'nguon',
      'nguonId',
      'coSoChiuChiId',
      'ghiChu',
      'tienTo',
      'soThuTu',
      'soChungTu',
      'trangThai',
      'lyDoHuy',
      'huyBoiId',
      'huyLuc',
      'nguoiTaoId',
      'createdAt',
    ],
    write: [],
  },
  // The price list (L3-1). Written only by the routes of `edu-bang-gia.ts` (a price is a new version, never an edit), so
  // nothing is writable through a record API.
  bangGia: {
    read: [
      'id',
      'soBuoi',
      'hocPhi',
      'tienSach',
      'qua',
      'giaTriQua',
      'giaTriSachMien',
      'soNgayHanNop',
      'tuNgay',
      'trangThai',
      'ghiChu',
      'nguoiTaoId',
      'createdAt',
    ],
    write: [],
  },
  hoSoGv: {
    read: ['id', 'userId', 'tenVietTat', 'viTri', 'tinhTrang', 'thuLaoMotBuoi'],
    write: ['userId', 'tenVietTat', 'viTri', 'tinhTrang', 'thuLaoMotBuoi'],
  },
  lienHe: {
    read: [
      'id',
      'hoTen',
      'soDienThoai',
      'coSoId',
      'kenh',
      'trangThai',
      'ngayNhac',
      'ghiChu',
      'ngayTao',
      // Where it came from (D2-03a). Read only: the intake gate writes them, and the consent is not shown.
      'nguon',
      'utmSource',
      'utmMedium',
      'utmCampaign',
      'utmContent',
      'trangDich',
      // The student made from it when a trial lesson was booked (D2-02a): the link to the file.
      'hocVienId',
      'chuyenDoiLuc',
      // Why it was closed without enrolling (V-15). Written by `/lienHe/doiTrangThai`, the care log and the trials.
      'lyDoKhongChot',
      // The parent who sent them our way (V-15), optional.
      'gioiThieuPhuHuynhId',
      // The lead pool (G5): who has it and since when, when it was put back and why. Written by `/khoLead/*` only.
      'nguoiPhuTrachId',
      'phuTrachLuc',
      'daThaLuc',
      'lyDoTha',
    ],
    write: [
      'hoTen',
      'soDienThoai',
      'coSoId',
      'kenh',
      'trangThai',
      'ngayNhac',
      'ghiChu',
      'ngayTao',
      'gioiThieuPhuHuynhId',
    ],
  },
  xuatDuLieu: {
    read: ['id', 'userId', 'loai', 'soDong', 'createdAt'],
    write: [],
  },
  soDuNhatKy: {
    read: [
      'id',
      'hocVienId',
      'thayDoi',
      'soDuSau',
      'lyDo',
      'goiHocId',
      'diemDanhId',
      'ghiChu',
      'nguoiThucHienId',
      'createdAt',
      // D1-01: the kind of a manual adjustment and the row it reverses. The reason is NOT here: a coach reads this
      // table by class, so the reason is read only through `/soDu/nhatKy` by a person who may adjust.
      'loaiDieuChinh',
      'daoNguocId',
    ],
    write: [],
  },
} as const;

/** Reads of the two fields below are what other applications get through `/api/ext/*`. */
export const EXT_FIELDS = {
  hocVien: [
    'id',
    'ma',
    'hoTen',
    'levelKey',
    'levelOrder',
    'lopId',
    'trangThai',
  ],
  lop: ['id', 'ma', 'ten'],
  phuHuynh: ['id', 'ma'],
} as const;

type Fields = readonly string[];

function perm(key: CollectionKey, fields: { read: Fields; write?: Fields }) {
  return defineDatabasePermission((p) =>
    p
      .collection(COLLECTIONS[key].name)
      .title(COLLECTIONS[key].title)
      .read([...fields.read]),
  );
}

/** One collection, two actions: view and manage. The scope key is always `data`. */
function simple(
  id: string,
  title: string,
  key: keyof typeof FIELDS,
  options: { create?: boolean; update?: Fields; remove?: boolean },
) {
  const f = FIELDS[key] as { read: Fields; write: Fields };
  const base = perm(key, f);
  return defineCompositeResource(id, (r) =>
    r
      .title(title)
      .action('view', (a) => a.title('Xem').grant('data', base))
      .action('manage', (a) => {
        let manage = base;
        if (options.create) manage = manage.create([...f.write]);
        if (options.update) manage = manage.update([...options.update]);
        if (options.remove) manage = manage.delete();
        return a.title('Quản lý').grant('data', manage);
      }),
  );
}

// A branch is closed by its status, never deleted (it owns classes and students).
export const coSo = simple('edu.coSo', 'Cơ sở', 'coSo', {
  create: true,
  update: FIELDS.coSo.write,
});
// The books a student is learning (`dang_hoc`) or has finished (`da_hoc`), shown on his file. Written by the Lark import
// only; read by whoever sees the student (the record scope is by `hocVienId`).
// Groups of level inside a class (GĐ 3): view, and manage (rename, add, hide a group). One collection and one scope
// (`data`, by class), so the record API of the groups can use it. Moving a student is `/hocVien/chuyenNhom`, which
// writes the history (`eduHocVienChuyenNhom`) itself; `history` reads that table (record API `chuyenNhom`).
const lopNhomRead = perm('lopNhom', FIELDS.lopNhom);
const chuyenNhomRead = perm('chuyenNhom', FIELDS.chuyenNhom);
export const lopNhom = defineCompositeResource('edu.lopNhom', (r) =>
  r
    .title('Nhóm trong lớp')
    .action('view', (a) => a.title('Xem').grant('data', lopNhomRead))
    .action('manage', (a) =>
      a
        .title('Quản lý nhóm và chuyển học viên')
        .grant(
          'data',
          lopNhomRead
            .create([...FIELDS.lopNhom.write])
            .update([...FIELDS.lopNhom.edit]),
        ),
    )
    .action('history', (a) =>
      a.title('Xem lịch sử chuyển nhóm').grant('data', chuyenNhomRead),
    ),
);

// The curriculum (GĐ 4): view for everybody who teaches or manages, manage for the administrator only. The catalogue is
// global (the same for every branch), so every holder reads all of it. One resource, two collections: the routes of
// `edu-kien-thuc.ts` use it with `needs()`, never through a record API.
const chuDeRead = perm('chuDe', FIELDS.chuDe);
const kyNangRead = perm('kyNang', FIELDS.kyNang);
export const chuongTrinh = defineCompositeResource('edu.chuongTrinh', (r) =>
  r
    .title('Chương trình kiến thức')
    .action('view', (a) =>
      a
        .title('Xem chương trình')
        .grant('chuDe', chuDeRead)
        .grant('kyNang', kyNangRead),
    )
    .action('manage', (a) =>
      a
        .title('Sửa chương trình và nhập CSV')
        .grant(
          'chuDe',
          chuDeRead
            .create([...FIELDS.chuDe.write])
            .update([...FIELDS.chuDe.edit]),
        )
        .grant(
          'kyNang',
          kyNangRead
            .create([...FIELDS.kyNang.write])
            .update([...FIELDS.kyNang.edit]),
        ),
    ),
);

// What each student has learned (GĐ 4): view, and record (choose the skills taught in a session, grade a cell by hand).
// `data` is the state of a student (scope by student), `taught` the skills of a session (scope by class). The register
// writes `da_hoc` rows itself, in the transaction of the attendance, for the students it has just marked present.
const hocVienKyNangRead = perm('hocVienKyNang', FIELDS.hocVienKyNang);
const buoiKyNangRead = perm('buoiKyNang', FIELDS.buoiKyNang);
export const kienThuc = defineCompositeResource('edu.kienThuc', (r) =>
  r
    .title('Tiến độ kiến thức')
    .action('view', (a) =>
      a
        .title('Xem tiến độ và lỗ hổng')
        .grant('data', hocVienKyNangRead)
        .grant('taught', buoiKyNangRead),
    )
    .action('record', (a) =>
      a
        .title('Chấm kỹ năng và chọn kỹ năng đã dạy')
        .grant(
          'data',
          hocVienKyNangRead
            .create([...FIELDS.hocVienKyNang.write])
            .update([...FIELDS.hocVienKyNang.edit])
            .delete(),
        )
        .grant(
          'taught',
          buoiKyNangRead.create([...FIELDS.buoiKyNang.write]).delete(),
        ),
    ),
);

// The tests of a level (GĐ 5): view, and manage (make and edit a test, enter marks, close it). One resource, three
// collections: the routes of `edu-kiem-tra.ts` use it with `needs()`, never through a record API. A test belongs to one
// class (`bai`, scope by class or branch); a mark belongs to one student (`ketQua`, scope by student); closing a test
// writes the state of the student on each skill (`mucDo` = `eduHocVienKyNang`, `nguon = kiem_tra`), the same rows as
// `edu.kienThuc` `record`.
const baiKiemTraRead = perm('baiKiemTra', FIELDS.baiKiemTra);
const ketQuaKiemTraRead = perm('ketQuaKiemTra', FIELDS.ketQuaKiemTra);
export const kiemTra = defineCompositeResource('edu.kiemTra', (r) =>
  r
    .title('Kiểm tra theo cấp')
    .action('view', (a) =>
      a
        .title('Xem bài kiểm tra và kết quả')
        .grant('bai', baiKiemTraRead)
        .grant('ketQua', ketQuaKiemTraRead),
    )
    .action('manage', (a) =>
      a
        .title('Tạo bài, nhập điểm và chốt bài')
        .grant(
          'bai',
          baiKiemTraRead
            .create([...FIELDS.baiKiemTra.write])
            .update([...FIELDS.baiKiemTra.edit]),
        )
        .grant(
          'ketQua',
          ketQuaKiemTraRead
            .create([...FIELDS.ketQuaKiemTra.write])
            .update([...FIELDS.ketQuaKiemTra.edit])
            .delete(),
        )
        .grant(
          'mucDo',
          hocVienKyNangRead
            .create([...FIELDS.hocVienKyNang.write])
            .update([...FIELDS.hocVienKyNang.edit]),
        ),
    ),
);

// The cash book (L2-1): view the funds and the ledger, manage them (open a fund, record an entry, cancel one). Entries
// are written by the routes of `edu-so-quy.ts` with `needs()`, never through a record API, so `manage` grants only the
// reads; what an entry may be is decided by the service. `void` is the right to cancel an entry (needs a reason).
const quyRead = perm('quy', FIELDS.quy);
const soQuyRead = perm('soQuy', FIELDS.soQuy);
export const soQuy = defineCompositeResource('edu.soQuy', (r) =>
  r
    .title('Sổ quỹ')
    .action('view', (a) =>
      a
        .title('Xem quỹ và sổ quỹ')
        .grant('quy', quyRead)
        .grant('entry', soQuyRead),
    )
    .action('manage', (a) =>
      a
        .title('Lập quỹ, ghi thu chi và chuyển quỹ')
        .grant('quy', quyRead)
        .grant('entry', soQuyRead),
    )
    .action('void', (a) =>
      a
        .title('Hủy phiếu (cần lý do)')
        .grant('quy', quyRead)
        .grant('entry', soQuyRead),
    ),
);

// The price list (L3-1): everyone who sells a package reads it (`view`); only `manage` (the administrator) adds a price.
const bangGiaRead = perm('bangGia', FIELDS.bangGia);
export const bangGia = defineCompositeResource('edu.bangGia', (r) =>
  r
    .title('Bảng giá gói học')
    .action('view', (a) =>
      a.title('Xem bảng giá').grant('bangGia', bangGiaRead),
    )
    .action('manage', (a) =>
      a
        .title('Đặt giá mới và bán gói ngoài bảng giá')
        .grant('bangGia', bangGiaRead),
    ),
);

// The care log (D2-01): `view` reads it, `record` adds an interaction (never edits or deletes one). The data scope is the
// branch of the row (`coSoId`).
const tuongTacRead = perm('tuongTac', FIELDS.tuongTac);
export const chamSoc = defineCompositeResource('edu.chamSoc', (r) =>
  r
    .title('Chăm sóc phụ huynh')
    .action('view', (a) =>
      a.title('Xem lịch sử chăm sóc').grant('data', tuongTacRead),
    )
    .action('record', (a) =>
      a
        .title('Ghi một tương tác chăm sóc')
        .grant('data', tuongTacRead.create([...FIELDS.tuongTac.write])),
    ),
);

// The reminder rules (D2-08): `view` reads them and previews what a rule would send, `manage` saves one. The data scope is
// the whole table (a rule belongs to the club, not to a branch).
const luatNhacRead = perm('luatNhac', FIELDS.luatNhac);
export const luatNhac = defineCompositeResource('edu.luatNhac', (r) =>
  r
    .title('Luật nhắc việc')
    .action('view', (a) =>
      a.title('Xem luật nhắc việc').grant('luatNhac', luatNhacRead),
    )
    .action('manage', (a) =>
      a.title('Bật, tắt và đổi mốc nhắc việc').grant('luatNhac', luatNhacRead),
    ),
);

// Complaints (D2-07): `view` reads them, `record` opens one and moves it on, `downgrade` lowers the severity of one (a
// decision of the administrator or the branch manager, never of the accountant, who only reads).
const phanAnhRead = perm('phanAnh', FIELDS.phanAnh);
export const phanAnh = defineCompositeResource('edu.phanAnh', (r) =>
  r
    .title('Phản ánh của phụ huynh')
    .action('view', (a) => a.title('Xem phản ánh').grant('data', phanAnhRead))
    .action('record', (a) =>
      a
        .title('Ghi nhận và xử lý phản ánh')
        .grant('data', phanAnhRead.create([...FIELDS.phanAnh.write])),
    )
    .action('downgrade', (a) =>
      a.title('Hạ mức nghiêm trọng của phản ánh').grant('data', phanAnhRead),
    ),
);

// The status history (D2-06): `view` reads it. A coach does not: "no progress" as a reason points at the coach.
const trangThaiHvRead = perm('trangThaiHv', FIELDS.trangThaiHv);
export const trangThaiHv = defineCompositeResource('edu.trangThaiHv', (r) =>
  r
    .title('Lịch sử trạng thái học viên')
    .action('view', (a) =>
      a.title('Xem lịch sử trạng thái').grant('data', trangThaiHvRead),
    ),
);

// The pay of the coaches (L5-1, L5-2): the work of a month, the manual rows, and (from L5-2) closing a pay period. The
// administrator holds all three actions; the accountant only views. A coach reads their own work through
// `/chamCong/cuaToi`, which needs no right on this resource, and never sees what another coach earns.
const chamCongRead = perm('chamCong', FIELDS.chamCong);
export const luong = defineCompositeResource('edu.luong', (r) =>
  r
    .title('Công và lương giáo viên')
    .action('view', (a) =>
      a.title('Xem công và lương').grant('data', chamCongRead),
    )
    .action('manage', (a) =>
      a.title('Chỉnh công bằng tay (có lý do)').grant('data', chamCongRead),
    )
    .action('finalize', (a) =>
      a.title('Khóa kỳ lương').grant('data', chamCongRead),
    ),
);

// The demand to pay (D1-09a): `view` reads the list, `manage` makes, cancels and confirms one (confirming also needs the
// tuition rights `edu.goiHoc` and `edu.thanhToan`, because it records a payment). The data scope is the branch of the row.
const deNghiThuRead = perm('deNghiThu', FIELDS.deNghiThu);
export const deNghiThu = defineCompositeResource('edu.deNghiThu', (r) =>
  r
    .title('Đề nghị thu học phí')
    .action('view', (a) =>
      a.title('Xem các đề nghị thu').grant('data', deNghiThuRead),
    )
    .action('manage', (a) =>
      a.title('Tạo, hủy và xác nhận đề nghị thu').grant('data', deNghiThuRead),
    ),
);

// The freeze of the sessions of a student (L4-1): `view` reads the list, `manage` makes, resumes and expires one. The data
// scope is the branch of the row; the coach has none.
const baoLuuRead = perm('baoLuu', FIELDS.baoLuu);
export const baoLuu = defineCompositeResource('edu.baoLuu', (r) =>
  r
    .title('Bảo lưu số buổi')
    .action('view', (a) => a.title('Xem các bảo lưu').grant('data', baoLuuRead))
    .action('manage', (a) =>
      a
        .title('Làm, cho học lại và xử lý hết hạn bảo lưu')
        .grant('data', baoLuuRead),
    ),
);

// The waiting list (L4-3): `view` reads it, `manage` puts a student on it and places one in a class. The data scope is the
// branch of the row; the coach has none.
const choXepLopRead = perm('choXepLop', FIELDS.choXepLop);
export const choXepLop = defineCompositeResource('edu.choXepLop', (r) =>
  r
    .title('Danh sách chờ xếp lớp')
    .action('view', (a) =>
      a.title('Xem danh sách chờ xếp lớp').grant('data', choXepLopRead),
    )
    .action('manage', (a) =>
      a.title('Đưa vào danh sách chờ và xếp lớp').grant('data', choXepLopRead),
    ),
);

// The trial lessons (D2-02a): `view` reads them, `manage` books, cancels and settles one, `ghiNhanXet` writes the short
// note after the lesson (a coach holds `view` and `ghiNhanXet` over their classes). The data scope is the branch or the
// class of the row.
const hocThuRead = perm('hocThu', FIELDS.hocThu);
export const hocThu = defineCompositeResource('edu.hocThu', (r) =>
  r
    .title('Học thử')
    .action('view', (a) =>
      a.title('Xem lịch học thử').grant('data', hocThuRead),
    )
    .action('manage', (a) =>
      a.title('Hẹn, hủy và chốt kết quả học thử').grant('data', hocThuRead),
    )
    .action('ghiNhanXet', (a) =>
      a.title('Ghi nhận xét sau buổi học thử').grant('data', hocThuRead),
    ),
);

// Events (D2-10a): `view` reads them and who registered, `manage` creates an event, registers and cancels (and sees the
// phone of a family), `checkIn` marks who arrived. `data` is the events, `dangKy` the registrations.
const suKienRead = perm('suKien', FIELDS.suKien);
const suKienDangKyRead = perm('suKienDangKy', FIELDS.suKienDangKy);
export const suKien = defineCompositeResource('edu.suKien', (r) =>
  r
    .title('Sự kiện')
    .action('view', (a) =>
      a
        .title('Xem sự kiện và danh sách đăng ký')
        .grant('data', suKienRead)
        .grant('dangKy', suKienDangKyRead),
    )
    .action('manage', (a) =>
      a
        .title('Tạo sự kiện, đăng ký và hủy đăng ký')
        .grant('data', suKienRead)
        .grant('dangKy', suKienDangKyRead),
    )
    .action('checkIn', (a) =>
      a
        .title('Ghi người đã đến')
        .grant('data', suKienRead)
        .grant('dangKy', suKienDangKyRead),
    ),
);

// Marketing campaigns (D2-09): `view` reads the campaigns and what they brought, `manage` writes them. The data scope of
// a branch manager is the campaigns of their branches and those of the whole club.
const chienDichRead = perm('chienDich', FIELDS.chienDich);
export const marketing = defineCompositeResource('edu.marketing', (r) =>
  r
    .title('Marketing')
    .action('view', (a) =>
      a.title('Xem chiến dịch và hiệu quả').grant('data', chienDichRead),
    )
    .action('manage', (a) =>
      a.title('Thêm và sửa chiến dịch').grant('data', chienDichRead),
    ),
);

// Merging duplicate parents (D2-05): `view` lists the candidates and previews a merge, `merge` merges a pair or marks it
// "not the same family". Several collections, so it is used with `needs()` only, never through a record API.
export const gopTrung = defineCompositeResource('edu.gopTrung', (r) =>
  r
    .title('Gộp trùng phụ huynh')
    .action('view', (a) =>
      a
        .title('Xem phụ huynh trùng và xem trước')
        .grant('data', perm('gopTrung', FIELDS.gopTrung))
        .grant('parents', perm('phuHuynh', FIELDS.phuHuynh)),
    )
    .action('merge', (a) =>
      a
        .title('Gộp hoặc đánh dấu không trùng')
        .grant('data', perm('gopTrung', FIELDS.gopTrung))
        .grant('parents', perm('phuHuynh', FIELDS.phuHuynh)),
    ),
);

// The chess exercise library (D3-05a): `view` reads the exercises and sets the caller may see (shared ones and their
// own), `manage` writes them. The scope is every record for whoever holds it; the routes of `edu-bai-tap-co.ts` add the
// author rule (a coach's exercise is private until shared, only its author edits it). Three collections: used with
// `needs()` only, never through a record API.
const baiTapCoRead = perm('baiTapCo', FIELDS.baiTapCo);
const boBaiTapRead = perm('boBaiTap', FIELDS.boBaiTap);
const boBaiTapMucRead = perm('boBaiTapMuc', FIELDS.boBaiTapMuc);
export const baiTapCo = defineCompositeResource('edu.baiTapCo', (r) =>
  r
    .title('Thư viện bài tập cờ')
    .action('view', (a) =>
      a
        .title('Xem bài tập và bộ bài')
        .grant('bai', baiTapCoRead)
        .grant('bo', boBaiTapRead)
        .grant('muc', boBaiTapMucRead),
    )
    .action('manage', (a) =>
      a
        .title('Soạn bài tập, bộ bài và nhập CSV')
        .grant('bai', baiTapCoRead)
        .grant('bo', boBaiTapRead)
        .grant('muc', boBaiTapMucRead),
    ),
);

// Homework by link (D3-06): `view` reads the homework of a class and its results, `manage` gives a set to a class, makes
// and revokes the links of its students and closes it. The homework tables have no permission of their own (the
// pattern of `eduPhieuBao`): the routes of `edu-btvn.ts` read a homework only when its class is one the `lop` policy
// returns, and its students through the `hocVien` policy. Two collections: used with `needs()` only.
const btvnLopRead = perm('lop', FIELDS.lop);
const btvnHocVienRead = perm('hocVien', FIELDS.hocVien);
export const btvn = defineCompositeResource('edu.btvn', (r) =>
  r
    .title('Bài tập về nhà qua link')
    .action('view', (a) =>
      a
        .title('Xem bài tập về nhà và kết quả')
        .grant('lop', btvnLopRead)
        .grant('hocVien', btvnHocVienRead),
    )
    .action('manage', (a) =>
      a
        .title('Giao bài, tạo và thu hồi link')
        .grant('lop', btvnLopRead)
        .grant('hocVien', btvnHocVienRead),
    ),
);

// The parent portal (D4-01a): `view` reads whether a parent has a link, `manage` makes and revokes it (`students`: a
// link shows every child of the parent, so it is made only by somebody who sees all of them). The token hash is no
// field of any permission. Several collections: used with `needs()` only. A parent is not a user: what a parent sees is
// decided by their session (`gia-dinh.ts`), never by a permission set.
const linkPhuHuynhRead = perm('linkPhuHuynh', {
  read: [
    'id',
    'phuHuynhId',
    'hetHan',
    'thuHoiLuc',
    'soLanMo',
    'moLanCuoiLuc',
    'nguoiTaoId',
    'createdAt',
  ],
});
const portalParentRead = perm('phuHuynh', { read: ['id', 'gopVaoId'] });
const portalStudentRead = perm('hocVien', { read: ['id', 'coSoId'] });
export const congPhuHuynh = defineCompositeResource('edu.congPhuHuynh', (r) =>
  r
    .title('Cổng phụ huynh')
    .action('view', (a) =>
      a
        .title('Xem tình trạng link của phụ huynh')
        .grant('data', linkPhuHuynhRead)
        .grant('parents', portalParentRead),
    )
    .action('manage', (a) =>
      a
        .title('Tạo và thu hồi link phụ huynh')
        .grant('data', linkPhuHuynhRead)
        .grant('parents', portalParentRead)
        .grant('students', portalStudentRead),
    ),
);

// Renewal requests of parents (D4-05): `view` reads the queue, `process` answers one. The answer is written by
// `/giaHan/xuLy` and sells nothing.
const yeuCauGiaHanRead = perm('yeuCauGiaHan', FIELDS.yeuCauGiaHan);
export const giaHan = defineCompositeResource('edu.giaHan', (r) =>
  r
    .title('Yêu cầu gia hạn của phụ huynh')
    .action('view', (a) =>
      a.title('Xem yêu cầu gia hạn').grant('data', yeuCauGiaHanRead),
    )
    .action('process', (a) =>
      a.title('Xử lý yêu cầu gia hạn').grant('data', yeuCauGiaHanRead),
    ),
);

// Level-up certificates (D4-06): `view` reads them and what waits for one (and prints), `manage` issues, `revoke`
// takes one back. Written by the routes of `edu-chung-nhan.ts` with `needs()`, never through a record API.
const chungNhanRead = perm('chungNhan', FIELDS.chungNhan);
const chungNhanLenCapRead = perm('lenCap', FIELDS.lenCap);
// What a certificate needs of a student: who it is and where they are now.
const chungNhanHocVienRead = perm('hocVien', {
  read: ['id', 'ma', 'hoTen', 'lopId', 'coSoId'],
});
export const chungNhan = defineCompositeResource('edu.chungNhan', (r) =>
  r
    .title('Chứng nhận lên cấp')
    .action('view', (a) =>
      a
        .title('Xem và in chứng nhận')
        .grant('data', chungNhanRead)
        .grant('levelUps', chungNhanLenCapRead)
        .grant('students', chungNhanHocVienRead),
    )
    .action('manage', (a) =>
      a
        .title('Cấp chứng nhận')
        .grant('data', chungNhanRead)
        .grant('levelUps', chungNhanLenCapRead)
        .grant('students', chungNhanHocVienRead),
    )
    .action('revoke', (a) =>
      a.title('Thu hồi chứng nhận').grant('data', chungNhanRead),
    ),
);

// The club's to-do list (E-01): `use` reads and writes the tasks a person made or was given (every NocoEdu set holds
// it; the code never widens it by its data scope), `assign` gives a task to somebody else (the row must be in the scope
// of `assign`: a branch manager only for their branches), `view` reads the tasks of other people in its data scope (the
// administrator all of them, a branch manager those of their branches). Written by `server/routes/edu-viec.ts` only.
const viecRead = perm('viec', FIELDS.viec);
export const viec = defineCompositeResource('edu.viec', (r) =>
  r
    .title('Việc cần xử lý')
    .action('use', (a) =>
      a
        .title('Ghi và xem việc của mình (người tạo hoặc người được giao)')
        .grant('data', viecRead.create([...FIELDS.viec.write])),
    )
    .action('assign', (a) =>
      a
        .title('Giao việc cho người khác')
        .grant('data', viecRead.create([...FIELDS.viec.write])),
    )
    .action('view', (a) =>
      a.title('Xem việc của người khác').grant('data', viecRead),
    ),
);

const sachHocRead = perm('sachHoc', FIELDS.sachHoc);
export const sachHoc = defineCompositeResource('edu.sachHoc', (r) =>
  r
    .title('Sách đã và đang học')
    .action('view', (a) => a.title('Xem').grant('data', sachHocRead)),
);
// Coach profile and pay per session (DS-61 phase F). Pay is the club's private matter: only the administrator holds
// this resource; the account itself (`userId`) cannot be changed after the profile is made. The rate is written when the
// profile is made and then only through a milestone (E-05, `/hoSoGv/mocThuLao/them`): not an updatable field.
export const hoSoGv = simple('edu.hoSoGv', 'Hồ sơ giáo viên', 'hoSoGv', {
  create: true,
  update: ['tenVietTat', 'viTri', 'tinhTrang'],
});
// Admissions (DS-61 phase D): a family that has not enrolled yet. Minimal data by design: the parent's name and phone,
// the branch, the channel, a status, a reminder day and a short note; no address, no social profile, no child's data.
// A contact is deleted when the club no longer needs it (the retention rule is in `.agents/rules/edu.md`).
export const tuyenSinh = simple('edu.tuyenSinh', 'Tuyển sinh', 'lienHe', {
  create: true,
  update: FIELDS.lienHe.write,
  remove: true,
});
// The lead pool of a branch (G5): taking a lead, giving it to somebody, putting it back. The ownership of a contact is
// written by `/khoLead/*` only (it is in `FIELDS.lienHe.read` but not in `write`), so a record API cannot hand a lead over.
const khoLeadRead = perm('lienHe', FIELDS.lienHe);
export const khoLead = defineCompositeResource('edu.khoLead', (r) =>
  r
    .title('Kho lead tuyển sinh')
    .action('nhan', (a) =>
      a
        .title('Nhận lead về mình, thả lead của mình')
        .grant('data', khoLeadRead),
    )
    .action('giao', (a) =>
      a
        .title('Giao lead cho người khác, thả lead của người khác')
        .grant('data', khoLeadRead),
    ),
);
// A book is withdrawn by its status (`ngung`), never deleted: what was handed out points to it.
export const sach = simple('edu.sach', 'Sách', 'sach', {
  create: true,
  update: FIELDS.sach.write,
});
export const coSoQuanLy = simple(
  'edu.coSoQuanLy',
  'Người quản lý cơ sở',
  'coSoQuanLy',
  {
    create: true,
    update: ['coSoId', 'userId'],
    remove: true,
  },
);
// A class is closed by its status, never deleted (it owns students, timetable rows and sessions).
// Its main coach is set when it is made and changed afterwards only through `/lop/moc/tao` (E-07).
export const lop = simple('edu.lop', 'Lớp', 'lop', {
  create: true,
  update: FIELDS.lop.edit,
});
// A timetable row is added while a class is set up (before it has a session); after that the timetable changes only
// through `/lop/moc/tao` (E-07), with the day it applies from, so it is never edited or removed through a record API.
export const lopLich = simple('edu.lopLich', 'Lịch học của lớp', 'lopLich', {
  create: true,
});
export const phuHuynh = simple('edu.phuHuynh', 'Phụ huynh', 'phuHuynh', {
  create: true,
  update: FIELDS.phuHuynh.edit,
});
export const lienKet = simple(
  'edu.lienKet',
  'Phụ huynh của học viên',
  'lienKet',
  {
    // Links are created by `/phuHuynh/taoMoi` only, which checks the parent is one the caller may see.
    update: ['quanHe', 'lienHeChinh'],
    remove: true,
  },
);

const hocVienRead = perm('hocVien', FIELDS.hocVien);
const lenCapRead = perm('lenCap', FIELDS.lenCap);
const dongYRead = perm('dongY', FIELDS.dongY);

/** Student: view, manage (create + edit profile), updateNote (a coach edits only the note), levelUp (confirm a level), import (CSV). */
export const hocVien = defineCompositeResource('edu.hocVien', (r) =>
  r
    .title('Học viên')
    .action('view', (a) => a.title('Xem').grant('data', hocVienRead))
    .action('manage', (a) =>
      a
        .title('Thêm và sửa hồ sơ')
        .grant(
          'data',
          hocVienRead
            .create([...FIELDS.hocVien.write])
            .update([...FIELDS.hocVien.edit]),
        ),
    )
    .action('updateNote', (a) =>
      a
        .title('Sửa ghi chú HLV')
        .grant('data', hocVienRead.update(['ghiChuHlv'])),
    )
    .action('levelUp', (a) =>
      a
        .title('Xác nhận lên cấp')
        .grant('data', hocVienRead.update(['levelKey', 'levelOrder']))
        .grant('history', lenCapRead.create([...FIELDS.lenCap.write])),
    )
    // Bulk import from a CSV file (DS-60). The route reads the branches and classes the caller may see through the
    // `branches` and `classes` scopes and refuses a row that targets any other; students, parents and their links
    // are written through `data`; `parents` lets it reuse a parent the caller already sees (parents and links are created
    // by the route after it has checked the student is in scope, as `/phuHuynh/taoMoi` does).
    .action('import', (a) =>
      a
        .title('Nhập học viên và phụ huynh từ tệp CSV')
        .grant('data', hocVienRead.create([...FIELDS.hocVien.write]))
        .grant('branches', perm('coSo', { read: FIELDS.coSo.read }))
        .grant('classes', perm('lop', { read: FIELDS.lop.read }))
        .grant('parents', perm('phuHuynh', FIELDS.phuHuynh)),
    )
    // Export to a CSV file (DS-60): read-only over the same collections, through the caller's own scope. The route
    // reads students, their branch and class codes, and their parents and links; it writes only the export log.
    .action('export', (a) =>
      a
        .title('Xuất học viên và phụ huynh ra tệp CSV')
        .grant('data', hocVienRead)
        .grant('branches', perm('coSo', { read: FIELDS.coSo.read }))
        .grant('classes', perm('lop', { read: FIELDS.lop.read }))
        .grant('parents', perm('phuHuynh', FIELDS.phuHuynh))
        .grant('links', perm('lienKet', FIELDS.lienKet)),
    ),
);

/** Consent records: view, and record (create a consent, or set the withdrawal fields). */
export const dongY = defineCompositeResource('edu.dongY', (r) =>
  r
    .title('Đồng ý của phụ huynh')
    .action('view', (a) => a.title('Xem').grant('data', dongYRead))
    .action('record', (a) =>
      a
        .title('Ghi nhận và rút lại')
        .grant(
          'data',
          dongYRead
            .create([...FIELDS.dongY.write])
            .update(['rutLaiLuc', 'lyDoRut']),
        ),
    ),
);

/** What other applications may read. Reachable only through `/api/ext/*`. */
export const ext = defineCompositeResource('edu.ext', (r) =>
  r
    .title('API chỉ đọc cho ứng dụng khác')
    .action('readStudents', (a) =>
      a
        .title('Đọc học viên')
        .grant('student', perm('hocVien', { read: EXT_FIELDS.hocVien }))
        .grant('class', perm('lop', { read: EXT_FIELDS.lop })),
    )
    .action('readParents', (a) =>
      a
        .title('Đọc phụ huynh')
        .grant('parent', perm('phuHuynh', { read: EXT_FIELDS.phuHuynh })),
    ),
);

const buoiHocRead = perm('buoiHoc', FIELDS.buoiHoc);
const diemDanhRead = perm('diemDanh', FIELDS.diemDanh);
const goiHocRead = perm('goiHoc', FIELDS.goiHoc);
const thanhToanRead = perm('thanhToan', FIELDS.thanhToan);
const soDuRead = perm('soDuNhatKy', FIELDS.soDuNhatKy);

/** Sessions: view, and manage (generate the sessions of a class from its timetable). */
export const buoiHoc = defineCompositeResource('edu.buoiHoc', (r) =>
  r
    .title('Buổi học')
    .action('view', (a) => a.title('Xem').grant('data', buoiHocRead))
    .action('manage', (a) =>
      a
        .title('Tạo buổi theo lịch lớp')
        .grant('data', buoiHocRead.create([...FIELDS.buoiHoc.write])),
    )
    .action('nghi', (a) =>
      a
        .title('Hoãn/hủy buổi')
        .grant(
          'data',
          buoiHocRead
            .create([...FIELDS.buoiHoc.write, 'buoiBuChoId'])
            .update([
              'trangThai',
              'lyDoNghi',
              'nguoiNghiId',
              'nghiLuc',
              'buSauHan',
            ]),
        ),
    )
    .action('assignTeacher', (a) =>
      a
        .title('Đổi giáo viên của buổi')
        .grant('data', buoiHocRead.update(['hlvId'])),
    )
    .action('assignTeacherMarked', (a) =>
      a
        .title('Đổi giáo viên của buổi đã điểm danh')
        .grant('data', buoiHocRead.update(['hlvId'])),
    ),
);

/** Attendance: view, and record (take the register of a session; the balance is changed by the service). */
export const diemDanh = defineCompositeResource('edu.diemDanh', (r) =>
  r
    .title('Điểm danh')
    .action('view', (a) => a.title('Xem').grant('data', diemDanhRead))
    .action('record', (a) =>
      a
        .title('Điểm danh')
        .grant(
          'data',
          diemDanhRead
            .create([...FIELDS.diemDanh.write])
            .update([
              'trangThai',
              'daLamBtvn',
              'nhanXet',
              'soBuoiDaTru',
              'nguoiDiemDanhId',
            ]),
        ),
    ),
);

/** Packages of sessions: view, and manage (sell). A package is never edited; a coach holds neither action. */
export const goiHoc = defineCompositeResource('edu.goiHoc', (r) =>
  r
    .title('Gói buổi')
    .action('view', (a) => a.title('Xem').grant('data', goiHocRead))
    .action('manage', (a) =>
      a
        .title('Bán gói buổi')
        .grant('data', goiHocRead.create([...FIELDS.goiHoc.write])),
    ),
);

/**
 * Turning an overdue 40-session package into a 20 (L3-4): the right of the administrator and of the branch manager, not
 * of the accountant. The conversion is `/goi40/chuyenGoi20`, never a record API.
 */
export const goiHocChuyen = defineCompositeResource('edu.goiHocChuyen', (r) =>
  r
    .title('Chuyển gói 40 thành gói 20')
    .action('convert', (a) =>
      a.title('Chuyển gói 40 quá hạn thành gói 20').grant('data', goiHocRead),
    ),
);

/** Payments: view, and manage (record). A payment is never edited or deleted here. */
export const thanhToan = defineCompositeResource('edu.thanhToan', (r) =>
  r
    .title('Thanh toán')
    .action('view', (a) => a.title('Xem').grant('data', thanhToanRead))
    .action('manage', (a) =>
      a
        .title('Ghi nhận thanh toán')
        .grant('data', thanhToanRead.create([...FIELDS.thanhToan.write])),
    ),
);

/**
 * Voiding a payment (L3-2): the right of the administrator alone (decision 12). A separate resource so that it is granted
 * to nobody else by accident; the voiding itself is `/thanhToan/huy`, never a record API.
 */
export const thanhToanHuy = defineCompositeResource('edu.thanhToanHuy', (r) =>
  r
    .title('Hủy phiếu thu học phí')
    .action('void', (a) =>
      a.title('Hủy phiếu thu (cần lý do)').grant('data', thanhToanRead),
    ),
);

/**
 * Correcting the day money was received (`POST /thanhToan/doiNgay`): the right of the administrator and the accountant,
 * never of a branch manager (who holds `edu.thanhToan` `manage` and so could not be told apart by it). The write is that
 * route, never a record API; the correction history is read through it too.
 */
export const thanhToanSuaNgay = defineCompositeResource(
  'edu.thanhToanSuaNgay',
  (r) =>
    r
      .title('Sửa ngày nộp tiền')
      .action('editDate', (a) =>
        a.title('Sửa ngày nộp của phiếu thu').grant('data', thanhToanRead),
      ),
);

const phatSachRead = perm('phatSach', FIELDS.phatSach);

/** Books handed out: view, and manage (hand a book out; a handout is never edited or deleted here). */
export const phatSach = defineCompositeResource('edu.phatSach', (r) =>
  r
    .title('Phát sách')
    .action('view', (a) => a.title('Xem').grant('data', phatSachRead))
    .action('manage', (a) =>
      a
        .title('Phát sách cho học viên')
        .grant('data', phatSachRead.create([...FIELDS.phatSach.write])),
    ),
);

/**
 * Voiding a package sold by mistake (D1-06a): the administrator alone (decision 12). The voiding is `/goiHoc/huy`, never a
 * record API; the accountant and the branch manager cannot do it.
 */
export const goiHocHuy = defineCompositeResource('edu.goiHocHuy', (r) =>
  r
    .title('Hủy gói bán nhầm')
    .action('void', (a) =>
      a.title('Hủy gói chưa dùng (cần lý do)').grant('data', goiHocRead),
    ),
);

/**
 * Adjusting the sessions of a student by hand, with a reason, and reversing such an adjustment (D1-01): the right of the
 * administrator and the accountant, never of a branch manager or a coach. The writes are `/soDu/dieuChinh` and
 * `/soDu/daoNguoc`, never a record API; the ledger slot reads the rows, the student slot checks the student is in scope.
 */
export const soDuDieuChinh = defineCompositeResource('edu.soDuDieuChinh', (r) =>
  r.title('Điều chỉnh số buổi').action('adjust', (a) =>
    a
      .title('Điều chỉnh số buổi có lý do và đảo điều chỉnh')
      .grant('data', soDuRead)
      .grant('students', perm('hocVien', { read: ['id', 'coSoId', 'lopId'] })),
  ),
);

/** The balance ledger of a student. Rows are written only by the services that change a balance. */
export const soDu = defineCompositeResource('edu.soDu', (r) =>
  r
    .title('Nhật ký số dư buổi')
    .action('view', (a) => a.title('Xem').grant('data', soDuRead)),
);

const nhanXetRead = perm('nhanXetThang', FIELDS.nhanXetThang);

/**
 * Monthly comments: view (and export as text), write (a coach writes the comment of a student of their class) and
 * publish (D4-02: the administrator and the branch manager release a comment to the parents, or withdraw it).
 */
export const nhanXet = defineCompositeResource('edu.nhanXet', (r) =>
  r
    .title('Nhận xét tháng')
    .action('view', (a) =>
      a.title('Xem và xuất văn bản').grant('data', nhanXetRead),
    )
    .action('write', (a) =>
      a
        .title('Viết nhận xét')
        .grant(
          'data',
          nhanXetRead
            .create([...FIELDS.nhanXetThang.write])
            .update(['noiDung']),
        ),
    )
    .action('publish', (a) =>
      a
        .title('Phát hành và thu hồi nhận xét')
        .grant('data', nhanXetRead.update([...FIELDS.nhanXetThang.publish])),
    ),
);

/**
 * Exporting a report as a file is its own action (knowledge document 05): holding `view` of a report does not allow
 * downloading it. The grant is over the export log, the record of every export; the route checks the action itself.
 */
export const baoCao = defineCompositeResource('edu.baoCao', (r) =>
  r
    .title('Báo cáo')
    .action('export', (a) =>
      a
        .title('Xuất báo cáo ra tệp CSV')
        .grant('data', perm('xuatDuLieu', FIELDS.xuatDuLieu)),
    ),
);

/**
 * Whole-database backup and restore (`/heThong/backup/*`). Only the administrator holds it, over every record: a
 * snapshot is not a report of what one branch or class may see. The grant is over the export log because every use
 * writes one row there (who, which action, how many rows); the routes read and restore the tables themselves.
 */
export const heThong = defineCompositeResource('edu.heThong', (r) =>
  r
    .title('Hệ thống')
    .action('backup', (a) =>
      a
        .title('Sao lưu toàn bộ dữ liệu')
        .grant('data', perm('xuatDuLieu', FIELDS.xuatDuLieu)),
    )
    .action('restore', (a) =>
      a
        .title('Khôi phục dữ liệu từ bản sao lưu')
        .grant('data', perm('xuatDuLieu', FIELDS.xuatDuLieu)),
    ),
);
