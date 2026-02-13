/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { OpencodeAgent } from '@/agent/opencode';
import { forkTask } from './utils';

export default forkTask(({ data }, pipe) => {
  pipe.log('opencode.init', data);
  console.log(`[OpencodeWorker] presetRules length: ${data.presetRules?.length || 0}`);

  const agent = new OpencodeAgent({
    ...data,
    onStreamEvent(event) {
      pipe.call('opencode.message', event);
    },
  });

  pipe.on('stop.stream', (_, deferred) => {
    agent.stop();
    deferred.with(Promise.resolve());
  });

  pipe.on('init.history', (event: { text: string }, deferred) => {
    deferred.with(agent.injectConversationHistory(event.text));
  });

  pipe.on('send.message', (event: { input: string; msg_id: string; files?: string[] }, deferred) => {
    deferred.with(agent.send(event.input, event.msg_id, event.files));
  });

  return agent.bootstrap;
});
