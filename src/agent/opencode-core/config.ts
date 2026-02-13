/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TProviderWithModel } from '@/common/storage';

/**
 * Map AionUI provider config to opencode provider/model format
 */
export function mapProviderToOpencode(provider: TProviderWithModel): {
  providerID: string;
  modelID: string;
  apiKey?: string;
  baseUrl?: string;
} {
  const platform = provider.platform?.toLowerCase() || '';
  const modelID = provider.useModel;

  // Map platform to opencode provider ID
  let providerID: string;

  if (platform.includes('anthropic') || platform.includes('claude')) {
    providerID = 'anthropic';
  } else if (platform.includes('openai') || platform.includes('gpt')) {
    providerID = 'openai';
  } else if (platform.includes('gemini') || platform.includes('google')) {
    providerID = 'google';
  } else if (platform.includes('bedrock')) {
    providerID = 'bedrock';
  } else if (platform.includes('azure')) {
    providerID = 'azure';
  } else if (platform.includes('groq')) {
    providerID = 'groq';
  } else if (platform.includes('mistral')) {
    providerID = 'mistral';
  } else if (platform.includes('deepseek')) {
    providerID = 'deepseek';
  } else if (platform.includes('xai')) {
    providerID = 'xai';
  } else if (platform.includes('openrouter')) {
    providerID = 'openrouter';
  } else if (platform.includes('new-api')) {
    // new-api gateway - use protocol from modelProtocols or default to openai
    const protocol = provider.modelProtocols?.[modelID] || 'openai';
    providerID = protocol;
  } else {
    // Default to openai-compatible
    providerID = 'openai';
  }

  return {
    providerID,
    modelID,
    apiKey: provider.apiKey,
    baseUrl: provider.baseUrl,
  };
}

/**
 * Build opencode config object for server initialization
 */
export function buildOpencodeConfig(options: { provider: TProviderWithModel; proxy?: string }): Record<string, unknown> {
  const { providerID, modelID, apiKey, baseUrl } = mapProviderToOpencode(options.provider);

  const config: Record<string, unknown> = {
    provider: {
      default: `${providerID}/${modelID}`,
    },
  };

  // Set provider-specific config
  if (apiKey) {
    config[providerID] = {
      apiKey,
      ...(baseUrl && { baseURL: baseUrl }),
    };
  }

  // Set proxy if provided
  if (options.proxy) {
    config.proxy = options.proxy;
  }

  return config;
}
