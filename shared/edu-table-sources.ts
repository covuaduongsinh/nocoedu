import { defineTableSource } from '@nocobase/app-plugin-table-views/shared';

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
      values: ['dang_hoc', 'cho_xep_lop', 'tam_nghi', 'da_nghi'],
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
