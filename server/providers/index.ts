import ConversationSharingProvider from './conversation-sharing.js';
import EduAgentProvider from './edu-agent.js';
import EduAuthorizationProvider from './edu-authorization.js';
import EduBaoLuuJobProvider from './edu-bao-luu-job.js';
import EduKhoLeadJobProvider from './edu-kho-lead-job.js';
import EduTaoBuoiJobProvider from './edu-tao-buoi-job.js';
import EduBtvnDonProvider from './edu-btvn-don.js';
import EduCongPhuHuynhDonProvider from './edu-cong-phu-huynh-don.js';
import EduNhomMacDinhProvider from './edu-nhom-mac-dinh.js';
import EduLarkMappingProvider from './edu-lark-mapping.js';
import EduRemindersProvider from './edu-reminders.js';
import EduSampleDataProvider from './edu-sample-data.js';
import EduTableViewsProvider from './edu-table-views.js';
import SubmissionProvider from './submission.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  SubmissionProvider,
  ConversationSharingProvider,
  EduAuthorizationProvider,
  EduSampleDataProvider,
  EduLarkMappingProvider,
  EduNhomMacDinhProvider,
  EduTableViewsProvider,
  EduAgentProvider,
  EduRemindersProvider,
  EduBaoLuuJobProvider,
  EduKhoLeadJobProvider,
  EduTaoBuoiJobProvider,
  EduBtvnDonProvider,
  EduCongPhuHuynhDonProvider,
];

export default serviceProviders;
