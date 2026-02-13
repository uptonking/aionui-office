# Plan: Add Bundled OpenCode-CLI-Mini

## Overview

Add a new bundled CLI agent (opencode-cli-mini) alongside the existing bundled gemini-cli. Users can select which bundled CLI to use via an icon selector in the chat interface (guid page).

## Current Architecture Analysis

### Conversation Types in AionUI

| Type               | Description                          | Implementation                         |
| ------------------ | ------------------------------------ | -------------------------------------- |
| `gemini`           | Bundled gemini-cli                   | Internal via `@office-ai/aioncli-core` |
| `acp`              | External CLI agents via ACP protocol | claude, opencode, qwen, etc.           |
| `codex`            | OpenAI Codex CLI                     | Standalone integration                 |
| `openclaw-gateway` | OpenClaw WebSocket mode              | Gateway-based                          |
| `nanobot`          | Nanobot CLI                          | Standalone integration                 |

### Bundled Gemini-CLI Integration (Reference)

- **Package**: `@office-ai/aioncli-core` (npm dependency)
- **Agent**: `src/agent/gemini/index.ts` - `GeminiAgent` class
- **Manager**: `src/process/task/GeminiAgentManager.ts`
- **Worker**: `src/worker/gemini.ts`
- **Type**: `'gemini'` in `TChatConversation`

### Key Insight

- `'gemini'` type = bundled gemini-cli (internal, no external CLI needed)
- `'acp'` with opencode backend = external opencode-cli via ACP protocol (existing, keep unchanged)
- New `'opencode-mini'` type = bundled opencode-cli (internal, similar to gemini)

### UI Architecture (guid page)

- Agent selector in `src/renderer/pages/guid/index.tsx`
- `AGENT_LOGO_MAP` maps backend types to logos
- `availableAgents` list populated from `ipcBridge.acpConversation.getAvailableAgents`
- OpenCode logo already exists: `src/renderer/assets/logos/opencode.svg`

## Implementation Plan

### Phase 1: Create OpenCode Core Wrapper Package

Create a wrapper module in this project that wraps opencode-cli functionality for use in AionUI.

**Location**: `src/agent/opencode-core/` (in aionui-office project)

**Dependencies**:

- `opencode-ai` - npm package that provides the opencode CLI binary
- Uses `@opencode-ai/sdk` v2 internally (re-exported from opencode-ai)

**Key exports** (`src/agent/opencode-core/index.ts`):

```typescript
// Core agent class (similar to GeminiAgent)
export { OpencodeAgent } from './agent';
export type { OpencodeAgentOptions, OpencodeStreamEvent } from './types';

// Config and model mapping
export { mapProviderToOpencode } from './config';

// Re-export SDK types for convenience
export type { OpencodeClient } from 'opencode-ai/sdk/v2';
```

**Implementation approach**:

The opencode SDK works as follows:

1. `createOpencodeServer()` spawns `opencode serve --hostname=127.0.0.1 --port=PORT`
2. `createOpencodeClient()` creates HTTP client to communicate with server
3. `client.session.create()` creates a new session
4. `client.session.prompt()` sends messages
5. `client.event.subscribe()` returns SSE stream for real-time events

**OpencodeAgent wrapper** will:

1. Start opencode server on initialization (lazy, per-workspace)
2. Create session and manage lifecycle
3. Transform opencode SSE events to match gemini-cli event format:
   - `message.part.updated` (type=text) → `content`
   - `message.part.updated` (type=tool) → `tool_group`
   - `message.part.updated` (type=reasoning) → `thought`
   - `session.error` → `error`
   - `session.status` (idle) → `finish`
4. Handle permission requests (for yolo mode)

**Event transformation example**:

```typescript
// Opencode SSE event
{
  type: 'message.part.updated',
  properties: {
    part: {
      type: 'text',
      text: 'Hello world',
      time: { end: 123456 }
    }
  }
}

// Transformed to AionUI format
{
  type: 'content',
  data: 'Hello world',
  msg_id: 'xxx'
}
```

### Phase 2: Add OpenCode Agent to AionUI

#### 2.1 Create Agent Class

**File**: `src/agent/opencode/index.ts`

```typescript
import { createOpencodeClient, createOpencodeServer } from '@office-ai/opencode-core';

export class OpencodeAgent {
  private client: OpencodeClient;
  private sessionId: string | null = null;
  bootstrap: Promise<void>;

  constructor(options: OpencodeAgentOptions) {
    this.bootstrap = this.initialize(options);
  }

  async send(message: string, msg_id: string, files?: string[]): Promise<void>;
  stop(): void;
  async injectConversationHistory(text: string): Promise<void>;
}
```

#### 2.2 Create Agent Manager

**File**: `src/process/task/OpencodeAgentManager.ts`

```typescript
export class OpencodeAgentManager extends BaseAgentManager<OpencodeAgentData, string> {
  // Similar structure to GeminiAgentManager
  // Handle opencode-specific message transformation
  // Manage tool confirmations
}
```

#### 2.3 Create Worker

**File**: `src/worker/opencode.ts`

```typescript
import { OpencodeAgent } from '@/agent/opencode';
import { forkTask } from './utils';

export default forkTask(({ data }, pipe) => {
  const agent = new OpencodeAgent({
    ...data,
    onStreamEvent(event) {
      pipe.call('opencode.message', event);
    },
  });
  // Handle IPC messages: stop.stream, init.history, send.message
  return agent.bootstrap;
});
```

#### 2.4 Update WorkerManage

**File**: `src/process/WorkerManage.ts`

```typescript
case 'opencode-mini': {
  const task = new OpencodeAgentManager({
    workspace: conversation.extra.workspace,
    conversation_id: conversation.id,
    presetRules: conversation.extra.presetRules,
    enabledSkills: conversation.extra.enabledSkills,
    yoloMode: options?.yoloMode,
  }, conversation.model);
  if (!options?.skipCache) {
    taskList.push({ id: conversation.id, task });
  }
  return task;
}
```

### Phase 3: Update Storage Types

**File**: `src/common/storage.ts`

Add new conversation type after `'gemini'`:

```typescript
| IChatConversation<
    'opencode-mini',
    {
      workspace: string;
      customWorkspace?: boolean;
      webSearchEngine?: 'google' | 'default';
      lastTokenUsage?: TokenUsageData;
      contextFileName?: string;
      presetRules?: string;
      enabledSkills?: string[];
      presetAssistantId?: string;
    }
  >
```

### Phase 4: UI Changes

#### 4.1 Update Guid Page Agent Selector

**File**: `src/renderer/pages/guid/index.tsx`

The guid page already has:

- `AGENT_LOGO_MAP` with `opencode: OpenCodeLogo`
- Agent selector dropdown

Changes needed:

1. Add `'opencode-mini'` as a special bundled agent option (like `'gemini'`)
2. Show both gemini and opencode-mini icons for bundled CLI selection
3. Handle `'opencode-mini'` in `handleSend()` similar to `'gemini'`

```typescript
// In handleSend(), add case for opencode-mini:
if (selectedAgent === 'opencode-mini' || (isPreset && finalEffectiveAgentType === 'opencode-mini')) {
  const conversation = await ipcBridge.conversation.create.invoke({
    type: 'opencode-mini',
    name: input,
    model: currentModel,
    extra: {
      workspace: finalWorkspace,
      customWorkspace: isCustomWorkspace,
      presetRules: isPreset ? presetRules : undefined,
      enabledSkills: isPreset ? enabledSkills : undefined,
      presetAssistantId: isPreset ? agentInfo?.customAgentId : undefined,
    },
  });
  // ... navigate to conversation
}
```

#### 4.2 Create OpenCode Chat Components

**Files**:

- `src/renderer/pages/conversation/opencode/OpencodeChat.tsx`
- `src/renderer/pages/conversation/opencode/OpencodeSendBox.tsx`

These can largely mirror the gemini components with opencode-specific adjustments.

#### 4.3 Update ChatConversation Router

**File**: `src/renderer/pages/conversation/ChatConversation.tsx`

Add routing for `'opencode-mini'` type to render `OpencodeChat`.

#### 4.4 Update ChatSider

**File**: `src/renderer/pages/conversation/ChatSider.tsx`

```typescript
} else if (conversation?.type === 'opencode-mini') {
  workspaceNode = <ChatWorkspace
    conversation_id={conversation.id}
    workspace={conversation.extra.workspace}
    eventPrefix='opencode'
    messageApi={messageApi}
  />;
}
```

### Phase 5: IPC Bridge Updates

#### 5.1 Add OpenCode Conversation Bridge

**File**: `src/process/bridge/opencodeConversationBridge.ts`

Similar to `geminiConversationBridge.ts`:

- Handle `opencode.message` events
- Route to correct conversation
- Transform messages for UI

#### 5.2 Update IPC Bridge Types

**File**: `src/common/ipcBridge.ts`

Add opencode channels:

```typescript
opencodeConversation: {
  responseStream: EventChannel<IResponseMessage>;
  // ... other channels
}
```

### Phase 6: Model Configuration Sharing

Both bundled CLIs should use the same model configuration from Settings.

**Model Mapping** (`src/agent/opencode/modelAdapter.ts`):

```typescript
import type { TProviderWithModel } from '@/common/storage';

export function mapProviderToOpencode(provider: TProviderWithModel): {
  providerID: string;
  modelID: string;
} {
  // Map AionUI provider config to opencode provider/model format
  // e.g., platform: 'openai' → providerID: 'openai'
  // e.g., platform: 'anthropic' → providerID: 'anthropic'
  // e.g., platform: 'gemini' → providerID: 'google'
}
```

### Phase 7: Feature Parity

| Feature              | Gemini-CLI | OpenCode-Mini            |
| -------------------- | ---------- | ------------------------ |
| Streaming            | ✓          | ✓                        |
| Tool calls           | ✓          | ✓                        |
| File references (@)  | ✓          | ✓ (via file attachment)  |
| MCP servers          | ✓          | ✓                        |
| Skills               | ✓          | ✓                        |
| Yolo mode            | ✓          | ✓ (via permission rules) |
| Conversation history | ✓          | ✓                        |
| Web search           | ✓          | ✓                        |

## File Structure

```
src/
├── agent/
│   ├── gemini/              # Existing bundled gemini-cli
│   │   ├── index.ts
│   │   ├── cli/
│   │   └── ...
│   ├── opencode-core/       # New: opencode wrapper module
│   │   ├── index.ts         # Main exports
│   │   ├── agent.ts         # OpencodeAgent class
│   │   ├── server.ts        # Server lifecycle management
│   │   ├── events.ts        # Event transformation
│   │   ├── config.ts        # Provider mapping
│   │   └── types.ts         # Type definitions
│   └── opencode/            # New: AionUI integration
│       └── index.ts         # Re-exports from opencode-core
├── process/
│   ├── task/
│   │   ├── GeminiAgentManager.ts     # Existing
│   │   └── OpencodeAgentManager.ts   # New
│   └── bridge/
│       ├── geminiConversationBridge.ts    # Existing
│       └── opencodeConversationBridge.ts  # New
├── worker/
│   ├── gemini.ts            # Existing
│   └── opencode.ts          # New
└── renderer/
    └── pages/conversation/
        ├── gemini/          # Existing
        └── opencode/        # New
            ├── OpencodeChat.tsx
            └── OpencodeSendBox.tsx
```

## Dependencies

**package.json** - Add:

```json
{
  "dependencies": {
    "opencode-ai": "^1.1.62"
  }
}
```

The `opencode-ai` package provides:

- The `opencode` CLI binary (via npm bin)
- `@opencode-ai/sdk` for programmatic access

## Migration & Backward Compatibility

1. ✅ Existing `'gemini'` conversations remain unchanged
2. ✅ Existing ACP opencode integration (`'acp'` with opencode backend) remains unchanged
3. ✅ New `'opencode-mini'` type is completely separate
4. ✅ Default bundled CLI remains gemini-cli for existing users
5. ✅ Users can choose opencode-mini from guid page agent selector

## Implementation Order

1. ✅ Analysis complete
2. [ ] Add `opencode-ai` dependency to package.json
3. [ ] Create `src/agent/opencode-core/` wrapper module
4. [ ] Create `src/agent/opencode/index.ts`
5. [ ] Add `OpencodeAgentManager` in `src/process/task/`
6. [ ] Add `src/worker/opencode.ts`
7. [ ] Update `WorkerManage.ts` with `'opencode-mini'` case
8. [ ] Update `storage.ts` with new conversation type
9. [ ] Add UI components (OpencodeChat, OpencodeSendBox)
10. [ ] Update guid page to show opencode-mini option
11. [ ] Add IPC bridges
12. [ ] Testing & refinement

## Questions for Approval

1. **Type naming**: ✅ `'opencode-mini'`

2. **Agent selector UI**: ✅ Show after gemini-cli icon

3. **Default behavior**: ✅ Keep gemini as default

4. **Server lifecycle**: ✅ Same as gemini-cli (per-conversation/per-worker)
