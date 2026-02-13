/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

// Core agent class
export { OpencodeAgent } from './agent';

// Server management
export { createOpencodeServer } from './server';
export type { OpencodeServer, OpencodeServerOptions } from './server';

// Config and model mapping
export { mapProviderToOpencode, buildOpencodeConfig } from './config';

// Event transformation
export { transformEvent, ToolCallAccumulator } from './events';

// Types
export type { OpencodeAgentOptions, OpencodeStreamEvent, OpencodeSSEEvent, OpencodePart, ToolCallDisplay, ToolCallStatus } from './types';
