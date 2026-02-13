/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { uuid } from '@/common/utils';
import { buildOpencodeConfig, mapProviderToOpencode } from './config';
import { transformEvent, ToolCallAccumulator } from './events';
import { createOpencodeServer, type OpencodeServer } from './server';
import type { OpencodeAgentOptions, OpencodeStreamEvent, OpencodeSSEEvent } from './types';

/**
 * OpencodeAgent - Wrapper for opencode-cli that provides a similar interface to GeminiAgent
 */
export class OpencodeAgent {
  private server: OpencodeServer | null = null;
  private sessionId: string | null = null;
  private abortController: AbortController | null = null;
  private workspace: string;
  private options: OpencodeAgentOptions;
  private onStreamEvent: (event: OpencodeStreamEvent) => void;
  private activeMsgId: string | null = null;
  private toolAccumulator: ToolCallAccumulator | null = null;

  bootstrap: Promise<void>;

  constructor(options: OpencodeAgentOptions) {
    this.workspace = options.workspace;
    this.options = options;
    this.onStreamEvent = options.onStreamEvent;
    this.bootstrap = this.initialize();
  }

  private async initialize(): Promise<void> {
    // Build config from provider settings
    const config = buildOpencodeConfig({
      provider: this.options.model,
      proxy: this.options.proxy,
    });

    // Start opencode server
    this.server = await createOpencodeServer({
      workspace: this.workspace,
      config,
      timeout: 30000,
    });

    console.log(`[OpencodeAgent] Server started at ${this.server.url}`);
  }

  /**
   * Create HTTP client for opencode server
   */
  private getBaseUrl(): string {
    if (!this.server) {
      throw new Error('Opencode server not initialized');
    }
    return this.server.url;
  }

  /**
   * Make HTTP request to opencode server
   */
  private async request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const url = `${this.getBaseUrl()}${path}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-opencode-directory': this.workspace,
    };

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Opencode request failed: ${response.status} ${text}`);
    }

    return response.json();
  }

  /**
   * Create a new session
   */
  private async createSession(): Promise<string> {
    const result = await this.request<{ data?: { id: string } }>('POST', '/session', {
      title: `AionUI Session ${new Date().toISOString()}`,
    });

    if (!result.data?.id) {
      throw new Error('Failed to create session');
    }

    return result.data.id;
  }

  /**
   * Subscribe to SSE events
   */
  private async subscribeEvents(signal: AbortSignal): Promise<ReadableStream<OpencodeSSEEvent>> {
    const url = `${this.getBaseUrl()}/event?directory=${encodeURIComponent(this.workspace)}`;

    const response = await fetch(url, {
      headers: {
        Accept: 'text/event-stream',
      },
      signal,
    });

    if (!response.ok || !response.body) {
      throw new Error('Failed to subscribe to events');
    }

    // Parse SSE stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    return new ReadableStream<OpencodeSSEEvent>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();

          if (done) {
            controller.close();
            return;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                controller.enqueue(data);
              } catch {
                // Ignore parse errors
              }
            }
          }
        } catch (err) {
          if ((err as Error).name !== 'AbortError') {
            controller.error(err);
          } else {
            controller.close();
          }
        }
      },
      cancel() {
        void reader.cancel();
      },
    });
  }

  /**
   * Send a message to the session
   */
  async send(message: string, msgId: string = '', files?: string[]): Promise<void> {
    await this.bootstrap;

    this.abortController = new AbortController();
    this.activeMsgId = msgId || uuid();
    this.toolAccumulator = new ToolCallAccumulator(this.activeMsgId);

    // Emit start event
    this.onStreamEvent({
      type: 'start',
      data: '',
      msg_id: this.activeMsgId,
    });

    try {
      // Create session if needed
      if (!this.sessionId) {
        this.sessionId = await this.createSession();
        console.log(`[OpencodeAgent] Created session: ${this.sessionId}`);
      }

      // Subscribe to events
      const eventStream = await this.subscribeEvents(this.abortController.signal);

      // Start processing events in background
      void this.processEvents(eventStream, this.activeMsgId);

      // Build message parts
      const parts: Array<{ type: string; text?: string; url?: string; mime?: string; filename?: string }> = [{ type: 'text', text: message }];

      // Add file attachments
      if (files && files.length > 0) {
        for (const filePath of files) {
          parts.push({
            type: 'file',
            url: `file://${filePath}`,
            mime: 'text/plain',
            filename: filePath.split('/').pop(),
          });
        }
      }

      // Get model info
      const { providerID, modelID } = mapProviderToOpencode(this.options.model);

      // Send prompt
      await this.request(
        'POST',
        `/session/${this.sessionId}/message`,
        {
          model: {
            providerID,
            modelID,
          },
          parts,
          // System prompt with preset rules
          ...(this.options.presetRules && { system: this.options.presetRules }),
        },
        this.abortController.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        this.onStreamEvent({
          type: 'error',
          data: (err as Error).message,
          msg_id: this.activeMsgId,
        });
      }
      this.onStreamEvent({
        type: 'finish',
        data: '',
        msg_id: this.activeMsgId,
      });
    }
  }

  /**
   * Process SSE events from the stream
   */
  private async processEvents(stream: ReadableStream<OpencodeSSEEvent>, msgId: string): Promise<void> {
    const reader = stream.getReader();

    try {
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        // Transform and emit event
        const transformed = transformEvent(value, this.sessionId!, msgId);
        if (transformed) {
          // For tool events, use accumulator
          if (transformed.type === 'tool_group' && this.toolAccumulator) {
            // Tool accumulator handles merging
            this.onStreamEvent(transformed);
          } else {
            this.onStreamEvent(transformed);
          }

          // Check for finish
          if (transformed.type === 'finish') {
            break;
          }
        }

        // Handle permission requests for yolo mode
        if (value.type === 'permission.asked' && this.options.yoloMode) {
          const permission = value.properties as {
            id: string;
            sessionID: string;
          };
          if (permission.sessionID === this.sessionId) {
            // Auto-approve in yolo mode
            await this.request('POST', '/permission/reply', {
              requestID: permission.id,
              reply: 'allow',
            });
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.error('[OpencodeAgent] Event processing error:', err);
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Stop the current operation
   */
  stop(): void {
    this.abortController?.abort();

    // Abort session if active
    if (this.sessionId) {
      this.request('POST', `/session/${this.sessionId}/abort`, {}).catch(() => {
        // Ignore abort errors
      });
    }
  }

  /**
   * Inject conversation history (for context restoration)
   */
  async injectConversationHistory(_text: string): Promise<void> {
    // Opencode handles history internally via sessions
    // This is a no-op for now, but could be implemented
    // by sending a system message with the history
    console.log('[OpencodeAgent] injectConversationHistory called (no-op)');
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.stop();
    this.server?.close();
    this.server = null;
    this.sessionId = null;
  }
}
