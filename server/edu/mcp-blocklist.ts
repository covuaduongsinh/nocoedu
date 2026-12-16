/**
 * The NocoEdu tables the generic MCP tools (`nb_query_records`, `nb_get_record`, `nb_list_collections`,
 * `nb_describe_collection`, `nb_call_api`, ...) never touch, whatever a person's permissions allow: records about
 * children and families, bank lines, and logs. Domain tools (`edu_*`) read what the business needs through their own
 * policies.
 *
 * A change that adds a table of this kind adds its name here in the same change (and, when the table has record
 * routes, their `/api` paths to `EDU_MCP_BLOCKED_API_PREFIXES`); `tests/server/edu-mcp-blocklist.test.ts` fails when a
 * name is dropped. A name that has no table yet is harmless.
 */
export const EDU_MCP_BLOCKED_COLLECTIONS = [
  // Logs: what was exported and imported, not data of the club.
  'eduXuatDuLieuNhatKy',
  'eduNhapLarkNhatKy',
  // Planned tables about families and money (docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md).
  'eduTuongTac',
  'eduPhanAnh',
  'eduHocVienTrangThai',
  // The status history of an admissions contact (G2): read only through the timeline route.
  'eduLienHeLichSu',
  'eduGiaoDichNganHang',
  // The ledger of merged parents (D2-05): its snapshots hold phone numbers, read only through `/gopTrung/*`.
  'eduGopTrung',
  // The cash book (L2-1): money tables are read only through their own routes and permissions.
  'eduQuy',
  'eduSoQuy',
  'eduBoDem',
  'eduKhoaThang',
  // The instalments of a package (L3-3a): money, read only through the package routes.
  'eduDotThu',
  // Who teaches a session besides its teacher (D3-01b): the base of the pay of the coaches.
  'eduBuoiHocGiaoVien',
  // The work record of the coaches (L5-1): pay, private to the administrator and the accountant.
  'eduChamCong',
  // The demands to pay (D1-09a): money asked of a family, read only through `/deNghiThu` and its permission.
  'eduDeNghiThu',
  // The freeze of the sessions of a student (L4-1): read only through `/baoLuu` and its permission.
  'eduBaoLuu',
  // The waiting list (L4-3): read only through `/choXepLop` and its permission.
  'eduChoXepLop',
  // The pay periods, the bonus table and the payouts of the coaches (L5-2): pay, private to the administrator and the accountant.
  'eduKyLuong',
  'eduBacThuong',
  'eduChiLuong',
  'eduKhoanLuong',
  // Pay rates from a day (E-05): what each coach is paid, private to the administrator and the accountant.
  'eduThuLaoMoc',
  // The bank account each coach is paid into (E-09): personal data, read only through `/hoSoGv/taiKhoan/*` by the
  // administrator.
  'eduTaiKhoanGv',
  // The rate of a class and of a session (E-06): what a coach is paid, private to the administrator and the accountant.
  'eduThuLaoLop',
  'eduThuLaoBuoi',
  'eduUngLuong',
  'eduTruUng',
  'eduDemQuy',
  'eduTonSach',
  // The trial lessons (D2-02a): a child who has not enrolled, with the note of a coach.
  'eduHocThu',
  // Names of children and guests who registered for an event (D2-10a).
  'eduSuKien',
  'eduSuKienDangKy',
  // The campaigns and their costs (D2-09): money, read only through `/marketing`.
  'eduChienDich',
  // The exercise library (D3-05a): a coach's exercises and sets are private until shared, a rule only the routes
  // `/baiTapCo/*` and `/boBaiTap/*` apply (the permission itself reads every record).
  'eduBaiTapCo',
  'eduBoBaiTap',
  'eduBoBaiTapMuc',
  // Homework by link (D3-06): the links (hashes of bearer tokens) and the moves a child tried.
  'eduBtvn',
  'eduBtvnLink',
  'eduBtvnLuotLam',
  // Monthly comments about a child (D4-02): a published one is frozen, a rule only `/nhanXet/*` applies (the
  // permission itself updates the text of any record in scope).
  'eduNhanXetThang',
  // The parent portal (D4-01a): the private links of parents and their sessions (hashes of bearer tokens).
  'eduLinkPhuHuynh',
  'eduPhienPhuHuynh',
  // Renewal requests of parents (D4-05): which family asked to go on, answered only through `/giaHan/*`.
  'eduYeuCauGiaHan',
  // Level-up certificates (D4-06): the codes say which child holds what.
  'eduChungNhan',
  // Children booked into a lesson (V-05): written only through `/buoiHoc/themHocVienBu`, which checks the branch.
  'eduDangKyBuoi',
  // Which lessons a child attends (V-06): written only through `/hocVien/caThem/*`, which checks the branch.
  'eduCaThem',
  // Reward points of a child (V-26), written only through `/diemThuong/*`, and their numbers.
  'eduSoDiem',
  'eduMucDiem',
  // Gifts and which child was given them (V-26), written only through `/quaTang/*`.
  'eduQua',
  'eduDoiQua',
  // The club's to-do list (E-01): free text about families and staff, read only through `/viec/*`, which show a task to
  // its author, the person it is given to and the managers of its branch.
  'eduViec',
  // The dated log of a class's timetable and main coach (E-07): an audit record, written and taken back only through
  // `/lop/moc/*`, which keep the class and its sessions in step; a generic write would make the log lie.
  'eduLopMoc',
  // The weekly timetable of a class (E-07): once the class has sessions it changes only through `/lop/moc/*`, a check
  // the record route makes (`/lopLich/createOne`) and the generic record tools would skip.
  'eduLopLich',
] as const;

/**
 * `/api` prefixes refused by `nb_call_api`, whatever the stored settings say.
 */
export const EDU_MCP_BLOCKED_API_PREFIXES: readonly string[] = [
  // The record routes of the monthly comments (D4-02), one of the tables above.
  '/api/nhanXetThang',
  // Reports, some of which name children and say why they left. The whole path, because the report is chosen in the
  // body; the assistant keeps the summary reports through its own tool `edu_bao_cao_tong_hop`.
  '/api/baoCao',
  // The status history with the reasons for leaving (D2-06): never for MCP.
  '/api/hocVien/lichSuTrangThai',
  // The parent portal (D4-01a): making a link hands out a key to the records of a family.
  '/api/congPhuHuynh',
  // The renewal requests of parents (D4-05), with the names of the children.
  '/api/giaHan',
  // The certificates (D4-06): the list names the children and gives their codes.
  '/api/chungNhan',
  // The to-do list (E-01): free text about families and staff.
  '/api/viec',
  // The bank accounts of the coaches (E-09): never for MCP, even masked.
  '/api/hoSoGv/taiKhoan',
  // The salary QR (E-09 PR2): its answer holds the whole account number inside the image address.
  '/api/kyLuong/maQr',
];
