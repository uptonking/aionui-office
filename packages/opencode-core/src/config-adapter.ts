/**
 * OpenCode Config Adapter - Comprehensive Implementation
 *
 * Based on thorough analysis of Gemini CLI Config usage in AionUi app.
 * Implements all 17 critical methods required for full compatibility.
 */

import type { Config } from '@office-ai/aioncli-core';
import { EventEmitter } from 'events';
import { OpenCodeIntegration } from './simple.js';

/**
 * Stub MessageBus that extends EventEmitter
 * Provides full MessageBus API for compatibility
 */
class StubMessageBus extends EventEmitter {
  constructor() {
    super();
  }

  async publish(message: any): Promise<void> {
    // Emit the message for any listeners
    this.emit(message.type, message);
  }

  subscribe(type: string, listener: (message: any) => void): void {
    this.on(type, listener);
  }

  unsubscribe(type: string, listener: (message: any) => void): void {
    this.off(type, listener);
  }

  async request(message: any, timeout?: number): Promise<any> {
    // For request-response pattern, return success
    return { success: true, confirmed: true };
  }
}

/**
 * Stub ToolRegistry with all required methods
 */
class StubToolRegistry {
  private tools: Map<string, any> = new Map();

  getTools(): any[] {
    return Array.from(this.tools.values());
  }

  getTool(name: string): any | null {
    return this.tools.get(name) || null;
  }

  registerTool(tool: any): void {
    if (tool && tool.name) {
      this.tools.set(tool.name, tool);
    }
  }

  unregisterTool(name: string): void {
    this.tools.delete(name);
  }

  hasToolWithName(name: string): boolean {
    return this.tools.has(name);
  }

  getAllToolNames(): string[] {
    return Array.from(this.tools.keys());
  }
}

/**
 * Stub FileDiscoveryService
 */
class StubFileDiscoveryService {
  constructor(private workspace: string) {}

  getWorkingDir(): string {
    return this.workspace;
  }

  async discoverFiles(options?: any): Promise<string[]> {
    return [];
  }

  async searchFiles(pattern: string): Promise<string[]> {
    return [];
  }
}

/**
 * Stub WorkspaceContext
 */
class StubWorkspaceContext {
  constructor(private workspace: string) {}

  getWorkingDir(): string {
    return this.workspace;
  }

  getDirectories(): string[] {
    return [this.workspace];
  }

  isPathInWorkspace(path: string): boolean {
    return path.startsWith(this.workspace);
  }

  resolveWorkspacePath(relativePath: string): string {
    return `${this.workspace}/${relativePath}`;
  }
}

/**
 * Comprehensive OpenCode Config Adapter
 * Implements all 17 critical methods identified in the analysis
 */
export class OpenCodeConfigAdapter {
  private integration: OpenCodeIntegration;
  private messageBus: StubMessageBus;
  private toolRegistry: StubToolRegistry;
  private fileService: StubFileDiscoveryService;
  private workspaceContext: StubWorkspaceContext;
  private userMemory: string = '';
  private model: string;
  private workspace: string;
  private fallbackHandler: any = null;

  constructor(integration: OpenCodeIntegration, options: { model: string; workspace: string }) {
    this.integration = integration;
    this.model = options.model;
    this.workspace = options.workspace;

    // Initialize stubs
    this.messageBus = new StubMessageBus();
    this.toolRegistry = new StubToolRegistry();
    this.fileService = new StubFileDiscoveryService(options.workspace);
    this.workspaceContext = new StubWorkspaceContext(options.workspace);
  }

  // ==================== CORE INITIALIZATION METHODS ====================

  async initialize(): Promise<void> {
    return this.integration.initialize();
  }

  async refreshAuth(authType: any): Promise<void> {
    // OpenCode uses environment variables for auth, no refresh needed
  }

  // ==================== CLIENT & SERVICE GETTERS ====================

  getGeminiClient(): any {
    return this.integration.getGeminiClient();
  }

  async getToolRegistry(): Promise<any> {
    return this.toolRegistry;
  }

  getMessageBus(): any {
    return this.messageBus;
  }

  getSkillManager(): any {
    return {
      filterSkills: () => {},
      getSkills: () => [],
      hasSkill: () => false,
      getSkill: () => null,
    };
  }

  getFileService(): any {
    return this.fileService;
  }

  getContentGeneratorConfig(): any {
    return {
      authType: 'USE_OPENAI',
      model: this.model,
      workspace: this.workspace,
    };
  }

  // ==================== WORKSPACE & CONTEXT METHODS ====================

  getWorkingDir(): string {
    return this.workspace;
  }

  getWorkspaceContext(): any {
    return this.workspaceContext;
  }

  getSessionId(): string {
    return this.integration.getSessionId();
  }

  // ==================== MEMORY & USER DATA METHODS ====================

  getUserMemory(): string {
    return this.userMemory;
  }

  setUserMemory(memory: string): void {
    this.userMemory = memory;
  }

  // ==================== FILE FILTERING & SEARCH METHODS ====================

  getFileFilteringOptions(): any {
    return {
      respectGitIgnore: true,
      respectGeminiIgnore: true,
      enableRecursiveFileSearch: true,
    };
  }

  getEnableRecursiveFileSearch(): boolean {
    return true;
  }

  // ==================== FALLBACK & ERROR HANDLING ====================

  setFallbackModelHandler(handler: any): void {
    this.fallbackHandler = handler;
  }

  // ==================== REQUIRED BY DEPENDENCIES ====================

  getApprovalMode(): any {
    return 'auto'; // Auto-approve all tools for OpenCode
  }

  getDebugMode(): boolean {
    return false;
  }

  getModel(): string {
    return this.model;
  }

  getTargetDir(): string {
    return this.workspace;
  }

  getProxy(): string | undefined {
    return process.env.HTTP_PROXY || process.env.HTTPS_PROXY;
  }

  getTelemetryEnabled(): boolean {
    return false;
  }

  // ==================== ADDITIONAL STUB METHODS ====================

  getPromptRegistry(): any {
    return {
      getPrompts: () => [],
      getPrompt: () => null,
      registerPrompt: () => {},
      unregisterPrompt: () => {},
    };
  }

  getResourceRegistry(): any {
    return {
      getResources: () => [],
      getResource: () => null,
      registerResource: () => {},
      unregisterResource: () => {},
    };
  }

  getGitService(): any {
    return null;
  }

  getFileSystemService(): any {
    return null;
  }

  getModelAvailabilityService(): any {
    return null;
  }

  getModelRouterService(): any {
    return null;
  }

  getModelConfigService(): any {
    return null;
  }

  getContextManager(): any {
    return null;
  }

  getStorage(): any {
    return null;
  }

  getPolicyEngine(): any {
    return null;
  }

  getHookSystem(): any {
    return null;
  }

  getAgentRegistry(): any {
    return null;
  }

  getContentGenerator(): any {
    return null;
  }

  getBaseLlmClient(): any {
    return null;
  }

  getExtensions(): any[] {
    return [];
  }

  getActiveExtensions(): any[] {
    return [];
  }

  getExperiments(): any {
    return null;
  }

  getUserTier(): any {
    return null;
  }

  async getUserQuota(): Promise<any> {
    return null;
  }

  getCodeAssistSetting(): any {
    return null;
  }

  getShellExecutionConfig(): any {
    return null;
  }

  getFileExclusions(): any {
    return null;
  }

  getEventEmitter(): any {
    return this.messageBus;
  }

  getOutputSettings(): any {
    return { format: 'text' };
  }

  getAccessibilitySettings(): any {
    return {};
  }

  getTelemetrySettings(): any {
    return { enabled: false };
  }

  getBugCommandSettings(): any {
    return null;
  }

  getCodebaseInvestigatorSettings(): any {
    return { enabled: false };
  }

  getIntrospectionAgentSettings(): any {
    return { enabled: false };
  }

  getSummarizeToolOutputSettings(): any {
    return {};
  }

  getMaxSessionTurns(): number | undefined {
    return undefined;
  }

  getSessionTokenLimit(): number | undefined {
    return undefined;
  }

  getMaxFolderItems(): number | undefined {
    return undefined;
  }

  getMemoryImportFormat(): string {
    return 'tree';
  }

  getIdeMode(): boolean {
    return false;
  }

  getVimMode(): boolean {
    return false;
  }

  getDisableAutoUpdate(): boolean {
    return false;
  }

  getDisableUpdateNag(): boolean {
    return false;
  }

  getMemoryDiscoveryMaxDirs(): number | undefined {
    return undefined;
  }

  getExcludedProjectEnvVars(): string[] {
    return [];
  }

  getDnsResolutionOrder(): string | undefined {
    return undefined;
  }

  getSamplingParams(): Record<string, unknown> {
    return {};
  }

  getSystemPromptMappings(): any[] {
    return [];
  }

  // ==================== CLEANUP ====================

  async cleanup(): Promise<void> {
    return this.integration.cleanup();
  }
}

/**
 * Factory function to create OpenCode config with comprehensive adapter
 */
export async function createOpenCodeConfig(options: { workspace: string; model?: string; baseUrl?: string; apiKey?: string; platform?: string; providerId?: string; port?: number; serverStartTimeout?: number; requestTimeout?: number }): Promise<Config> {
  const integration = new OpenCodeIntegration(options);
  await integration.initialize();

  const adapter = new OpenCodeConfigAdapter(integration, {
    model: options.model || 'gpt-4',
    workspace: options.workspace,
  });

  // Return as Config type
  return adapter as any as Config;
}
