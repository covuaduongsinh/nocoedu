/**
 * NocoEdu wording for merging duplicate parents (D2-05). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_GOP_TRUNG_ROWS: readonly Row[] = [
  ['nav.gopTrung', 'Gộp trùng phụ huynh', 'Duplicate parents', '合并重复家长'],
  [
    'gopTrung.navDescription',
    'Gộp hai hồ sơ phụ huynh của cùng một gia đình.',
    'Merge two records of the same parent.',
    '合并同一家庭的两条家长记录。',
  ],
  [
    'gopTrung.title',
    'Gộp trùng phụ huynh',
    'Duplicate parents',
    '合并重复家长',
  ],
  [
    'gopTrung.description',
    'Các phụ huynh có cùng số điện thoại hoặc Zalo. Chọn hồ sơ giữ lại, xem trước rồi xác nhận hai lần. Hồ sơ bị gộp không bị xóa: nó chỉ về hồ sơ giữ lại, và bản ghi đồng ý của nó giữ nguyên.',
    'Parents that share a phone or Zalo number. Pick the record to keep, preview, then confirm twice. A merged record is not deleted: it points at the one kept, and its consents stay as they are.',
    '电话或 Zalo 号码相同的家长。选择要保留的记录，先预览，再确认两次。被合并的记录不会删除：它指向保留的记录，其同意记录保持不变。',
  ],
  [
    'gopTrung.loadError',
    'Không tải được danh sách phụ huynh trùng.',
    'The duplicate parents could not be loaded.',
    '无法加载重复家长列表。',
  ],
  [
    'gopTrung.none',
    'Không có phụ huynh nào trùng số điện thoại.',
    'No parents share a phone number.',
    '没有电话号码重复的家长。',
  ],
  [
    'gopTrung.count',
    '{{count}} nhóm có thể trùng.',
    '{{count}} groups may be duplicates.',
    '{{count}} 组可能重复。',
  ],
  [
    'gopTrung.group',
    '{{count}} hồ sơ cùng số',
    '{{count}} records with the same number',
    '{{count}} 条号码相同的记录',
  ],
  [
    'gopTrung.groupHint',
    'Chọn hồ sơ giữ lại, rồi gộp từng hồ sơ còn lại vào đó, hoặc đánh dấu là hai gia đình khác nhau.',
    'Pick the record to keep, then merge each other one into it, or mark them as two families.',
    '选择要保留的记录，再把其他记录逐一合并进来，或标记为两个不同家庭。',
  ],
  ['gopTrung.keep', 'Giữ lại', 'Keep', '保留'],
  [
    'gopTrung.children',
    '{{count}} con',
    '{{count}} children',
    '{{count}} 个孩子',
  ],
  [
    'gopTrung.previewButton',
    'Xem trước gộp vào {{code}}',
    'Preview merge into {{code}}',
    '预览合并到 {{code}}',
  ],
  ['gopTrung.notDuplicate', 'Không trùng', 'Not a duplicate', '不重复'],
  [
    'gopTrung.markedNotDuplicate',
    'Đã ghi {{kept}} và {{other}} là hai gia đình khác nhau.',
    '{{kept}} and {{other}} were recorded as two families.',
    '已记录 {{kept}} 和 {{other}} 为两个不同家庭。',
  ],
  [
    'gopTrung.dialogTitle',
    'Gộp {{other}} vào {{kept}}',
    'Merge {{other}} into {{kept}}',
    '将 {{other}} 合并到 {{kept}}',
  ],
  [
    'gopTrung.step1',
    'Bước 1/2: kiểm tra những gì sẽ thay đổi.',
    'Step 1 of 2: check what will change.',
    '第 1/2 步：检查将要变更的内容。',
  ],
  [
    'gopTrung.step2',
    'Bước 2/2: gõ mã {{code}} để xác nhận. Việc gộp không hoàn tác được.',
    'Step 2 of 2: type the code {{code}} to confirm. A merge cannot be undone.',
    '第 2/2 步：输入代码 {{code}} 以确认。合并无法撤销。',
  ],
  [
    'gopTrung.change.lienKetChuyen',
    '{{count}} liên kết với học viên chuyển sang hồ sơ giữ lại',
    '{{count}} links to students move to the record kept',
    '{{count}} 条学员关联转到保留的记录',
  ],
  [
    'gopTrung.change.lienKetBoTrung',
    '{{count}} liên kết trùng (cùng học viên) được bỏ',
    '{{count}} duplicate links (same student) are removed',
    '{{count}} 条重复关联（同一学员）被删除',
  ],
  [
    'gopTrung.change.tuongTac',
    '{{count}} lần chăm sóc chuyển sang hồ sơ giữ lại',
    '{{count}} care log entries move to the record kept',
    '{{count}} 条关怀记录转到保留的记录',
  ],
  [
    'gopTrung.change.phanAnh',
    '{{count}} phản ánh chuyển sang hồ sơ giữ lại',
    '{{count}} complaints move to the record kept',
    '{{count}} 条反馈转到保留的记录',
  ],
  [
    'gopTrung.change.lienHe',
    '{{count}} liên hệ tuyển sinh chuyển sang hồ sơ giữ lại',
    '{{count}} admissions contacts move to the record kept',
    '{{count}} 条招生联系人转到保留的记录',
  ],
  [
    'gopTrung.change.dongYTheoChuoi',
    '{{count}} bản ghi đồng ý giữ nguyên (vẫn tra được qua hồ sơ giữ lại)',
    '{{count}} consents stay as they are (still found through the record kept)',
    '{{count}} 条同意记录保持不变（仍可通过保留的记录查到）',
  ],
  [
    'gopTrung.change.tombstone',
    'Hồ sơ {{code}} được giữ lại làm dấu vết, không còn hiện trong danh sách phụ huynh',
    'The record {{code}} is kept as a trace and no longer shows in the parents list',
    '记录 {{code}} 作为痕迹保留，不再显示在家长列表中',
  ],
  ['gopTrung.continue', 'Tiếp tục', 'Continue', '继续'],
  [
    'gopTrung.typeCode',
    'Mã phụ huynh bị gộp ({{code}})',
    'Code of the parent merged ({{code}})',
    '被合并家长的代码（{{code}}）',
  ],
  ['gopTrung.confirm', 'Gộp', 'Merge', '合并'],
  [
    'gopTrung.merged',
    'Đã gộp {{other}} vào {{kept}}.',
    '{{other}} was merged into {{kept}}.',
    '已将 {{other}} 合并到 {{kept}}。',
  ],
  [
    'gopTrung.history',
    'Đã quyết định gần đây',
    'Recent decisions',
    '最近的决定',
  ],
  [
    'gopTrung.decision.gop',
    'Gộp {{other}} vào {{kept}}',
    'Merged {{other}} into {{kept}}',
    '已将 {{other}} 合并到 {{kept}}',
  ],
  [
    'gopTrung.decision.khong_trung',
    '{{kept}} và {{other}} là hai gia đình',
    '{{kept}} and {{other}} are two families',
    '{{kept}} 和 {{other}} 是两个家庭',
  ],
  [
    'errors.EDU_MERGE_STALE',
    'Dữ liệu của hai phụ huynh vừa thay đổi sau khi xem trước. Hãy đóng và xem trước lại.',
    'The two parents changed after the preview. Close and preview again.',
    '预览后两位家长的数据已变更。请关闭后重新预览。',
  ],
  [
    'errors.EDU_ALREADY_MERGED',
    'Phụ huynh này đã được gộp rồi.',
    'This parent was merged already.',
    '该家长已被合并。',
  ],
  [
    'errors.EDU_MERGE_TARGET_MERGED',
    'Hồ sơ chọn giữ lại đã bị gộp vào hồ sơ khác. Hãy giữ hồ sơ đó.',
    'The record to keep was merged into another one. Keep that one instead.',
    '要保留的记录已被合并到另一条记录。请保留那一条。',
  ],
  [
    'errors.EDU_MERGE_CONFIRM',
    'Mã gõ vào không khớp với mã phụ huynh bị gộp.',
    'The code typed is not the code of the parent merged.',
    '输入的代码与被合并家长的代码不一致。',
  ],
  [
    'errors.EDU_PARENT_MERGED',
    'Phụ huynh này thuộc một lần gộp nên được giữ lại, không xóa được.',
    'This parent is part of a merge and is kept: it cannot be deleted.',
    '该家长属于一次合并，需保留，无法删除。',
  ],
];
