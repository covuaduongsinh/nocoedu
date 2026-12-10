/**
 * NocoEdu wording for the 360° file of a family and its risk score (D2-12). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_GIA_DINH_ROWS: readonly Row[] = [
  ['giaDinh.open', 'Rủi ro', 'Risk', '风险'],
  ['giaDinh.title', 'Hồ sơ gia đình', 'Family file', '家庭档案'],
  [
    'giaDinh.description',
    'Điểm rủi ro từ 0 đến 100, tính lúc mở. Mỗi điểm có lý do; không lưu lại.',
    'A risk score from 0 to 100, worked out when opened. Every point has a reason; nothing is stored.',
    '风险分 0 至 100，打开时计算。每一分都有原因，不做存储。',
  ],
  [
    'giaDinh.loadError',
    'Không tải được hồ sơ gia đình.',
    'The family file could not be loaded.',
    '无法加载家庭档案。',
  ],
  ['giaDinh.score', 'Điểm rủi ro', 'Risk score', '风险分'],
  ['giaDinh.stage', 'Giai đoạn', 'Stage', '阶段'],
  ['giaDinh.level.thap', 'Thấp', 'Low', '低'],
  ['giaDinh.level.trung_binh', 'Trung bình', 'Medium', '中'],
  ['giaDinh.level.cao', 'Cao', 'High', '高'],
  ['giaDinh.stages.dang_hoc', 'Đang học', 'Studying', '在读'],
  ['giaDinh.stages.tam_nghi', 'Tạm nghỉ', 'On break', '休学'],
  ['giaDinh.stages.cho_xep_lop', 'Chờ xếp lớp', 'Waiting for class', '待分班'],
  ['giaDinh.stages.hoc_thu', 'Học thử', 'Trial', '试课'],
  ['giaDinh.stages.da_nghi', 'Đã nghỉ', 'Left', '已退出'],
  ['giaDinh.stages.chua_co_con', 'Chưa có con', 'No child yet', '暂无孩子'],
  ['giaDinh.reasons', 'Vì sao', 'Why', '原因'],
  [
    'giaDinh.noReason',
    'Không có lý do nào làm tăng điểm.',
    'Nothing raises the score.',
    '没有任何因素增加分数。',
  ],
  [
    'giaDinh.reason.vang_nhieu',
    'Con vắng {{n}} buổi trong 30 ngày (+{{points}})',
    'A child missed {{n}} sessions in 30 days (+{{points}})',
    '孩子 30 天内缺席 {{n}} 次 (+{{points}})',
  ],
  [
    'giaDinh.reason.sap_het_buoi',
    'Con còn {{n}} buổi, sắp phải đóng kỳ mới (+{{points}})',
    'A child has {{n}} sessions left and the next term is due (+{{points}})',
    '孩子仅剩 {{n}} 节课，即将续费 (+{{points}})',
  ],
  [
    'giaDinh.reason.lau_khong_cham_soc',
    'Đã {{n}} ngày chưa ai gọi gia đình (+{{points}})',
    'Nobody has called the family for {{n}} days (+{{points}})',
    '已 {{n}} 天无人联系家庭 (+{{points}})',
  ],
  [
    'giaDinh.reason.lau_khong_cham_soc_chua_tung',
    'Chưa ai từng gọi gia đình (+{{points}})',
    'Nobody has ever called the family (+{{points}})',
    '从未有人联系过该家庭 (+{{points}})',
  ],
  [
    'giaDinh.reason.phan_anh_mo',
    '{{n}} phản ánh đang mở (+{{points}})',
    '{{n}} open complaint(s) (+{{points}})',
    '{{n}} 条未处理的反馈 (+{{points}})',
  ],
  [
    'giaDinh.missing.phan_anh',
    'Bạn không có quyền xem phản ánh, nên điểm chưa tính phần này.',
    'You may not read complaints, so the score leaves that part out.',
    '您无权查看反馈，因此分数未包含这一部分。',
  ],
  [
    'giaDinh.missing.con',
    'Bạn không có quyền xem học viên của gia đình này, nên điểm chưa tính phần con.',
    'You may not read this family’s students, so the score leaves the children out.',
    '您无权查看该家庭的学员，因此分数未包含孩子部分。',
  ],
  ['giaDinh.children', 'Các con', 'Children', '孩子'],
  [
    'giaDinh.child',
    '{{name}} ({{code}}): còn {{left}} buổi, vắng {{absent}}',
    '{{name}} ({{code}}): {{left}} sessions left, {{absent}} absent',
    '{{name}} ({{code}})：剩余 {{left}} 节，缺席 {{absent}} 次',
  ],
  [
    'giaDinh.lastCall',
    'Lần gọi gần nhất: {{day}}',
    'Last call: {{day}}',
    '最近一次联系：{{day}}',
  ],
  ['giaDinh.neverCalled', 'Chưa từng gọi', 'Never called', '从未联系'],
];
