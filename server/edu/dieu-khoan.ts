import type { ConsentTerms } from '../../shared/edu-dong-y.js';

/**
 * The wording a parent agrees to (D4-07). Every consent is stored with the version it was given to
 * (`eduDongY.phienBanDieuKhoan`), from the parent portal and from `/dongY/ghiNhan` of the staff alike; both refuse any
 * version but the current one.
 *
 * - **Only the Vietnamese text binds.** English and Chinese are translations.
 * - **Changing a word that changes what is agreed to means a new `PHIEN_BAN_DONG_Y`** (at most 32 characters). Consents
 *   given to an earlier version stay in force until withdrawn: they were given to that text, which git keeps.
 * - The owner approves the wording before the portal opens.
 */
export const PHIEN_BAN_DONG_Y = 'dong-y-2026-12';

const vi: ConsentTerms = {
  moDau:
    'Công ty CP Cờ vua Dương Sinh xin phụ huynh cho biết ý kiến về việc xử lý dữ liệu cá nhân của con. Mỗi mục dưới đây được trả lời riêng. Phụ huynh có thể đồng ý hoặc không đồng ý.',
  mucDich: {
    hoc_tap: {
      tieuDe: 'Quản lý việc học',
      noiDung:
        'Đồng ý để trung tâm thu thập, lưu và sử dụng thông tin của con (họ tên, ngày sinh, lớp, điểm danh, kết quả và nhận xét học tập) và của phụ huynh (họ tên, số điện thoại, Zalo) để tổ chức lớp học, theo dõi tiến độ, tính học phí và liên lạc với gia đình.',
    },
    anh_video: {
      tieuDe: 'Ảnh và video',
      noiDung:
        'Đồng ý để trung tâm chụp ảnh, quay video con trong giờ học, giải đấu và sự kiện, và đăng trên trang web, mạng xã hội và tài liệu giới thiệu của trung tâm. Không đồng ý mục này không ảnh hưởng đến việc học của con.',
    },
    xep_hang_cong_khai: {
      tieuDe: 'Tên trong danh sách công khai',
      noiDung:
        'Đồng ý để tên viết tắt của con xuất hiện trong bảng xếp hạng và danh sách công khai của giải đấu, sự kiện. Không đồng ý mục này không ảnh hưởng đến việc học của con.',
    },
  },
  treDongY: 'Con từ đủ 7 tuổi: tôi đã giải thích cho con và con cũng đồng ý.',
  quyen:
    'Phụ huynh có quyền rút lại sự đồng ý bất cứ lúc nào ngay trên trang này; việc rút lại không ảnh hưởng đến những gì đã làm trước đó. Phụ huynh cũng có quyền yêu cầu xem, sửa hoặc xoá dữ liệu của con theo quy định của pháp luật về bảo vệ dữ liệu cá nhân; hãy liên hệ cơ sở con đang học.',
  ghiChuPhapLy: 'Bản tiếng Việt là bản có giá trị pháp lý.',
};

const en: ConsentTerms = {
  moDau:
    'Duong Sinh Chess asks for your decision on how the personal data of your child is processed. Each item below is answered on its own. You may agree or disagree.',
  mucDich: {
    hoc_tap: {
      tieuDe: 'Running the lessons',
      noiDung:
        'I agree that the centre collects, keeps and uses information about my child (name, date of birth, class, attendance, results and comments on learning) and about me (name, phone number, Zalo) to run the classes, follow progress, work out tuition and contact the family.',
    },
    anh_video: {
      tieuDe: 'Photos and videos',
      noiDung:
        'I agree that the centre takes photos and videos of my child in lessons, tournaments and events, and publishes them on its website, social media and leaflets. Disagreeing does not affect the lessons of my child.',
    },
    xep_hang_cong_khai: {
      tieuDe: 'Name on public lists',
      noiDung:
        'I agree that the shortened name of my child appears on rankings and public lists of tournaments and events. Disagreeing does not affect the lessons of my child.',
    },
  },
  treDongY:
    'My child is 7 or older: I have explained this to my child, who agrees too.',
  quyen:
    'You may withdraw your agreement at any time on this page; withdrawing does not change what was done before. You may also ask to see, correct or delete the data of your child, as the law on personal data protection provides; contact the branch where your child learns.',
  ghiChuPhapLy:
    'This is a translation. Only the Vietnamese text has legal effect.',
};

const zh: ConsentTerms = {
  moDau:
    'Duong Sinh 国际象棋就如何处理您孩子的个人信息征求您的意见。以下每一项单独回答，您可以同意或不同意。',
  mucDich: {
    hoc_tap: {
      tieuDe: '教学管理',
      noiDung:
        '同意中心收集、保存并使用孩子的信息（姓名、出生日期、班级、考勤、学习结果和评语）以及家长的信息（姓名、电话、Zalo），用于安排课程、跟踪进度、计算学费和联系家庭。',
    },
    anh_video: {
      tieuDe: '照片和视频',
      noiDung:
        '同意中心在上课、比赛和活动中为孩子拍摄照片和视频，并发布在中心的网站、社交媒体和宣传资料上。不同意本项不影响孩子上课。',
    },
    xep_hang_cong_khai: {
      tieuDe: '公开名单中的姓名',
      noiDung:
        '同意孩子的姓名缩写出现在比赛和活动的排行榜及公开名单中。不同意本项不影响孩子上课。',
    },
  },
  treDongY: '孩子已满 7 岁：我已向孩子说明，孩子也同意。',
  quyen:
    '您可以随时在本页撤回同意；撤回不影响此前已进行的处理。您还可以依照个人数据保护法律要求查看、更正或删除孩子的数据，请联系孩子就读的分部。',
  ghiChuPhapLy: '本文为译文，仅越南语文本具有法律效力。',
};

export const DIEU_KHOAN_DONG_Y = { vi, en, zh } as const;
