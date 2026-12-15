import fileUi from '../extensions/nocobase-file-component-ui/locales/zh-CN.js';
import type { AppResource } from './en-US.js';
import { eduZhCN } from './edu-copy.js';
import systemZhCN from './system/zh-CN.js';

const zhCN: AppResource = {
  // The template's own copy; see `./en-US.ts`.
  ...systemZhCN,
  // NocoEdu keeps the Workflow management pages the template dropped in 3.0.0-beta.3 (`pages/settings/workflows/`), so
  // their strings, no longer in `./system/`, are written here, extending the system group.
  settings: {
    ...systemZhCN.settings,
    workflows: {
      title: '流程管理',
      description: '查看流程定义和执行记录。',
      definitions: '流程定义',
      executions: '执行记录',
      managementHint:
        '在项目仓库中向 Agent 描述需求，即可创建、修改或删除流程。',
      documentation: '查看文档',
      emptyExecutions: '暂无流程执行记录。',
    },
  },
  ...fileUi,
  edu: eduZhCN,
};

export default zhCN;
