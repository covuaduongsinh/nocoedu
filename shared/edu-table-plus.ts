/** What the Lark-style students table may edit in a cell and group by. Shared by the page and the routes. */
export const STUDENT_CELL_FIELDS = ['hoTen', 'namSinh', 'trangThai'] as const;
export const STUDENT_GROUP_FIELDS = ['coSoId', 'lopId', 'trangThai'] as const;

export type StudentCellField = (typeof STUDENT_CELL_FIELDS)[number];
export type StudentGroupField = (typeof STUDENT_GROUP_FIELDS)[number];
