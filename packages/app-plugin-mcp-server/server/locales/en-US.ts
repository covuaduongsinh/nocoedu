import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  nav: {
    automation: 'Automation',
  },
  authorization: {
    title: 'MCP Server',
    description:
      'Configure and connect external MCP clients such as OpenMausBot.',
    read: 'View configuration',
    configure: 'Update configuration',
    use: 'Connect and call MCP tools',
  },
};

export type McpServerResource = LocaleResource<typeof enUS>;

export default enUS;
