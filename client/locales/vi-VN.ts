import fileUi from '../extensions/nocobase-file-component-ui/locales/en-US.js';
import type { AppResource } from './en-US.js';
import { eduViVN } from './edu-copy.js';
import systemEnUS from './system/en-US.js';

/**
 * Vietnamese is the club's language and the application's default. NocoEdu's own pages are fully translated in
 * `./edu-copy.ts`; the template's shell and administration pages (users, permissions) are not translated yet and
 * show the English wording of `./system/` until a Vietnamese copy of that group is added.
 */
const viVN: AppResource = {
  ...systemEnUS,
  // NocoEdu keeps the Workflow management pages the template dropped in 3.0.0-beta.3 (`pages/settings/workflows/`), so
  // their strings, no longer in `./system/`, are written here, extending the system group.
  settings: {
    ...systemEnUS.settings,
    workflows: {
      title: 'Quản lý Workflow',
      description: 'Xem định nghĩa workflow và lịch sử chạy.',
      definitions: 'Định nghĩa',
      executions: 'Lịch sử chạy',
      managementHint:
        'Trong kho mã của dự án, hãy mô tả cho Agent workflow cần tạo, sửa hoặc xóa.',
      documentation: 'Xem tài liệu',
      emptyExecutions: 'Chưa có lần chạy workflow nào được ghi nhận.',
    },
  },
  dataTable: {
    noResults: 'Không có dữ liệu',
    sortAscending: 'Tăng dần',
    sortDescending: 'Giảm dần',
    sort: 'Sắp xếp',
    sortBy: 'Sắp xếp theo',
    filters: 'Bộ lọc',
    filtersApplied: 'Bộ lọc · {{count}}',
    selectPage: 'Chọn tất cả trang này',
    hideColumn: 'Ẩn cột',
    view: 'Chế độ xem',
    toggleColumns: 'Hiển thị cột',
    selectedCount: 'Đã chọn {{selected}} / {{total}} dòng.',
    rowsPerPage: 'Số dòng mỗi trang',
    pageOf: 'Trang {{page}} / {{pageCount}}',
    firstPage: 'Trang đầu',
    previousPage: 'Trang trước',
    nextPage: 'Trang sau',
    lastPage: 'Trang cuối',
    filter: 'Lọc',
    conditionField: 'Trường',
    conditionOp: 'Điều kiện',
    conditionValue: 'Giá trị',
    addCondition: 'Thêm điều kiện lọc',
    removeCondition: 'Xóa {{condition}}',
    ops: {
      eq: 'bằng',
      ne: 'khác',
      contains: 'chứa',
      gte: 'từ',
      lte: 'đến',
      empty: 'trống',
      notEmpty: 'không trống',
    },
    resizeColumn: 'Kéo để đổi độ rộng; nhấp đúp để vừa nội dung',
  },
  ...fileUi,
  edu: eduViVN,
};

export default viVN;
