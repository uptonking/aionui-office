/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TProviderWithModel } from '@/common/storage';

/**
 * Stream event types matching AionUI's gemini-cli format
 */
export interface OpencodeStreamEvent {
  type: 'content' | 'tool_group' | 'error' | 'start' | 'finish' | 'thought' | 'info';
  data: unknown;
  msg_id: string;
}

/**
 * Options for creating an OpencodeAgent instance
 */
export interface OpencodeAgentOptions {
  workspace: string;
  proxy?: string;
  model: TProviderWithModel;
  yoloMode?: boolean;
  mcpServers?: Record<string, unknown>;
  presetRules?: string;
  enabledSkills?: string[];
  onStreamEvent: (event: OpencodeStreamEvent) => void;
}

/**
 * Tool call status for UI display
 */
export type ToolCallStatus = 'pending' | 'running' | 'success' | 'error' | 'cancelled' | 'Confirming';

/**
 * Tool call display info for UI
 */
export interface ToolCallDisplay {
  callId: string;
  name: string;
  description?: string;
  status: ToolCallStatus;
  input?: unknown;
  output?: string;
  error?: string;
  confirmationDetails?: {
    type: 'exec' | 'edit' | 'info' | 'mcp';
    title?: string;
    command?: string;
    fileName?: string;
    prompt?: string;
    urls?: string[];
    toolName?: string;
    serverName?: string;
  };
}

/**
 * Opencode SSE event types from the SDK
 */
export interface OpencodeSSEEvent {
  type: string;
  properties: Record<string, unknown>;
}

/**
 * Message part from opencode
 */
export interface OpencodePart {
  id: string;
  sessionID: string;
  messageID: string;
  type: 'text' | 'tool' | 'reasoning' | 'file' | 'step-start' | 'step-finish';
  text?: string;
  tool?: string;
  state?: {
    status: 'pending' | 'running' | 'completed' | 'error';
    input?: unknown;
    output?: string;
    error?: string;
    title?: string;
    metadata?: Record<string, unknown>;
  };
  time?: {
    start?: number;
    end?: number;
  };
}
