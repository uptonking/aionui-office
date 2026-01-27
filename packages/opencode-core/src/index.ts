/**
 * @opencode-ai/core
 *
 * Robust OpenCode integration for AionUi
 * Provides GeminiClient-compatible interface for OpenCode CLI
 */

// Export main implementation
export { createOpenCodeConfig, OpenCodeConfigAdapter } from './config-adapter.js';
export { OpenCodeIntegration } from './simple.js';
export { OpenCodeServerManager } from './server-manager.js';

// Export types
export type { Config, GeminiClient, OpenCodeClientConfig, ServerGeminiStreamEvent, ToolCallRequestInfo, Turn } from './types.js';
export type { OpenCodeOptions, OpenCodeConfig, OpenCodeResponse, OpenCodeSessionInfo } from './opencode-types.js';

export { AuthType } from './types.js';

// Default export
export { createOpenCodeConfig as default } from './config-adapter.js';
