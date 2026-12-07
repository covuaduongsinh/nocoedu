# `@nocobase/app-plugin-mcp-server`

Streamable HTTP Model Context Protocol (MCP) server plugin for NocoBase 3, designed for OpenMausBot and any standard MCP client.

## Endpoints

- `POST | GET | DELETE /api/mcp`: MCP Streamable HTTP endpoint (stateless JSON response mode). Requires `x-api-key` (or authenticated session) and the `mcpServer.configuration` `use` permission.
- `GET /api/mcpServer/configuration`: Reads the active MCP server policy (`enabled`, `readOnly`, `allowCreate`, `allowUpdate`, `allowDelete`, `allowApiCall`, `maxPageSize`, collection allow/block lists, API allow/deny lists). Requires `read`.
- `PUT /api/mcpServer/configuration`: Updates the persistent MCP configuration in `mcpServerSettings`. Requires `configure`.
- `GET /api/mcpServer/tools`: Lists all built-in and extension MCP tools. Requires `read`.

## Built-in Tools

- `nb_list_collections`
- `nb_describe_collection`
- `nb_query_records`
- `nb_get_record`
- `nb_create_record`
- `nb_update_record`
- `nb_delete_record`
- `nb_list_api_endpoints`
- `nb_call_api`

All collection tools resolve permissions through `authz.database.policyFor()` and execute via `database.repository(name).withPolicy(policy)` so row-level and field-level policies remain strictly enforced.

## Registering Domain Tools

Resolve `mcpServerServiceToken` in a `ServiceProvider.boot()` and call `registerTool(name, definition)`.

## Connecting OpenMausBot

In OpenMausBot (**Plugins -> MCP servers -> Add server**), paste:

```json
{
  "mcpServers": {
    "nocobase": {
      "type": "http",
      "url": "https://your-host/main/api/mcp",
      "headers": {
        "x-api-key": "YOUR_NOCOBASE_API_KEY"
      }
    }
  }
}
```
