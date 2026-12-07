---
name: nocobase-app-plugin-mcp-server
description: Register and configure the NocoBase 3 Streamable HTTP MCP server plugin (@nocobase/app-plugin-mcp-server), add domain-specific MCP tools via mcpServerServiceToken, and connect OpenMausBot using x-api-key.
---

# NocoBase 3 MCP Server Plugin

Use this Skill when integrating `@nocobase/app-plugin-mcp-server` in a NocoBase 3 application, registering domain-specific MCP tools, or connecting OpenMausBot.

## Registration

1. Register the plugin in the application:
   - `server/plugins.ts`: import default from `@nocobase/app-plugin-mcp-server/server`.
   - `client/plugins.ts`: import default from `@nocobase/app-plugin-mcp-server/client` and invoke `mcpServer()`.
2. Run `pnpm nocobase db apply` so the `mcpServerSettings` table migration is applied.
3. Ensure the caller's role or scoped API key grants `mcpServer.configuration` (`use` for `/api/mcp`, `read` / `configure` for `/api/mcpServer/*`).

## Adding Domain Tools

Resolve `mcpServerServiceToken` from `@nocobase/app-plugin-mcp-server/server/tokens` in a `ServiceProvider.boot()` and call `registerTool(name, definition)`. Tool handlers receive `McpToolContext` containing `userId`, `authorization`, `database`, `requestHeaders`, and `app`.

## Security Defaults

The plugin starts with `readOnly: true`, `allowCreate: false`, `allowUpdate: false`, `allowDelete: false`, and blocks sensitive tables (`apikey`, `session`, `account`, `verification`, `mcpServerSettings`, `mutationReceipts`) and auth/key endpoints (`/api/auth`, `/api/apiKeys`, `/api/systemApiKeys`, `/api/users`, `/api/mcp`, `/api/mcpServer`). Prefer scoped API keys when connecting external bots such as OpenMausBot.
