/**
 * Type definitions compatible with @office-ai/aioncli-core
 */

export interface Turn {
  role: 'user' | 'model';
  parts: Array<{ text?: string }>;
}

export interface ToolCallRequestInfo {
  callId: string;
  name: string;
  args: Record<string, unknown>;
  prompt_id: string;
  isClientInitiated: boolean;
}

export type ServerGeminiStreamEvent = { type: 'content'; value: string } | { type: 'text'; data: { text: string } } | { type: 'tool_call_request'; data: ToolCallRequestInfo } | { type: 'turn_complete'; data: Turn } | { type: 'error'; data: { message: string } } | { type: 'thinking'; data: { text: string } } | { type: 'finished'; value: { finishReason: string } };

export interface GeminiClient {
  sendMessageStream(query: unknown, signal: AbortSignal, prompt_id: string): AsyncGenerator<ServerGeminiStreamEvent, Turn, unknown>;
  setTools(): Promise<void>;
}

export interface Config {
  initialize(): Promise<void>;
  getGeminiClient(): GeminiClient;
  getSessionId(): string;
  getUserMemory(): string;
  setUserMemory(memory: string): void;
  refreshAuth(authType: AuthType): Promise<void>;
  getSkillManager(): any;
}

export enum AuthType {
  USE_GEMINI = 'USE_GEMINI',
  USE_OPENAI = 'USE_OPENAI',
  USE_VERTEX_AI = 'USE_VERTEX_AI',
  LOGIN_WITH_GOOGLE = 'LOGIN_WITH_GOOGLE',
}

export interface OpenCodeClientConfig {
  workspace: string;
  model?: string;
  apiKey?: string;
  baseURL?: string;
  systemPrompt?: string;
  port?: number;
  password?: string;
}
