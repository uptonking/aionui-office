/**
 * OpenCode Integration for AionUi
 *
 * Provides a GeminiClient-compatible interface for OpenCode CLI.
 * Matches the architecture of @office-ai/aioncli-core for seamless integration.
 */

import { buildOpenCodeConfig } from './config-builder.js';
import { OpenCodeServerManager } from './server-manager.js';
import type { AuthType, Config, GeminiClient, ServerGeminiStreamEvent, Turn } from './types.js';

interface OpenCodeOptions {
  workspace: string;
  model?: string;
  systemPrompt?: string;
  port?: number;
  baseUrl?: string;
  apiKey?: string;
  platform?: string;
  providerId?: string;
}

/**
 * OpenCode Integration Class
 * Implements the Config interface to match Gemini CLI architecture
 */
export class OpenCodeIntegration implements Config {
  private readonly options: OpenCodeOptions;
  private readonly baseURL: string;
  private readonly sessionId: string;

  private serverManager: OpenCodeServerManager;
  private opencodeSessionID: string | null = null;
  private userMemory: string = '';
  private configuredModelString: string | null = null; // e.g., "custom-nvidia/moonshotai-kimi-k2-thinking"

  // Public getter for workspace
  get workspace(): string {
    return this.options.workspace;
  }

  constructor(options: OpenCodeOptions) {
    this.options = options;
    this.baseURL = `http://localhost:${options.port || 4096}`;
    this.sessionId = `opencode-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.serverManager = OpenCodeServerManager.getInstance();
  }

  /**
   * Initialize OpenCode: configure custom model if needed, start server, and create session
   */
  async initialize(): Promise<void> {
    try {
      // If custom provider is configured, create config file with model definition
      // BEFORE starting server so OpenCode can load it on startup
      if (this.options.baseUrl && this.options.apiKey && this.options.model) {
        const { configuredModelString } = await buildOpenCodeConfig({
          workspace: this.options.workspace,
          model: this.options.model,
          baseUrl: this.options.baseUrl,
          apiKey: this.options.apiKey,
        });
        this.configuredModelString = configuredModelString;
      }

      await this.startServer();
      await this.createSession();
    } catch (error) {
      // Cleanup on failure
      await this.cleanup();
      throw error;
    }
  }

  /**
   * Start OpenCode server process using singleton server manager
   */
  private async startServer(): Promise<void> {
    const port = this.options.port || 4096;
    const timeout = 30000; // 30 seconds timeout

    // Pass full provider configuration to server manager
    const config = {
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      platform: this.options.platform,
      providerId: this.options.providerId,
    };

    await this.serverManager.ensureServerRunning(port, this.options.workspace, timeout, config);
  }

  /**
   * Create OpenCode session
   */
  private async createSession(): Promise<void> {
    const response = await fetch(`${this.baseURL}/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-opencode-directory': this.options.workspace,
      },
      body: JSON.stringify({ title: 'AionUi Session' }),
    });

    if (!response.ok) {
      throw new Error(`Failed to create OpenCode session: ${response.statusText}`);
    }

    const data = (await response.json()) as { id: string };
    this.opencodeSessionID = data.id;
  }

  /**
   * Get GeminiClient interface
   */
  getGeminiClient(): GeminiClient {
    return {
      sendMessageStream: this.sendMessageStream.bind(this),
      setTools: async () => {
        // OpenCode manages tools internally
      },
    };
  }

  /**
   * Send message and stream response
   * Core method that implements GeminiClient.sendMessageStream
   */
  private async *sendMessageStream(query: unknown, signal: AbortSignal, _prompt_id: string): AsyncGenerator<ServerGeminiStreamEvent, Turn, unknown> {
    if (!this.opencodeSessionID) {
      throw new Error('OpenCode not initialized. Call initialize() first.');
    }

    // Convert query to text (handle various input formats)
    const text = this.convertQueryToText(query);

    try {
      // Construct model request for OpenCode
      // OpenCode expects: { providerID: string, modelID: string }
      // The configured model string is in format "providerID/modelID"
      let modelRequest: { providerID: string; modelID: string } | undefined;

      if (this.configuredModelString) {
        // Custom model configured via buildOpenCodeConfig
        // Split "custom-nvidia/moonshotai-kimi-k2-thinking" into provider and model
        const [providerID, ...modelParts] = this.configuredModelString.split('/');
        const modelID = modelParts.join('/'); // Rejoin in case model has slashes

        modelRequest = {
          providerID,
          modelID,
        };
      } else if (this.options.model) {
        // Standard model - need to determine provider
        // For now, assume it's in "provider/model" format or just use as modelID
        if (this.options.model.includes('/')) {
          const [providerID, ...modelParts] = this.options.model.split('/');
          const modelID = modelParts.join('/');
          modelRequest = { providerID, modelID };
        }
      }

      // Send prompt to OpenCode
      const requestBody = {
        parts: [{ type: 'text', text }],
        model: modelRequest,
        system: this.options.systemPrompt,
      };

      const response = await fetch(`${this.baseURL}/session/${this.opencodeSessionID}/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-opencode-directory': this.options.workspace,
        },
        body: JSON.stringify(requestBody),
        signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        yield {
          type: 'error',
          data: { message: `OpenCode error: ${errorText}` },
        };
        throw new Error(`OpenCode error: ${errorText}`);
      }

      // Parse JSON response
      let result: any;
      try {
        const responseText = await response.text();
        result = JSON.parse(responseText);
      } catch (parseError) {
        const errorMsg = `Failed to parse OpenCode response: ${parseError instanceof Error ? parseError.message : String(parseError)}`;
        yield {
          type: 'error',
          data: { message: errorMsg },
        };
        throw new Error(errorMsg);
      }

      // Process and yield response parts
      const parts: Array<{ text?: string }> = [];

      if (result.parts && Array.isArray(result.parts)) {
        for (const part of result.parts) {
          if (signal.aborted) break;

          // Handle text parts - yield as Content events
          if (part.type === 'text' && part.text) {
            const event = {
              type: 'content' as const,
              value: part.text,
            };
            yield event;
            parts.push({ text: part.text });
          }

          // Handle reasoning parts (if OpenCode returns them)
          if (part.type === 'reasoning' && part.text) {
            yield {
              type: 'thinking',
              data: { text: part.text },
            };
          }

          // Handle tool calls (if OpenCode returns them)
          if (part.type === 'tool' && part.tool) {
            yield {
              type: 'tool_call_request',
              data: {
                callId: part.callID || `tool-${Date.now()}`,
                name: part.tool,
                args: part.state?.input || {},
                prompt_id: _prompt_id,
                isClientInitiated: false,
              },
            };
          }
        }
      }

      // Yield finished event
      const finishedEvent = {
        type: 'finished' as const,
        value: {
          finishReason: 'STOP',
        },
      };
      yield finishedEvent;

      // Return final turn
      const finalTurn = {
        role: 'model' as const,
        parts: parts.length > 0 ? parts : [{ text: '' }],
      };
      return finalTurn;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        // User cancelled - don't yield error
        return { role: 'model', parts: [{ text: '' }] };
      }
      throw error;
    }
  }

  /**
   * Convert various query formats to text
   */
  private convertQueryToText(query: unknown): string {
    if (typeof query === 'string') {
      return query;
    }

    // Handle array of parts (Gemini format)
    if (Array.isArray(query)) {
      return query
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part === 'object' && 'text' in part) {
            return String(part.text);
          }
          return '';
        })
        .filter(Boolean)
        .join('\n');
    }

    // Handle object with text property
    if (query && typeof query === 'object' && 'text' in query) {
      return String((query as any).text);
    }

    // Fallback: stringify
    return JSON.stringify(query);
  }

  // Config interface methods

  getSessionId(): string {
    return this.sessionId;
  }

  getUserMemory(): string {
    return this.userMemory;
  }

  setUserMemory(memory: string): void {
    this.userMemory = memory;
  }

  async refreshAuth(_authType: AuthType): Promise<void> {
    // OpenCode uses environment variables for auth
    // No action needed
  }

  getSkillManager(): any {
    // Return stub for compatibility
    return {
      filterSkills: () => {},
      getSkills: () => [],
    };
  }

  /**
   * Cleanup: stop server and release resources
   */
  async cleanup(): Promise<void> {
    await this.serverManager.releaseServer();
  }
}

/**
 * Factory function to create OpenCode config
 * Matches the signature expected by loadCliConfig
 */
export async function createOpenCodeConfig(options: OpenCodeOptions): Promise<Config> {
  const config = new OpenCodeIntegration(options);
  await config.initialize();
  return config;
}
