/**
 * OpenCode Type Definitions
 * All TypeScript interfaces and types for OpenCode integration
 */

export interface OpenCodeOptions {
  workspace: string;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  systemPrompt?: string;
  port?: number;
  serverStartTimeout?: number; // Timeout for server startup (default: 10s)
  requestTimeout?: number; // Timeout for API requests (default: 120s)
}

/**
 * OpenCode response part types (matching OpenCode CLI API)
 */
export interface OpenCodeTextPart {
  type: 'text';
  text: string;
  id: string;
  sessionID: string;
  messageID: string;
}

export interface OpenCodeReasoningPart {
  type: 'reasoning';
  text: string;
  id: string;
  sessionID: string;
  messageID: string;
}

export interface OpenCodeToolPart {
  type: 'tool';
  id: string;
  sessionID: string;
  messageID: string;
  callID: string;
  tool: string;
  state: {
    status: 'pending' | 'running' | 'completed' | 'error';
    input: Record<string, unknown>;
    output?: string;
    error?: string;
  };
}

export type OpenCodeResponsePart = OpenCodeTextPart | OpenCodeReasoningPart | OpenCodeToolPart;

export interface OpenCodeResponse {
  info: {
    role: 'assistant';
    id: string;
    sessionID: string;
    time: {
      created: number;
      completed?: number;
    };
    modelID: string;
    providerID: string;
    agent: string;
    cost: number;
    tokens: {
      input: number;
      output: number;
      reasoning: number;
      cache: {
        read: number;
        write: number;
      };
    };
    error?: {
      name: string;
      data?: {
        message?: string;
        statusCode?: number;
        isRetryable?: boolean;
        responseHeaders?: Record<string, string>;
        responseBody?: string;
        metadata?: {
          url?: string;
        };
      };
    };
  };
  parts: OpenCodeResponsePart[];
}

/**
 * OpenCode configuration file structure
 */
export interface OpenCodeConfig {
  provider: Record<string, OpenCodeProviderConfig>;
  model: string;
}

export interface OpenCodeProviderConfig {
  npm: string;
  name: string;
  options: {
    baseURL: string;
    apiKey: string;
    headers: Record<string, string>;
  };
  models: Record<string, OpenCodeModelConfig>;
}

export interface OpenCodeModelConfig {
  name: string;
  id: string;
}

/**
 * OpenCode session info
 */
export interface OpenCodeSessionInfo {
  id: string;
  title: string;
  directory: string;
  time: {
    created: number;
    updated: number;
  };
}
