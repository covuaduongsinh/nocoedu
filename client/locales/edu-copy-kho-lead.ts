/**
 * NocoEdu wording for the lead pool of a branch (G5, M04). Same shape as `./edu-copy.ts`: `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_KHO_LEAD_ROWS: readonly Row[] = [
  ['khoLead.loc', 'Chưa ai nhận', 'Nobody has it', '无人认领'],
  [
    'khoLead.locBo',
    'Bỏ lọc "Chưa ai nhận"',
    'Clear "Nobody has it"',
    '取消“无人认领”筛选',
  ],
  ['khoLead.chuaAi', 'Chưa ai nhận', 'Nobody has it', '无人认领'],
  [
    'khoLead.phuTrach',
    'Phụ trách: {{name}}',
    'In charge: {{name}}',
    '负责人：{{name}}',
  ],
  ['khoLead.toi', 'Bạn', 'You', '您'],
  ['khoLead.nhan', 'Nhận', 'Take', '认领'],
  ['khoLead.giao', 'Giao', 'Give', '指派'],
  ['khoLead.tha', 'Thả', 'Put back', '放回'],
  [
    'khoLead.giaoTitle',
    'Giao lead cho người khác',
    'Give the lead to someone',
    '将线索指派给他人',
  ],
  [
    'khoLead.giaoHint',
    'Chỉ chọn được quản trị hoặc quản lý của cơ sở này.',
    'Only an administrator or a manager of this branch can be chosen.',
    '只能选择管理员或本校区的管理人员。',
  ],
  ['khoLead.giaoNguoi', 'Giao cho', 'Give to', '指派给'],
  [
    'khoLead.thaTitle',
    'Thả lead về kho',
    'Put the lead back in the pool',
    '将线索放回线索池',
  ],
  [
    'khoLead.thaHint',
    'Lead quay về kho của cơ sở để người khác nhận. Ghi ngắn gọn lý do.',
    'The lead goes back to the branch pool for someone else to take. Say why in a few words.',
    '线索将回到校区线索池，由他人认领。请简要说明原因。',
  ],
  ['khoLead.thaLyDo', 'Lý do thả', 'Reason', '放回原因'],
  [
    'errors.EDU_LEAD_TAKEN',
    'Có người vừa nhận lead này. Tải lại để xem.',
    'Somebody has just taken this lead. Reload to see.',
    '刚刚有人认领了该线索，请刷新查看。',
  ],
  [
    'errors.EDU_LEAD_CLOSED',
    'Liên hệ đã chốt hoặc không chốt thì không nằm trong kho lead.',
    'A closed contact is not in the lead pool.',
    '已结案的咨询不在线索池中。',
  ],
  [
    'errors.EDU_LEAD_IN_POOL',
    'Lead này đang nằm trong kho rồi.',
    'This lead is already in the pool.',
    '该线索已在线索池中。',
  ],
  [
    'errors.EDU_LEAD_RECEIVER_NOT_ALLOWED',
    'Người này không nhận được lead của cơ sở này.',
    'This person cannot take a lead of this branch.',
    '该人员不能接收本校区的线索。',
  ],
];
