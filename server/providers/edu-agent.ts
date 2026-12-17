import type { OnlineAgentToolContext } from '@nocobase/app-plugin-agents/server/online-agent';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { mcpServerServiceToken } from '@nocobase/app-plugin-mcp-server/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  EDU_MCP_BLOCKED_API_PREFIXES,
  EDU_MCP_BLOCKED_COLLECTIONS,
} from '../edu/mcp-blocklist.js';
import {
  createEduTools,
  EDU_AGENT_SYSTEM_PROMPT,
  EDU_AGENT_TOOLS,
} from '../edu/agent-tools.js';
import { registerEduBotTools } from '../edu/bot-tools.js';

/**
 * Registers read-only NocoEdu lookup & reporting tools with both OnlineAgent and MCP Server, and the tools of the AI
 * assistant account with the MCP Server only.
 */
export default class EduAgentProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-agent';
  private readonly unregisterMcpTools: (() => void)[] = [];

  override async boot(): Promise<void> {
    const database = this.app.container.resolve(databaseManagerToken);
    const tools = createEduTools(database);

    if (this.app.container.has(agentsToken)) {
      const online = this.app.container.resolve(agentsToken).onlineAgent;
      for (const tool of tools) {
        online.configurator.registerTool(tool.name, {
          version: '1',
          definition: () => ({
            description: tool.description,
            inputSchema: tool.inputSchema,
            execute: (
              input: unknown,
              { context }: { context: OnlineAgentToolContext },
            ) =>
              tool.execute(input, {
                authorization: context.authorization,
              }),
          }),
        });
      }

      online.configurator.registerOnlineAgentGlobalScope({
        tool: [...EDU_AGENT_TOOLS],
        systemPromptTemplate: EDU_AGENT_SYSTEM_PROMPT,
      });

      online.configurator.registerOnlineAgentScope('edu-tro-ly', {
        tool: [...EDU_AGENT_TOOLS],
        systemPromptTemplate: EDU_AGENT_SYSTEM_PROMPT,
      });
    }

    if (this.app.container.has(mcpServerServiceToken)) {
      const mcp = this.app.container.resolve(mcpServerServiceToken);
      this.unregisterMcpTools.push(
        mcp.blockCollections(
          EDU_MCP_BLOCKED_COLLECTIONS,
          EDU_MCP_BLOCKED_API_PREFIXES,
        ),
      );
      for (const tool of tools) {
        this.unregisterMcpTools.push(
          mcp.registerTool(tool.name, {
            description: tool.description,
            readOnlyHint: true,
            inputSchema: tool.inputSchema,
            execute: (input, context) =>
              tool.execute(input, { authorization: context.authorization }),
          }),
        );
      }
      this.unregisterMcpTools.push(...registerEduBotTools(mcp, this.app));
    }
  }

  override async shutdown(): Promise<void> {
    while (this.unregisterMcpTools.length > 0) {
      this.unregisterMcpTools.pop()?.();
    }
  }
}
