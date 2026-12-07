import EduAuthorizationProvider from './edu-authorization.js';
import EduNhomMacDinhProvider from './edu-nhom-mac-dinh.js';
import EduLarkMappingProvider from './edu-lark-mapping.js';
import EduSampleDataProvider from './edu-sample-data.js';
import CliActionGateProvider from './cli-action-gate.js';
import ConversationSharingProvider from './conversation-sharing.js';
import SubmissionProvider from './submission.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  SubmissionProvider,
  ConversationSharingProvider,
  CliActionGateProvider,
  EduAuthorizationProvider,
  EduSampleDataProvider,
  EduLarkMappingProvider,
  EduNhomMacDinhProvider,
];

export default serviceProviders;
