# Optimized Plan: Bundle OpenCode with GeminiClient-Compatible Wrapper Package

## Executive Summary

Create a standalone package `@opencode-ai/core` at the project root that wraps the `opencode-ai` npm package with a **GeminiClient-compatible API**. This allows OpenCode to be used as a drop-in replacement for `@office-ai/aioncli-core` , enabling seamless switching between Gemini and OpenCode via the `BUNDLED_CLI_PROVIDER` environment variable.

## Key Changes from Previous Plan

1. **Package Location**: Create at project root (`packages/opencode-core/`) instead of external OpenCode repo
2. **API Compatibility**: Implement GeminiClient-compatible interface (adapter pattern)
3. **Drop-in Replacement**: Same API as `@office-ai/aioncli-core`, no agent code changes needed
4. **Simpler Integration**: Existing GeminiAgent works with both implementations
5. **Local Development**: Package lives in AionUi monorepo for easier maintenance

## Current Architecture Understanding

### Agent Types in AionUi

```
1. Gemini Agent (In-Process Bundled)
   GeminiAgentManager → GeminiAgent → @office-ai/aioncli-core → GeminiClient

2. ACP Agent (External CLI via JSON-RPC)
   AcpAgentManager → AcpAgent → AcpConnection → External CLI (claude, opencode, etc.)

3. Codex Agent (Direct API)
   CodexAgentManager → CodexAgent → OpenAI API
```

### Target Architecture

**No new agent type needed!** Use existing GeminiAgent with different backend:

```
GeminiAgent with Gemini Backend:
   GeminiAgentManager → GeminiAgent → @office-ai/aioncli-core → GeminiClient → Google API

GeminiAgent with OpenCode Backend:
   GeminiAgentManager → GeminiAgent → @opencode-ai/core → OpenCodeClient (GeminiClient API) → opencode-ai
```

## Implementation Plan

### Phase 1: Create Monorepo Structure

#### Step 1.1: Initialize Packages Directory

**Location**: `/Users/yaoo/Documents/repos/office/aionui-office/packages/opencode-core`

```bash
mkdir -p packages/opencode-core/src
cd packages/opencode-core
```

#### Step 1.2: Create package.json

**File**: `packages/opencode-core/package.json`

```json
{
  "name": "@opencode-ai/core",
  "version": "1.0.0",
  "description": "OpenCode Core Library - GeminiClient-compatible wrapper for opencode-ai",
  "license": "Apache-2.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsc",
    "typecheck": "tsc --noEmit",
    "watch": "tsc --watch"
  },
  "dependencies": {
    "opencode-ai": "^1.0.0"
  },
  "devDependencies": {
    "typescript": "^5.8.3"
  }
}
```

#### Step 1.3: Create tsconfig.json

**File**: `packages/opencode-core/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "lib": ["ES2022"],
    "moduleResolution": "bundler",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

---

### Phase 2: Implement GeminiClient-Compatible API

#### Step 2.1: Analyze GeminiClient Interface

First, let's understand what API we need to implement by examining `@office-ai/aioncli-core` :

**Key interfaces to implement**:

```typescript
// From @office-ai/aioncli-core
export interface GeminiClient {
  sendMessageStream(query: unknown, signal: AbortSignal, prompt_id: string): AsyncGenerator<ServerGeminiStreamEvent, Turn, unknown>;
}

export interface Config {
  initialize(): Promise<void>;
  getGeminiClient(): GeminiClient;
  getSessionId(): string;
  getUserMemory(): string;
  setUserMemory(memory: string): void;
  getSkillManager(): SkillManager;
  // ... other methods
}

export type ServerGeminiStreamEvent = { type: 'text'; data: { text: string } } | { type: 'tool_call_request'; data: ToolCallRequestInfo } | { type: 'turn_complete'; data: Turn } | { type: 'error'; data: { message: string } };
```

#### Step 2.2: Create Type Definitions

**File**: `packages/opencode-core/src/types.ts`

```typescript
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

export type ServerGeminiStreamEvent = { type: 'text'; data: { text: string } } | { type: 'tool_call_request'; data: ToolCallRequestInfo } | { type: 'turn_complete'; data: Turn } | { type: 'error'; data: { message: string } } | { type: 'thinking'; data: { text: string } } | { type: 'tool_result'; data: { callId: string; result: unknown } };

export interface GeminiClient {
  sendMessageStream(query: unknown, signal: AbortSignal, prompt_id: string): AsyncGenerator<ServerGeminiStreamEvent, Turn, unknown>;
}

export interface Config {
  initialize(): Promise<void>;
  getGeminiClient(): GeminiClient;
  getSessionId(): string;
  getUserMemory(): string;
  setUserMemory(memory: string): void;
  refreshAuth(authType: AuthType): Promise<void>;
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
}
```

#### Step 2.3: Implement OpenCodeClient (GeminiClient Adapter)

**File**: `packages/opencode-core/src/client.ts`

```typescript
import type { GeminiClient, ServerGeminiStreamEvent, Turn, OpenCodeClientConfig } from './types.js';

/**
 * OpenCodeClient - Adapter that implements GeminiClient interface
 * Internally uses opencode-ai package
 */
export class OpenCodeClient implements GeminiClient {
  private config: OpenCodeClientConfig;
  private session: any = null; // OpenCode session type

  constructor(config: OpenCodeClientConfig) {
    this.config = config;
  }

  async initialize(): Promise<void> {
    // Import opencode-ai dynamically
    const opencode = await import('opencode-ai');

    // Initialize OpenCode session
    this.session = await opencode.createSession({
      directory: this.config.workspace,
      model: this.config.model,
      apiKey: this.config.apiKey,
      baseURL: this.config.baseURL,
      systemPrompt: this.config.systemPrompt,
    });
  }

  /**
   * Send message and stream response
   * Implements GeminiClient.sendMessageStream interface
   */
  async *sendMessageStream(query: unknown, signal: AbortSignal, prompt_id: string): AsyncGenerator<ServerGeminiStreamEvent, Turn, unknown> {
    if (!this.session) {
      throw new Error('OpenCodeClient not initialized. Call initialize() first.');
    }

    try {
      // Convert query to OpenCode format
      const message = this.convertQueryToMessage(query);

      // Send message to OpenCode and get stream
      const stream = await this.session.sendMessage(message, { signal });

      // Convert OpenCode events to GeminiClient events
      for await (const event of stream) {
        const geminiEvent = this.convertToGeminiEvent(event);
        if (geminiEvent) {
          yield geminiEvent;
        }
      }

      // Return final turn
      return {
        role: 'model',
        parts: [{ text: 'Response complete' }],
      };
    } catch (error) {
      // Convert error to GeminiClient error format
      yield {
        type: 'error',
        data: {
          message: error instanceof Error ? error.message : String(error),
        },
      };

      throw error;
    }
  }

  /**
   * Convert query to OpenCode message format
   */
  private convertQueryToMessage(query: unknown): string {
    if (typeof query === 'string') {
      return query;
    }

    if (Array.isArray(query)) {
      return query
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part === 'object' && 'text' in part) {
            return part.text;
          }
          return '';
        })
        .join('\n');
    }

    if (query && typeof query === 'object' && 'text' in query) {
      return (query as { text: string }).text;
    }

    return String(query);
  }

  /**
   * Convert OpenCode event to GeminiClient event format
   */
  private convertToGeminiEvent(event: any): ServerGeminiStreamEvent | null {
    // Map OpenCode event types to GeminiClient event types
    switch (event.type) {
      case 'text':
      case 'content':
        return {
          type: 'text',
          data: { text: event.content || event.text || '' },
        };

      case 'thinking':
        return {
          type: 'thinking',
          data: { text: event.content || '' },
        };

      case 'tool_call':
        return {
          type: 'tool_call_request',
          data: {
            callId: event.id || `tool-${Date.now()}`,
            name: event.name || event.tool || '',
            args: event.arguments || event.args || {},
            prompt_id: '',
            isClientInitiated: false,
          },
        };

      case 'tool_result':
        return {
          type: 'tool_result',
          data: {
            callId: event.id || '',
            result: event.result,
          },
        };

      case 'error':
        return {
          type: 'error',
          data: {
            message: event.message || event.error || 'Unknown error',
          },
        };

      case 'complete':
      case 'done':
        return {
          type: 'turn_complete',
          data: {
            role: 'model',
            parts: [{ text: event.content || '' }],
          },
        };

      default:
        // Unknown event type, skip
        return null;
    }
  }

  /**
   * Stop current execution
   */
  async stop(): Promise<void> {
    if (this.session && typeof this.session.stop === 'function') {
      await this.session.stop();
    }
  }

  /**
   * Clean up resources
   */
  async destroy(): Promise<void> {
    if (this.session && typeof this.session.destroy === 'function') {
      await this.session.destroy();
    }
    this.session = null;
  }
}
```

#### Step 2.4: Implement Config Adapter

**File**: `packages/opencode-core/src/config.ts`

```typescript
import { OpenCodeClient } from './client.js';
import type { Config, GeminiClient, AuthType, OpenCodeClientConfig } from './types.js';

/**
 * Config - Adapter that implements Config interface from @office-ai/aioncli-core
 */
export class OpenCodeConfig implements Config {
  private client: OpenCodeClient;
  private sessionId: string;
  private userMemory: string = '';

  constructor(config: OpenCodeClientConfig) {
    this.client = new OpenCodeClient(config);
    this.sessionId = `opencode-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  async initialize(): Promise<void> {
    await this.client.initialize();
  }

  getGeminiClient(): GeminiClient {
    return this.client;
  }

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
    // OpenCode handles auth internally, no-op
  }

  // Stub methods for compatibility
  getSkillManager(): any {
    return {
      filterSkills: () => {},
      getSkills: () => [],
    };
  }
}
```

#### Step 2.5: Create Main Export

**File**: `packages/opencode-core/src/index.ts`

```typescript
/**
 * @opencode-ai/core
 *
 * GeminiClient-compatible wrapper for opencode-ai
 * Drop-in replacement for @office-ai/aioncli-core
 */

// Export main classes
export { OpenCodeClient } from './client.js';
export { OpenCodeConfig } from './config.js';

// Export types (compatible with @office-ai/aioncli-core)
export type { GeminiClient, Config, ServerGeminiStreamEvent, Turn, ToolCallRequestInfo, OpenCodeClientConfig } from './types.js';

export { AuthType } from './types.js';

// Export helper function to create config (similar to loadCliConfig)
export async function loadOpenCodeConfig(options: { workspace: string; model?: string; apiKey?: string; baseURL?: string; systemPrompt?: string }): Promise<Config> {
  const config = new OpenCodeConfig({
    workspace: options.workspace,
    model: options.model,
    apiKey: options.apiKey,
    baseURL: options.baseURL,
    systemPrompt: options.systemPrompt,
  });

  await config.initialize();
  return config;
}
```

---

### Phase 3: Build and Install Package

#### Step 3.1: Install Dependencies

```bash
cd packages/opencode-core
npm install opencode-ai
npm install --save-dev typescript
```

#### Step 3.2: Build Package

```bash
cd packages/opencode-core
npm run build
```

#### Step 3.3: Link Package to Main Project

**Update root package.json**:

```json
{
  "name": "AionUi",
  "dependencies": {
    "@office-ai/aioncli-core": "^0.24.0",
    "@opencode-ai/core": "file:./packages/opencode-core"
  },
  "workspaces": ["packages/*"]
}
```

**Install**:

```bash
cd /Users/yaoo/Documents/repos/office/aionui-office
npm install
```

---

### Phase 4: Implement CLI Provider Selection

#### Step 4.1: Create CLI Provider Types

**File**: `src/types/cliProviderTypes.ts`

```typescript
/**
 * Bundled CLI Provider Types
 */

export type BundledCliProvider = 'gemini' | 'opencode';

/**
 * Get the bundled CLI provider from environment variable
 */
export function getBundledCliProvider(): BundledCliProvider {
  const envValue = process.env.BUNDLED_CLI_PROVIDER?.toLowerCase();

  if (envValue === 'opencode') {
    return 'opencode';
  }

  return 'gemini'; // Default
}

/**
 * Check if a CLI provider package is available
 */
export function isCliProviderAvailable(provider: BundledCliProvider): boolean {
  try {
    if (provider === 'gemini') {
      require.resolve('@office-ai/aioncli-core');
      return true;
    }
    if (provider === 'opencode') {
      require.resolve('@opencode-ai/core');
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Validate and return fallback if unavailable
 */
export function validateCliProvider(provider: BundledCliProvider): BundledCliProvider {
  if (isCliProviderAvailable(provider)) {
    return provider;
  }

  console.warn(`[CLI Provider] ${provider} not available, falling back to gemini`);
  return 'gemini';
}
```

#### Step 4.2: Update GeminiAgent to Support Provider Selection

**File**: `src/agent/gemini/cli/config.ts`

Add provider selection logic:

```typescript
import { getBundledCliProvider, validateCliProvider } from '@/types/cliProviderTypes';

export async function loadCliConfig(options: LoadCliConfigOptions): Promise<Config> {
  // Determine which CLI provider to use
  const provider = validateCliProvider(getBundledCliProvider());

  if (provider === 'opencode') {
    // Use OpenCode implementation
    const { loadOpenCodeConfig } = await import('@opencode-ai/core');

    return await loadOpenCodeConfig({
      workspace: options.workspace,
      model: options.model,
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: process.env.OPENAI_BASE_URL,
      systemPrompt: options.settings?.systemPrompt,
    });
  }

  // Default: use Gemini implementation
  const { Config } = await import('@office-ai/aioncli-core');

  // ... existing Gemini config loading logic
  return new Config({
    workspace: options.workspace,
    settings: options.settings,
    // ... other options
  });
}
```

---

### Phase 5: Environment Variable Configuration

#### Step 5.1: Add .env.example

**File**: `.env.example`

```bash
# Bundled CLI Provider Selection
# Options: 'gemini' (default) | 'opencode'
# BUNDLED_CLI_PROVIDER=gemini

# Example: Use OpenCode as the bundled CLI provider
# BUNDLED_CLI_PROVIDER=opencode

# OpenAI API Configuration (for OpenCode)
# OPENAI_API_KEY=your-api-key
# OPENAI_BASE_URL=https://api.openai.com/v1
```

#### Step 5.2: Add npm Scripts

**File**: `package.json`

```json
{
  "scripts": {
    "start": "cross-env electron-forge start",
    "start:opencode": "cross-env BUNDLED_CLI_PROVIDER=opencode electron-forge start",
    "webui": "npm run cli -- --webui",
    "webui:opencode": "cross-env BUNDLED_CLI_PROVIDER=opencode npm run cli -- --webui",
    "build": "node scripts/build-with-builder.js auto --mac --arm64 --x64",
    "build:opencode": "cross-env BUNDLED_CLI_PROVIDER=opencode node scripts/build-with-builder.js auto --mac --arm64 --x64",

    "opencode:build": "cd packages/opencode-core && npm run build",
    "opencode:watch": "cd packages/opencode-core && npm run watch"
  }
}
```

#### Step 5.3: Add Validation in forge.config.ts

**File**: `forge.config.ts`

```typescript
// Validate BUNDLED_CLI_PROVIDER at build time
const bundledCliProvider = process.env.BUNDLED_CLI_PROVIDER;
if (bundledCliProvider && !['gemini', 'opencode'].includes(bundledCliProvider)) {
  console.warn(`[forge] Invalid BUNDLED_CLI_PROVIDER: ${bundledCliProvider}, using default (gemini)`);
}

if (bundledCliProvider === 'opencode') {
  console.log('[forge] 🚀 Building with OpenCode CLI provider');
} else {
  console.log('[forge] 📦 Building with Gemini CLI provider (default)');
}
```

---

## Implementation Steps Summary

### Step 1: Create Package Structure

```bash
cd /Users/yaoo/Documents/repos/office/aionui-office
mkdir -p packages/opencode-core/src
cd packages/opencode-core
```

### Step 2: Create Package Files

```bash
# Create package.json, tsconfig.json
# Create src/types.ts, src/client.ts, src/config.ts, src/index.ts
```

### Step 3: Install Dependencies

```bash
npm install opencode-ai
npm install --save-dev typescript
```

### Step 4: Build Package

```bash
npm run build
```

### Step 5: Link to Main Project

```bash
cd ../..
# Update root package.json with workspace and dependency
npm install
```

### Step 6: Update GeminiAgent Config Loading

```bash
# Update src/agent/gemini/cli/config.ts
# Add src/types/cliProviderTypes.ts
```

### Step 7: Test

```bash
# Test with Gemini (default)
npm start

# Test with OpenCode
npm run start:opencode
```

---

## Key Design Decisions

### 1. GeminiClient-Compatible API

**Why?**

- **No agent code changes**: Existing GeminiAgent works with both implementations
- **Drop-in replacement**: Just swap the package
- **Type safety**: Same TypeScript interfaces
- **Easier testing**: Can test both implementations with same test suite

### 2. Adapter Pattern

**Benefits**:

- Translates between OpenCode API and GeminiClient API
- Isolates OpenCode-specific logic
- Easy to maintain and update
- Clear separation of concerns

### 3. Package at Project Root

**Why?**

- **Local development**: Easier to modify and test
- **Version control**: Changes tracked in same repo
- **Build integration**: Part of main build process
- **No external dependencies**: Self-contained

### 4. Dynamic Import in Config Loader

**Benefits**:

- Only loads required package
- Reduces bundle size
- Runtime provider selection
- Graceful fallback

---

## Architecture Comparison

### Before (Current)

```
GeminiAgent
  └─> loadCliConfig()
      └─> @office-ai/aioncli-core
          └─> GeminiClient
              └─> Google API
```

### After (With OpenCode)

```
GeminiAgent
  └─> loadCliConfig()
      ├─> [if BUNDLED_CLI_PROVIDER=gemini]
      │   └─> @office-ai/aioncli-core
      │       └─> GeminiClient
      │           └─> Google API
      │
      └─> [if BUNDLED_CLI_PROVIDER=opencode]
          └─> @opencode-ai/core
              └─> OpenCodeClient (implements GeminiClient)
                  └─> opencode-ai
                      └─> OpenAI API
```

---

## Benefits of This Approach

✅ **Zero Agent Changes** - GeminiAgent works with both implementations
✅ **API Compatibility** - Same interface as @office-ai/aioncli-core
✅ **Local Package** - Easy to develop and maintain
✅ **Environment Variable** - Simple switching via BUNDLED_CLI_PROVIDER
✅ **Backward Compatible** - Defaults to Gemini
✅ **Type Safe** - Full TypeScript support
✅ **Extensible** - Easy to add more providers
✅ **Monorepo Structure** - Clean package organization

---

## Success Criteria

- [ ] `@opencode-ai/core` package builds successfully
- [ ] OpenCodeClient implements GeminiClient interface
- [ ] Event conversion works correctly
- [ ] GeminiAgent works with OpenCode backend
- [ ] `BUNDLED_CLI_PROVIDER=gemini npm start` uses Gemini
- [ ] `BUNDLED_CLI_PROVIDER=opencode npm start` uses OpenCode
- [ ] Invalid provider falls back to Gemini
- [ ] Existing Gemini conversations still work
- [ ] No changes needed to GeminiAgent code
- [ ] Build process works with both providers

---

## Future Enhancements

### 1. Add More Event Types

Support additional OpenCode event types:

- File operations
- Tool confirmations
- Progress indicators

### 2. Improve Error Handling

Better error mapping between OpenCode and GeminiClient:

- Rate limiting
- Authentication errors
- Network errors

### 3. Add Configuration Options

Support OpenCode-specific features:

- Custom tools
- File watchers
- Code analysis

### 4. Performance Optimization

- Event batching
- Streaming optimization
- Memory management

---

## Directory Structure

```
aionui-office/
├── packages/
│   └── opencode-core/
│       ├── package.json
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts          # Main exports
│       │   ├── types.ts          # Type definitions
│       │   ├── client.ts         # OpenCodeClient (GeminiClient adapter)
│       │   └── config.ts         # Config adapter
│       └── dist/                 # Built output
├── src/
│   ├── agent/
│   │   └── gemini/
│   │       ├── index.ts          # GeminiAgent (unchanged)
│   │       └── cli/
│   │           └── config.ts     # Updated with provider selection
│   └── types/
│       └── cliProviderTypes.ts   # Provider selection logic
├── package.json                  # Updated with workspace
└── .env.example                  # Environment variable docs
```

---

## Next Steps

1. ✅ **Create package structure** at `packages/opencode-core/`
2. ✅ **Implement OpenCodeClient** with GeminiClient-compatible API
3. ✅ **Implement Config adapter**
4. ✅ **Build package** and link to main project
5. ✅ **Update loadCliConfig** with provider selection
6. ✅ **Add environment variable** support
7. ✅ **Test with both providers**
8. ✅ **Update documentation**

---

## Questions Resolved

1. ✅ **Where to create package?** - At project root in `packages/opencode-core/`
2. ✅ **What API to implement?** - GeminiClient-compatible interface
3. ✅ **How to integrate?** - Update loadCliConfig with dynamic import
4. ✅ **How to switch?** - Environment variable `BUNDLED_CLI_PROVIDER`
5. ✅ **Need new agent?** - No, reuse existing GeminiAgent
