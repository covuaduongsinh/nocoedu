import type { Application } from '@nocobase/app-server/application';
import type { AppRouteContribution } from '@nocobase/app-server/router';

import eduActions from './edu-actions.js';
import eduBaoCao from './edu-bao-cao.js';
import eduData from './edu-data.js';
import eduExt from './edu-ext.js';
import eduHoSoGv from './edu-ho-so-gv.js';
import eduTaiKhoanGv from './edu-tai-khoan-gv.js';
import eduHocPhi from './edu-hoc-phi.js';
import eduNhapCsv from './edu-nhap-csv.js';
import eduNhapLarkBase from './edu-nhap-lark-base.js';
import eduPhatSach from './edu-phat-sach.js';
import eduNoiDungBuoi from './edu-noi-dung-buoi.js';
import eduLienHe from './edu-lien-he.js';
import eduLienHeDongThoiGian from './edu-lien-he-dong-thoi-gian.js';
import eduNhanXet from './edu-nhan-xet.js';
import eduCrmBackup from './edu-crm-backup.js';
import eduXuatCsv from './edu-xuat-csv.js';
import eduTraCuu from './edu-tra-cuu.js';
import eduDoiSoat from './edu-doi-soat.js';
import eduDiemDanhTraCuu from './edu-diem-danh-tra-cuu.js';
import eduHoSo from './edu-ho-so.js';
import eduNhom from './edu-nhom.js';
import eduKienThuc from './edu-kien-thuc.js';
import eduKiemTra from './edu-kiem-tra.js';
import eduImportUniversal from './edu-import-universal.js';
import eduPhieuBao from './edu-phieu-bao.js';
import eduSoQuy from './edu-so-quy.js';
import eduSoQuyThuChi from './edu-so-quy-thu-chi.js';
import eduSoQuyBaoCao from './edu-so-quy-bao-cao.js';
import eduBangGia from './edu-bang-gia.js';
import eduCongNo from './edu-cong-no.js';
import eduBienNhan from './edu-bien-nhan.js';
import eduGoi40 from './edu-goi-40.js';
import eduBuoiGiaoVien from './edu-buoi-giao-vien.js';
import eduDieuChinh from './edu-dieu-chinh.js';
import eduThanhToanDoiNgay from './edu-thanh-toan-doi-ngay.js';
import eduHuyGoi from './edu-huy-goi.js';
import eduGiangDay from './edu-giang-day.js';
import eduBuoiNghi from './edu-buoi-nghi.js';
import eduLichNghi from './edu-lich-nghi.js';
import eduHomNay from './edu-hom-nay.js';
import eduBuoiHomNay from './edu-buoi-hom-nay.js';
import eduDanhSachBuoi from './edu-danh-sach-buoi.js';
import eduTableViews from './edu-table-views.js';
import eduKhoLead from './edu-kho-lead.js';
import eduTimNhanh from './edu-tim-nhanh.js';
import eduViec from './edu-viec.js';
import eduChamSocQueue from './edu-cham-soc-queue.js';
import eduMauTin from './edu-mau-tin.js';
import eduPhuHuynh360 from './edu-phu-huynh-360.js';
import eduTiepNhan from './edu-tiep-nhan.js';
import eduPhanAnh from './edu-phan-anh.js';
import eduLuatNhac from './edu-luat-nhac.js';
import eduTuongTac from './edu-tuong-tac.js';
import eduTrangThaiHv from './edu-trang-thai-hv.js';
import eduDuBaoThu from './edu-du-bao-thu.js';
import eduChamCong from './edu-cham-cong.js';
import eduThuLaoBaBac from './edu-thu-lao-ba-bac.js';
import eduBaoLuu from './edu-bao-luu.js';
import eduChoXepLop from './edu-cho-xep-lop.js';
import eduNghiHan from './edu-nghi-han.js';
import eduDeNghiThu from './edu-de-nghi-thu.js';
import eduKyLuong from './edu-ky-luong.js';
import eduUngLuong from './edu-ung-luong.js';
import eduQrLuong from './edu-qr-luong.js';
import eduPhieuLuong from './edu-phieu-luong.js';
import eduDemQuy from './edu-dem-quy.js';
import eduSiSo from './edu-si-so.js';
import eduTonSach from './edu-ton-sach.js';
import eduHocThu from './edu-hoc-thu.js';
import eduHocThuTuan from './edu-hoc-thu-tuan.js';
import eduMarketing from './edu-marketing.js';
import eduGopTrung from './edu-gop-trung.js';
import eduBaoNghi from './edu-bao-nghi.js';
import eduGoiYBu from './edu-goi-y-bu.js';
import eduCaThem from './edu-ca-them.js';
import eduDiemThuong from './edu-diem-thuong.js';
import eduQuaTang from './edu-qua-tang.js';
import eduDongBoBuoi from './edu-dong-bo-buoi.js';
import eduMocLop from './edu-moc-lop.js';
import eduBaiTapCo from './edu-bai-tap-co.js';
import eduBtvn from './edu-btvn.js';
import eduBtvnCongKhai from './edu-btvn-cong-khai.js';
import eduCongPhuHuynh from './edu-cong-phu-huynh.js';
import eduCongPhuHuynhCongKhai from './edu-cong-phu-huynh-cong-khai.js';
import eduGiaHan from './edu-gia-han.js';
import eduChungNhan from './edu-chung-nhan.js';
import eduChungNhanCongKhai from './edu-chung-nhan-cong-khai.js';
import eduSinhNhat from './edu-sinh-nhat.js';
import eduSuKien from './edu-su-kien.js';
import eduSuKienCongKhai from './edu-su-kien-cong-khai.js';

const routes: readonly AppRouteContribution<Application>[] = [
  ...eduData,
  ...eduActions,
  ...eduHocPhi,
  ...eduLienHe,
  ...eduLienHeDongThoiGian,
  ...eduNhanXet,
  ...eduCrmBackup,
  ...eduHoSoGv,
  ...eduTaiKhoanGv,
  ...eduPhatSach,
  ...eduNoiDungBuoi,
  ...eduNhapCsv,
  ...eduNhapLarkBase,
  ...eduXuatCsv,
  ...eduBaoCao,
  ...eduTraCuu,
  ...eduDoiSoat,
  ...eduDiemDanhTraCuu,
  ...eduHoSo,
  ...eduNhom,
  ...eduKienThuc,
  ...eduKiemTra,
  ...eduImportUniversal,
  ...eduPhieuBao,
  ...eduSoQuy,
  ...eduSoQuyThuChi,
  ...eduSoQuyBaoCao,
  ...eduBangGia,
  ...eduCongNo,
  ...eduGoi40,
  ...eduBienNhan,
  ...eduBuoiNghi,
  ...eduBuoiGiaoVien,
  ...eduDieuChinh,
  ...eduThanhToanDoiNgay,
  ...eduHuyGoi,
  ...eduGiangDay,
  ...eduLichNghi,
  ...eduHomNay,
  ...eduDanhSachBuoi,
  ...eduBaoNghi,
  ...eduGoiYBu,
  ...eduCaThem,
  ...eduDiemThuong,
  ...eduQuaTang,
  ...eduDongBoBuoi,
  ...eduMocLop,
  ...eduBuoiHomNay,
  ...eduTableViews,
  ...eduViec,
  ...eduKhoLead,
  ...eduTimNhanh,
  ...eduChamSocQueue,
  ...eduMauTin,
  ...eduPhuHuynh360,
  ...eduTiepNhan,
  ...eduPhanAnh,
  ...eduLuatNhac,
  ...eduTuongTac,
  ...eduTrangThaiHv,
  ...eduDuBaoThu,
  ...eduChamCong,
  ...eduThuLaoBaBac,
  ...eduDeNghiThu,
  ...eduBaoLuu,
  ...eduNghiHan,
  ...eduChoXepLop,
  ...eduKyLuong,
  ...eduUngLuong,
  ...eduQrLuong,
  ...eduPhieuLuong,
  ...eduDemQuy,
  ...eduSiSo,
  ...eduTonSach,
  ...eduHocThu,
  ...eduHocThuTuan,
  ...eduMarketing,
  ...eduGopTrung,
  ...eduBaiTapCo,
  ...eduBtvn,
  ...eduBtvnCongKhai,
  ...eduCongPhuHuynh,
  ...eduCongPhuHuynhCongKhai,
  ...eduGiaHan,
  ...eduChungNhan,
  ...eduChungNhanCongKhai,
  ...eduSinhNhat,
  ...eduSuKien,
  ...eduSuKienCongKhai,
  ...eduExt,
];

export default routes;
