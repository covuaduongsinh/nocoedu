# `@nocobase/mcp-nocobase3-stdio`

Lightweight `stdio` bridge connecting local MCP clients (such as OpenMausBot) to a NocoBase 3 `/api/mcp` Streamable HTTP endpoint.

## Configuration

Set environment variables (recommended over CLI arguments so credentials never appear on `argv`):

- `NOCOBASE_URL`: NocoBase 3 base URL or full `/api/mcp` URL (for example `http://127.0.0.1:13000/main/api/mcp`)
- `NOCOBASE_API_KEY`: NocoBase 3 API key sent in the `x-api-key` header
- `NOCOBASE_HEADERS` (optional): JSON object of extra headers (for example Cloudflare Access service token headers)

## OpenMausBot example

```json
{
  "mcpServers": {
    "nocoedu": {
      "command": "node",
      "args": [
        "/absolute/path/to/packages/mcp-nocobase3-stdio/dist/src/index.js"
      ],
      "env": {
        "NOCOBASE_URL": "http://127.0.0.1:13000/main/api/mcp",
        "NOCOBASE_API_KEY": "YOUR_NOCOBASE_API_KEY"
      }
    }
  }
}
```
