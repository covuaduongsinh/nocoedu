import { defineTableSource } from '@nocobase/app-plugin-table-views/shared';
import { HOC_VIEN_STATUSES } from './edu-hoc-vien-status.js';

export const hocVienTableSource = defineTableSource({
  key: 'edu.hocVien',
  fields: {
    ma: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    hoTen: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    namSinh: { type: 'number', filter: ['eq', 'gte', 'lte'], sort: true },
    levelKey: {
      type: 'enum',
      filter: ['eq', 'ne'],
      values: ['tot', 'ma', 'tuong', 'xe', 'hau', 'vua'],
      sort: true,
    },
    levelOrder: { type: 'number', filter: ['eq', 'gte', 'lte'], sort: true },
    trangThai: {
      type: 'enum',
      filter: ['eq', 'ne'],
      values: [...HOC_VIEN_STATUSES],
      sort: true,
    },
    soBuoiConLai: {
      type: 'number',
      filter: ['eq', 'gte', 'lte'],
      sort: true,
    },
    coSoId: { type: 'number', filter: ['eq', 'ne'], sort: true },
    lopId: { type: 'number', filter: ['eq', 'ne'], sort: true },
  },
});

export const thanhToanTableSource = defineTableSource({
  key: 'edu.thanhToan',
  fields: {
    ngay: { type: 'date', filter: ['eq', 'gte', 'lte'], sort: true },
    thang: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    soTien: { type: 'number', filter: ['eq', 'gte', 'lte'], sort: true },
    hinhThuc: {
      type: 'enum',
      filter: ['eq', 'ne'],
      values: ['chuyen_khoan', 'tien_mat'],
      sort: true,
    },
    noiDungCk: { type: 'string', filter: ['contains'], sort: false },
    coSoId: { type: 'number', filter: ['eq', 'ne'], sort: true },
    hocVienId: { type: 'number', filter: ['eq'], sort: true },
  },
});

export const lopTableSource = defineTableSource({
  key: 'edu.lop',
  fields: {
    ma: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    ten: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    coSoId: { type: 'number', filter: ['eq', 'ne'], sort: false },
    // Sorting this column orders by `levelOrder` (the route maps it): the keys themselves are not in level order.
    levelKey: {
      type: 'enum',
      filter: ['eq', 'ne'],
      values: ['tot', 'ma', 'tuong', 'xe', 'hau', 'vua'],
      sort: true,
    },
    levelOrder: { type: 'number', filter: [], sort: true },
    trangThai: {
      type: 'enum',
      filter: ['eq', 'ne'],
      values: ['dang_mo', 'da_dong'],
      sort: true,
    },
  },
});

/** The "Cần thu" list: no money and no contact field is filterable, sortable or returned. */
export const canThuTableSource = defineTableSource({
  key: 'edu.canThu',
  fields: {
    ma: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    hoTen: { type: 'string', filter: ['eq', 'ne', 'contains'], sort: true },
    lopId: { type: 'number', filter: ['eq', 'ne'], sort: false },
    soBuoiConLai: { type: 'number', filter: ['eq', 'gte', 'lte'], sort: true },
  },
});
