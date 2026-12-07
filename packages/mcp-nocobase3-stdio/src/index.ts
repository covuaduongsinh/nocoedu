#!/usr/bin/env node

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { createStdioMcpBridge, loadBridgeConfig } from './bridge.js';

export {
  createStdioMcpBridge,
  loadBridgeConfig,
  normalizeMcpUrl,
  type StdioBridgeConfig,
  type StdioMcpBridge,
} from './bridge.js';

async function main(): Promise<void> {
  const config = loadBridgeConfig(process.env);
  const bridge = createStdioMcpBridge(config);
  const transport = new StdioServerTransport();

  const shutdown = async () => {
    await bridge.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('SIGTERM', () => {
    void shutdown();
  });

  await bridge.connect(transport);
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('index.js') ||
    process.argv[1].endsWith('index.ts'));

if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error(
      '[mcp-nocobase3-stdio] Fatal error:',
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  });
}
