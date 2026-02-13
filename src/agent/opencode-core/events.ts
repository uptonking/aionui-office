/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { OpencodeSSEEvent, OpencodePart, OpencodeStreamEvent, ToolCallDisplay } from './types';

/**
 * Transform opencode SSE event to AionUI stream event format
 */
export function transformEvent(event: OpencodeSSEEvent, sessionID: string, msgId: string): OpencodeStreamEvent | null {
  const { type, properties } = event;

  // Handle message part updates
  if (type === 'message.part.updated') {
    const part = properties.part as OpencodePart;
    if (!part || part.sessionID !== sessionID) return null;

    return transformPartEvent(part, msgId);
  }

  // Handle session errors
  if (type === 'session.error') {
    if (properties.sessionID !== sessionID) return null;
    const error = properties.error as { name?: string; data?: { message?: string } };
    const errorMsg = error?.data?.message || error?.name || 'Unknown error';
    return {
      type: 'error',
      data: errorMsg,
      msg_id: msgId,
    };
  }

  // Handle session status changes
  if (type === 'session.status') {
    if (properties.sessionID !== sessionID) return null;
    const status = properties.status as { type: string };
    if (status?.type === 'idle') {
      return {
        type: 'finish',
        data: '',
        msg_id: msgId,
      };
    }
  }

  // Handle permission requests (for non-yolo mode)
  if (type === 'permission.asked') {
    if (properties.sessionID !== sessionID) return null;
    // Permission events are handled separately
    return null;
  }

  return null;
}

/**
 * Transform a message part to AionUI event
 */
function transformPartEvent(part: OpencodePart, msgId: string): OpencodeStreamEvent | null {
  // Text content - only emit when complete
  if (part.type === 'text' && part.time?.end && part.text) {
    return {
      type: 'content',
      data: part.text,
      msg_id: msgId,
    };
  }

  // Reasoning/thinking content
  if (part.type === 'reasoning' && part.time?.end && part.text) {
    return {
      type: 'thought',
      data: part.text,
      msg_id: msgId,
    };
  }

  // Tool calls
  if (part.type === 'tool' && part.state) {
    const toolDisplay = transformToolPart(part);
    if (toolDisplay) {
      return {
        type: 'tool_group',
        data: [toolDisplay],
        msg_id: msgId,
      };
    }
  }

  return null;
}

/**
 * Transform tool part to display format
 */
function transformToolPart(part: OpencodePart): ToolCallDisplay | null {
  if (part.type !== 'tool' || !part.state) return null;

  const state = part.state;
  let status: ToolCallDisplay['status'];

  switch (state.status) {
    case 'pending':
      status = 'pending';
      break;
    case 'running':
      status = 'running';
      break;
    case 'completed':
      status = 'success';
      break;
    case 'error':
      status = 'error';
      break;
    default:
      status = 'pending';
  }

  return {
    callId: part.id,
    name: part.tool || 'unknown',
    description: state.title || undefined,
    status,
    input: state.input,
    output: state.output,
    error: state.error,
  };
}

/**
 * Accumulate tool calls from multiple events into a single tool_group
 */
export class ToolCallAccumulator {
  private tools: Map<string, ToolCallDisplay> = new Map();
  private msgId: string;

  constructor(msgId: string) {
    this.msgId = msgId;
  }

  /**
   * Update tool call state, returns event if there are changes
   */
  update(part: OpencodePart): OpencodeStreamEvent | null {
    if (part.type !== 'tool') return null;

    const toolDisplay = transformToolPart(part);
    if (!toolDisplay) return null;

    this.tools.set(part.id, toolDisplay);

    return {
      type: 'tool_group',
      data: Array.from(this.tools.values()),
      msg_id: this.msgId,
    };
  }

  /**
   * Get all accumulated tools
   */
  getTools(): ToolCallDisplay[] {
    return Array.from(this.tools.values());
  }

  /**
   * Clear accumulated tools
   */
  clear(): void {
    this.tools.clear();
  }
}
