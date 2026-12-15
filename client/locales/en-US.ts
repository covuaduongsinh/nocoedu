import fileUi from '../extensions/nocobase-file-component-ui/locales/en-US.js';
import type { LocaleResource } from '@nocobase/i18n';

import { eduEnUS } from './edu-copy.js';
import systemEnUS from './system/en-US.js';

const enUS = {
  // The template's own copy: the shell, the sign-in pages, shared components and the homepage. Keep it in
  // `./system/` so a template upgrade can replace it without touching the application's copy below.
  ...systemEnUS,
  // NocoEdu keeps the Workflow management pages the template dropped in 3.0.0-beta.3 (`pages/settings/workflows/`), so
  // their strings, no longer in `./system/`, are written here, extending the system group.
  settings: {
    ...systemEnUS.settings,
    workflows: {
      title: 'Workflow management',
      description: 'View workflow definitions and execution history.',
      definitions: 'Definitions',
      executions: 'Executions',
      managementHint:
        'In your project repository, tell the Agent what workflow you want to create, change, or delete.',
      documentation: 'View documentation',
      emptyExecutions: 'No workflow executions have been recorded yet.',
    },
  },
  ...fileUi,
  edu: eduEnUS,
  // The application's copy goes here, one group per feature. A shared group such as `navigation` is extended by
  // spreading the system one first, `navigation: { ...systemEnUS.navigation, orders: 'Orders' }`, since a group
  // written here replaces the system group of the same name rather than merging with it.
};

/**
 * The shape every locale of this application follows, derived from the English wording above.
 *
 * Anything a plugin does not translate falls back to this namespace, so a term defined here is reused everywhere
 * without each plugin repeating it.
 */
export type AppResource = LocaleResource<typeof enUS>;

export default enUS;
