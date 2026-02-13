/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { channelEventBus } from '@/channels/agent/ChannelEventBus';
import { ipcBridge } from '@/common';
import type { TMessage } from '@/common/chatLib';
import { transformMessage } from '@/common/chatLib';
import type { IResponseMessage } from '@/common/ipcBridge';
import type { TProviderWithModel } from '@/common/storage';
import { ProcessConfig } from '@/process/initStorage';
import { buildSystemInstructions } from './agentUtils';
import { addMessage, addOrUpdateMessage, nextTickToLocalFinish } from '../message';
import { cronBusyGuard } from '@process/services/cron/CronBusyGuard';
import BaseAgentManager from './BaseAgentManager';

/**
 * OpencodeAgentManager - Manager for bundled opencode-cli conversations
 * Similar to GeminiAgentManager but for opencode-mini type
 */
export class OpencodeAgentManager extends BaseAgentManager<
  {
    workspace: string;
    model: TProviderWithModel;
    proxy?: string;
    presetRules?: string;
    enabledSkills?: string[];
    yoloMode?: boolean;
  },
  string
> {
  workspace: string;
  model: TProviderWithModel;
  presetRules?: string;
  enabledSkills?: string[];
  private bootstrap: Promise<void>;
  private forceYoloMode?: boolean;

  constructor(
    data: {
      workspace: string;
      conversation_id: string;
      presetRules?: string;
      enabledSkills?: string[];
      yoloMode?: boolean;
    },
    model: TProviderWithModel
  ) {
    super('opencode-mini', { ...data, model });
    this.workspace = data.workspace;
    this.conversation_id = data.conversation_id;
    this.model = model;
    this.presetRules = data.presetRules;
    this.enabledSkills = data.enabledSkills;
    this.forceYoloMode = data.yoloMode;

    this.bootstrap = this.initializeAgent();
  }

  private async initializeAgent(): Promise<void> {
    const config = await ProcessConfig.get('gemini.config');

    // Build system instructions
    const allEnabledSkills = ['cron', ...(this.enabledSkills || [])];
    const finalPresetRules = await buildSystemInstructions({
      presetContext: this.presetRules,
      enabledSkills: allEnabledSkills,
    });

    // Determine yoloMode
    const yoloMode = this.forceYoloMode ?? config?.yoloMode ?? false;

    return this.start({
      workspace: this.workspace,
      model: this.model,
      proxy: config?.proxy,
      presetRules: finalPresetRules,
      enabledSkills: this.enabledSkills,
      yoloMode,
    });
  }

  async sendMessage(data: { input: string; msg_id: string; files?: string[] }) {
    const message: TMessage = {
      id: data.msg_id,
      type: 'text',
      position: 'right',
      conversation_id: this.conversation_id,
      content: {
        content: data.input,
      },
    };
    addMessage(this.conversation_id, message);
    this.status = 'pending';
    cronBusyGuard.setProcessing(this.conversation_id, true);

    const result = await this.bootstrap
      .catch((e) => {
        cronBusyGuard.setProcessing(this.conversation_id, false);
        this.emit('opencode.message', {
          type: 'error',
          data: e.message || JSON.stringify(e),
          msg_id: data.msg_id,
        });
        return new Promise((_, reject) => {
          nextTickToLocalFinish(() => {
            reject(e);
          });
        });
      })
      .then(() => super.sendMessage(data))
      .finally(() => {
        cronBusyGuard.setProcessing(this.conversation_id, false);
      });

    return result;
  }

  init() {
    super.init();

    // Handle messages from worker
    this.on('opencode.message', (data) => {
      // Mark as finished when content is output
      const contentTypes = ['content', 'tool_group'];
      if (contentTypes.includes(data.type)) {
        this.status = 'finished';
      }

      if (data.type === 'start') {
        this.status = 'running';
      }

      data.conversation_id = this.conversation_id;

      // Transform and persist message
      const skipTransformTypes = ['thought', 'finished', 'start', 'finish'];
      if (!skipTransformTypes.includes(data.type)) {
        const tMessage = transformMessage(data as IResponseMessage);
        if (tMessage) {
          addOrUpdateMessage(this.conversation_id, tMessage, 'opencode-mini');
        }
      }

      // Emit to UI
      ipcBridge.opencodeConversation.responseStream.emit(data);

      // Emit to channel event bus (for Telegram etc.)
      channelEventBus.emitAgentMessage(this.conversation_id, data);
    });
  }

  async ensureYoloMode(): Promise<boolean> {
    return !!this.forceYoloMode;
  }

  confirm(id: string, callId: string, data: string) {
    super.confirm(id, callId, data);
    return this.postMessagePromise(callId, data);
  }
}
