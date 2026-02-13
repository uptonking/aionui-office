/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { ipcBridge } from '../../common';
import type { OpencodeAgentManager } from '../task/OpencodeAgentManager';
import WorkerManage from '../WorkerManage';

// OpenCode-Mini confirmMessage provider
// Handles tool confirmation for opencode-mini conversations
export function initOpencodeConversationBridge(): void {
  // Currently opencode-mini uses yolo mode by default
  // This bridge is prepared for future confirmation support
  ipcBridge.conversation.confirmMessage.provider(async ({ conversation_id, msg_id, confirmKey, callId }) => {
    const task = WorkerManage.getTaskById(conversation_id);
    if (!task) {
      return { success: false, msg: 'conversation not found' };
    }
    if (task.type !== 'opencode-mini') {
      // Let other handlers process non-opencode-mini conversations
      return { success: false, msg: 'not opencode-mini conversation' };
    }

    void (task as OpencodeAgentManager).confirm(msg_id, callId, confirmKey);
    return { success: true };
  });
}
