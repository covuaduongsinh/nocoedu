/**
 * NocoEdu wording for the care queue page and the home card (D2-04b). Same shape as `./edu-copy.ts`:
 * `[key, Tiếng Việt, English, 中文]`. The opening lines are fixed text, never generated.
 */
type Row = readonly [key: string, vi: string, en: string, zh: string];

export const EDU_HANG_DOI_ROWS: readonly Row[] = [
  ['nav.chamSoc', 'Chăm sóc hôm nay', 'Care today', '今日跟进'],
  ['hangDoi.title', 'Chăm sóc hôm nay', 'Care today', '今日跟进'],
  [
    'hangDoi.description',
    'Ai cần gọi trước, vì sao và đã chờ bao lâu. Việc quá hạn lên đầu. Chỉ ghi điều phụ huynh nói với trung tâm; không ghi sức khoẻ hay hoàn cảnh gia đình.',
    'Who to call first, why and how long they have waited. Overdue work comes first. Write only what the family told the center; no health or family circumstances.',
    '先联系谁、为什么、已等待多久。逾期事项排在最前。只记录家长对中心说的话，不记录健康或家庭情况。',
  ],
  [
    'hangDoi.summary',
    '{{total}} việc cần làm, {{late}} đã quá hạn.',
    '{{total}} to do, {{late}} overdue.',
    '共 {{total}} 项待办，其中 {{late}} 项已逾期。',
  ],
  [
    'hangDoi.sla',
    'Tuần này gọi đúng hạn {{done}}/{{total}} liên hệ mới.',
    'This week {{done}}/{{total}} new contacts were called on time.',
    '本周 {{done}}/{{total}} 个新线索按时联系。',
  ],
  [
    'hangDoi.loadError',
    'Không tải được hàng đợi chăm sóc.',
    'The care queue could not be loaded.',
    '无法加载跟进队列。',
  ],
  [
    'hangDoi.empty',
    'Hôm nay không còn việc chăm sóc nào.',
    'Nothing is left to do today.',
    '今天没有待办的跟进事项。',
  ],
  [
    'hangDoi.called',
    'Đã gọi {{calls}} lần',
    'Called {{calls}} times, no answer',
    '已拨打 {{calls}} 次未接',
  ],
  [
    'hangDoi.late',
    'Trễ {{hours}} giờ',
    '{{hours}} h late',
    '逾期 {{hours}} 小时',
  ],
  ['hangDoi.call', 'Gọi', 'Call', '拨打'],
  ['hangDoi.zalo', 'Zalo', 'Zalo', 'Zalo'],
  ['hangDoi.openComplaint', 'Mở phản ánh', 'Open complaint', '打开投诉'],

  ['hangDoi.signal.lead_moi', 'Liên hệ mới', 'New contact', '新线索'],
  [
    'hangDoi.signal.lead_den_hen',
    'Đến hẹn gọi lại',
    'Call-back due',
    '到期回访',
  ],
  [
    'hangDoi.signal.goi_sau_nhan_xet',
    'Gọi sau nhận xét',
    'Call after review',
    '点评后回访',
  ],
  ['hangDoi.signal.sap_het_buoi', 'Sắp hết buổi', 'Running out', '课时将尽'],
  ['hangDoi.signal.vang_nhieu', 'Vắng nhiều', 'Often absent', '频繁缺勤'],
  ['hangDoi.signal.win_back', 'Mời quay lại', 'Win back', '邀请回归'],
  ['hangDoi.signal.hv_moi', 'Học viên mới', 'New student', '新学员'],
  [
    'hangDoi.signal.hoc_thu_chua_ket_qua',
    'Học thử chưa có kết quả',
    'Trial without outcome',
    '试听未记录结果',
  ],
  [
    'hangDoi.signal.phan_anh_qua_han',
    'Phản ánh quá hạn',
    'Overdue complaint',
    '投诉逾期',
  ],

  [
    'hangDoi.why.lead_moi',
    'Liên hệ vào ngày {{day}}, chưa ai gọi.',
    'Came in on {{day}}, nobody has called yet.',
    '{{day}} 登记，尚无人联系。',
  ],
  [
    'hangDoi.why.lead_den_hen',
    'Đã hẹn gọi lại từ ngày {{day}}.',
    'A call-back was set for {{day}}.',
    '约定 {{day}} 回访。',
  ],
  [
    'hangDoi.why.goi_sau_nhan_xet',
    'Nhận xét tháng đã gửi; đến ngày {{day}} nên gọi hỏi thăm.',
    'The monthly review went out; from {{day}} a call is due.',
    '月度点评已发送；自 {{day}} 起应回访。',
  ],
  [
    'hangDoi.why.sap_het_buoi',
    'Còn ít buổi hoặc nợ buổi, chưa có phiếu báo hay liên hệ gần đây.',
    'Few sessions left or owed, no notice or recent talk.',
    '剩余课时很少或已欠课，近期无通知或联系。',
  ],
  [
    'hangDoi.why.vang_nhieu',
    'Vắng nhiều buổi từ ngày {{day}}.',
    'Absent often since {{day}}.',
    '自 {{day}} 起多次缺勤。',
  ],
  [
    'hangDoi.why.win_back',
    'Nghỉ học từ ngày {{day}}, chưa ai gọi lại.',
    'Left on {{day}}, nobody has called since.',
    '{{day}} 退学，此后无人联系。',
  ],
  [
    'hangDoi.why.hv_moi',
    'Vào học ngày {{day}}, nên hỏi thăm tuần đầu.',
    'Started on {{day}}, a check-in is due.',
    '{{day}} 入学，应在首周回访。',
  ],
  [
    'hangDoi.why.hoc_thu_chua_ket_qua',
    'Học thử ngày {{day}}, chưa ghi kết quả.',
    'Tried a lesson on {{day}}, no outcome written yet.',
    '{{day}} 试听，尚未记录结果。',
  ],
  [
    'hangDoi.why.phan_anh_qua_han',
    'Phản ánh đã quá hạn xử lý từ ngày {{day}}, chưa giải quyết.',
    'The complaint has been past its deadline since {{day}} and is not resolved.',
    '投诉自 {{day}} 起已超过处理期限，尚未解决。',
  ],

  [
    'hangDoi.script.lead_moi',
    'Chào anh/chị, em gọi từ trung tâm cờ vua. Anh/chị vừa để lại thông tin cho bé; em xin hỏi bé bao nhiêu tuổi và anh/chị muốn bé học vào thời gian nào ạ?',
    'Hello, I am calling from the chess center. You left your details for your child; may I ask their age and when they would like to study?',
    '您好，我是国际象棋中心的老师。您为孩子留了信息；请问孩子多大，希望什么时间上课？',
  ],
  [
    'hangDoi.script.lead_den_hen',
    'Chào anh/chị, hôm trước mình hẹn em gọi lại. Anh/chị đã tiện nghe em trao đổi tiếp về lịch học của bé chưa ạ?',
    'Hello, we agreed I would call back today. Is it a good time to talk about your child’s schedule?',
    '您好，之前约好今天回电。现在方便聊聊孩子的上课安排吗？',
  ],
  [
    'hangDoi.script.goi_sau_nhan_xet',
    'Chào anh/chị, em gọi để hỏi thăm sau nhận xét tháng vừa rồi của bé. Anh/chị thấy bé tiến bộ thế nào và có điều gì cần trung tâm hỗ trợ thêm không ạ?',
    'Hello, I am following up on last month’s review. How has your child been doing, and is there anything we can help with?',
    '您好，我想就上月的点评回访一下。孩子进步如何，有什么需要中心协助的吗？',
  ],
  [
    'hangDoi.script.sap_het_buoi',
    'Chào anh/chị, bé sắp học hết số buổi hiện có. Em báo trước để anh/chị tiện sắp xếp đợt học tiếp theo ạ.',
    'Hello, your child is close to finishing the current sessions. I wanted to let you know early so the next term is easy to arrange.',
    '您好，孩子当前课时快上完了。提前告知，方便您安排下一期。',
  ],
  [
    'hangDoi.script.vang_nhieu',
    'Chào anh/chị, mấy tuần nay bé vắng một số buổi. Em hỏi thăm xem bé có khó khăn gì về lịch học để trung tâm sắp xếp lại giúp ạ.',
    'Hello, your child has missed some sessions lately. I am checking whether the schedule is a problem so we can rearrange it.',
    '您好，孩子最近缺了几节课。想了解是不是时间安排上有困难，中心可以帮忙调整。',
  ],
  [
    'hangDoi.script.win_back',
    'Chào anh/chị, lâu rồi trung tâm chưa gặp bé. Hiện có lớp mới phù hợp; anh/chị có muốn em gửi lịch để bé quay lại học thử không ạ?',
    'Hello, we have not seen your child for a while. A suitable class has opened; may I send the schedule for a trial return?',
    '您好，很久没见到孩子了。现有合适的新班级；需要我发课表让孩子回来试听吗？',
  ],
  [
    'hangDoi.script.hv_moi',
    'Chào anh/chị, bé đã bắt đầu học được ít ngày. Em hỏi thăm xem bé có quen lớp và anh/chị có góp ý gì cho buổi đầu không ạ?',
    'Hello, your child started a few days ago. How are they settling in, and do you have any feedback on the first sessions?',
    '您好，孩子入学几天了。适应得怎么样，对前几节课有什么建议吗？',
  ],
  [
    'hangDoi.script.hoc_thu_chua_ket_qua',
    'Chào anh/chị, bé vừa học thử ở trung tâm. Em hỏi thăm bé thấy buổi học thế nào và anh/chị có muốn em giữ chỗ cho bé không ạ?',
    'Hello, your child tried a lesson with us. How did they find it, and shall I keep a place for them?',
    '您好，孩子刚来试听过。孩子感觉如何，需要为他保留名额吗？',
  ],
  [
    'hangDoi.script.phan_anh_qua_han',
    'Chào anh/chị, trung tâm xin lỗi vì chưa phản hồi kịp phản ánh của anh/chị. Em xin cập nhật hướng xử lý ngay hôm nay ạ.',
    'Hello, we apologize for the delay in answering your complaint. I would like to update you on how we are handling it today.',
    '您好，对于未能及时回复您的投诉，我们深表歉意。今天向您说明处理方案。',
  ],

  [
    'hangDoi.signal.bao_luu_sap_het',
    'Bảo lưu sắp hết hạn',
    'Freeze ending',
    '保留即将到期',
  ],
  [
    'hangDoi.signal.bao_luu_qua_han',
    'Bảo lưu quá hạn',
    'Freeze past its deadline',
    '保留已逾期',
  ],
  [
    'hangDoi.signal.bao_luu_hen_ve',
    'Quá ngày hẹn quay lại',
    'Did not come back',
    '未按约定返回',
  ],
  [
    'hangDoi.why.bao_luu_sap_het',
    'Bảo lưu hết hạn ngày {{day}}. Quá ngày đó số buổi còn lại sẽ mất.',
    'The freeze ends on {{day}}. After that the sessions left are lost.',
    '保留于 {{day}} 到期，逾期后剩余课时作废。',
  ],
  [
    'hangDoi.why.bao_luu_qua_han',
    'Bảo lưu đã hết hạn từ ngày {{day}} mà chưa xử lý.',
    'The freeze ended on {{day}} and has not been processed.',
    '保留已于 {{day}} 到期，尚未处理。',
  ],
  [
    'hangDoi.why.bao_luu_hen_ve',
    'Phụ huynh hẹn cho bé học lại ngày {{day}}, đến nay chưa thấy.',
    'The family expected to be back on {{day}}.',
    '家长约定 {{day}} 返回上课，至今未到。',
  ],
  [
    'hangDoi.script.bao_luu_sap_het',
    'Chào anh/chị, thời gian bảo lưu của bé sắp hết. Anh/chị dự định cho bé học lại khi nào để em xếp lớp ạ?',
    'Hello, the freeze of your child is about to end. When would you like them to come back, so I can place them in a class?',
    '您好，孩子的课时保留即将到期。您打算什么时候让孩子回来上课？我好安排班级。',
  ],
  [
    'hangDoi.script.bao_luu_qua_han',
    'Chào anh/chị, thời gian bảo lưu của bé đã đến hạn. Em gọi để trao đổi việc cho bé học lại ạ.',
    'Hello, the freeze of your child has reached its deadline. I am calling to talk about coming back.',
    '您好，孩子的课时保留已到期。想和您商量孩子返回上课的事。',
  ],
  [
    'hangDoi.script.bao_luu_hen_ve',
    'Chào anh/chị, trước anh/chị hẹn cho bé học lại vào dịp này. Em hỏi thăm bé đã sẵn sàng chưa ạ?',
    'Hello, you expected your child to be back around now. Are they ready?',
    '您好，之前您说孩子这时候回来上课。孩子准备好了吗？',
  ],
  [
    'hangDoi.overdueTitle',
    'Gọi trước: bảo lưu đã quá hạn',
    'Call first: freezes past their deadline',
    '优先致电：已逾期的保留',
  ],
  ['hangDoi.openFreeze', 'Mở bảo lưu', 'Open freezes', '打开保留列表'],

  ['hangDoi.card.title', 'Chăm sóc hôm nay', 'Care today', '今日跟进'],
  [
    'hangDoi.card.hint',
    '{{total}} việc, {{late}} quá hạn.',
    '{{total}} to do, {{late}} overdue.',
    '{{total}} 项待办，{{late}} 项逾期。',
  ],
  ['hangDoi.card.open', 'Mở hàng đợi', 'Open the queue', '打开队列'],
];
