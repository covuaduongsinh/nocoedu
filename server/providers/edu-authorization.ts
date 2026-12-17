import {
  authorizationToken,
  type AppAuthorization,
} from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';

import {
  COLLECTIONS,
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
  sachHoc,
  chamSoc,
  trangThaiHv,
  phanAnh,
  luatNhac,
  hoSoGv,
  tuyenSinh,
  khoLead,
  soDu,
  soQuy,
  bangGia,
  thanhToan,
  thanhToanHuy,
  thanhToanSuaNgay,
  goiHocChuyen,
  soDuDieuChinh,
  luong,
  goiHocHuy,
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
} from '../edu/permissions.js';
import { BOT_RESOURCE_ID } from '../edu/bot-resource.js';
import { registerEduRecordAccess } from '../edu/record-access.js';

/**
 * Registers what NocoEdu can authorize: its collections, composite business actions and record scopes. Registration
 * grants nothing; the permission sets in `database/main/seeds` decide who holds which action.
 */
export default class EduAuthorizationProvider extends ServiceProvider<AppPluginApplication> {
  readonly name = 'app.edu-authorization';

  override boot(): Promise<void> {
    // Without the authorization plugin (a runtime composed without it) there is nothing to register with.
    if (!this.app.container.has(authorizationToken)) return Promise.resolve();
    const authz: AppAuthorization =
      this.app.container.resolve(authorizationToken);
    const database = this.app.container.resolve(databaseManagerToken);

    for (const { name, title } of Object.values(COLLECTIONS)) {
      authz.database.collections.add({ name, title });
    }
    registerEduRecordAccess(authz, database);

    authz.ui.sections.add({
      name: 'edu',
      title: 'NocoEdu',
      parent: 'business',
    });
    // One call per resource: each has its own action names, so they do not share a type to loop over.
    const section = { section: 'edu' };
    authz.ui.place(authz.compositeResources.define(coSo), section);
    // The AI assistant account (PLAN-DSC-EDU-MAUSBOT-17). A plain resource, not a business over data: holding it opens
    // no table; each bot tool checks the action itself and returns only what it was written to return.
    authz.settings.add({
      id: BOT_RESOURCE_ID,
      title: 'Trợ lý AI',
      actions: [
        { name: 'read', title: 'Đọc qua công cụ cho trợ lý' },
        { name: 'write', title: 'Ghi qua công cụ cho trợ lý' },
      ],
    });
    authz.ui.place({ type: 'settings', id: BOT_RESOURCE_ID }, section);
    authz.ui.place(authz.compositeResources.define(coSoQuanLy), section);
    authz.ui.place(authz.compositeResources.define(lop), section);
    authz.ui.place(authz.compositeResources.define(lopLich), section);
    authz.ui.place(authz.compositeResources.define(lopNhom), section);
    authz.ui.place(authz.compositeResources.define(chuongTrinh), section);
    authz.ui.place(authz.compositeResources.define(kienThuc), section);
    authz.ui.place(authz.compositeResources.define(kiemTra), section);
    authz.ui.place(authz.compositeResources.define(hocVien), section);
    authz.ui.place(authz.compositeResources.define(phuHuynh), section);
    authz.ui.place(authz.compositeResources.define(lienKet), section);
    authz.ui.place(authz.compositeResources.define(dongY), section);
    authz.ui.place(authz.compositeResources.define(buoiHoc), section);
    authz.ui.place(authz.compositeResources.define(diemDanh), section);
    authz.ui.place(authz.compositeResources.define(goiHoc), section);
    authz.ui.place(authz.compositeResources.define(thanhToan), section);
    authz.ui.place(authz.compositeResources.define(thanhToanHuy), section);
    authz.ui.place(authz.compositeResources.define(thanhToanSuaNgay), section);
    authz.ui.place(authz.compositeResources.define(goiHocChuyen), section);
    authz.ui.place(authz.compositeResources.define(soDuDieuChinh), section);
    authz.ui.place(authz.compositeResources.define(luong), section);
    authz.ui.place(authz.compositeResources.define(goiHocHuy), section);
    authz.ui.place(authz.compositeResources.define(deNghiThu), section);
    authz.ui.place(authz.compositeResources.define(baoLuu), section);
    authz.ui.place(authz.compositeResources.define(choXepLop), section);
    authz.ui.place(authz.compositeResources.define(hocThu), section);
    authz.ui.place(authz.compositeResources.define(suKien), section);
    authz.ui.place(authz.compositeResources.define(marketing), section);
    authz.ui.place(authz.compositeResources.define(gopTrung), section);
    authz.ui.place(authz.compositeResources.define(baiTapCo), section);
    authz.ui.place(authz.compositeResources.define(btvn), section);
    authz.ui.place(authz.compositeResources.define(congPhuHuynh), section);
    authz.ui.place(authz.compositeResources.define(giaHan), section);
    authz.ui.place(authz.compositeResources.define(chungNhan), section);
    authz.ui.place(authz.compositeResources.define(viec), section);
    authz.ui.place(authz.compositeResources.define(khoLead), section);
    authz.ui.place(authz.compositeResources.define(soDu), section);
    authz.ui.place(authz.compositeResources.define(soQuy), section);
    authz.ui.place(authz.compositeResources.define(bangGia), section);
    authz.ui.place(authz.compositeResources.define(nhanXet), section);
    authz.ui.place(authz.compositeResources.define(baoCao), section);
    authz.ui.place(authz.compositeResources.define(sach), section);
    authz.ui.place(authz.compositeResources.define(phatSach), section);
    authz.ui.place(authz.compositeResources.define(tuyenSinh), section);
    authz.ui.place(authz.compositeResources.define(hoSoGv), section);
    authz.ui.place(authz.compositeResources.define(sachHoc), section);
    authz.ui.place(authz.compositeResources.define(chamSoc), section);
    authz.ui.place(authz.compositeResources.define(trangThaiHv), section);
    authz.ui.place(authz.compositeResources.define(phanAnh), section);
    authz.ui.place(authz.compositeResources.define(luatNhac), section);
    authz.ui.place(authz.compositeResources.define(heThong), section);
    authz.ui.place(authz.compositeResources.define(ext), section);
    return Promise.resolve();
  }
}
