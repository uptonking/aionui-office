/**
 * OpenCode Configuration Builder
 * Handles creation of OpenCode configuration files and provider inference
 */

import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import type { OpenCodeConfig, OpenCodeOptions } from './opencode-types.js';

/**
 * Infer provider ID from base URL
 * This matches how gemini-cli works - determine provider from the actual API endpoint
 *
 * Examples:
 * - https://api.openai.com/v1 -> openai
 * - https://api.moonshot.cn/v1 -> moonshotai
 */
export function inferProviderFromUrl(baseURL: string): string {
  try {
    const hostname = new URL(baseURL).hostname.toLowerCase();

    // Map of domain patterns to provider IDs
    const providerMappings: Array<{ pattern: string; provider: string }> = [
      { pattern: 'openai.com', provider: 'openai' },
      { pattern: 'moonshot.cn', provider: 'moonshotai' },
      { pattern: 'anthropic.com', provider: 'anthropic' },
      { pattern: 'minimax.chat', provider: 'minimaxai' },
      { pattern: 'deepseek.com', provider: 'deepseek' },
      { pattern: 'nvidia.com', provider: 'nvidia' },
      { pattern: 'groq.com', provider: 'groq' },
      { pattern: 'together.xyz', provider: 'together' },
      { pattern: 'fireworks.ai', provider: 'fireworks' },
      { pattern: 'perplexity.ai', provider: 'perplexity' },
      { pattern: 'cohere.com', provider: 'cohere' },
      { pattern: 'mistral.ai', provider: 'mistral' },
    ];

    for (const { pattern, provider } of providerMappings) {
      if (hostname.includes(pattern)) {
        return provider;
      }
    }

    // Default to 'openai' for unknown providers (OpenAI-compatible)
    console.warn(`[OpenCode] Unknown provider for URL ${baseURL}, defaulting to 'openai'`);
    return 'openai';
  } catch (error) {
    console.error(`[OpenCode] Failed to parse URL ${baseURL}:`, error);
    return 'openai';
  }
}

/**
 * Create opencode.json configuration file for custom models
 * This allows OpenCode to recognize custom providers and models
 *
 * IMPORTANT: Like gemini-cli, we treat all custom providers as OpenAI-compatible.
 * We use the "openai" provider with a custom baseURL, just like how gemini-cli
 * sets OPENAI_BASE_URL environment variable for any OpenAI-compatible API.
 *
 * @returns Object containing the configured model string and API model name
 */
export async function buildOpenCodeConfig(options: OpenCodeOptions): Promise<{ configuredModelString: string; apiModelName: string }> {
  // Get base URL and API key from options (passed from UI dropdown)
  const baseURL = options.baseUrl;
  const apiKey = options.apiKey;

  if (!baseURL || !apiKey) {
    throw new Error('[OpenCode] Missing baseUrl or apiKey from model selection. Please select a valid model from the dropdown.');
  }

  // Get the full model string from user configuration
  // User may configure any model name, e.g., "gpt-4", "moonshotai/kimi-k2-instruct-0905", etc.
  // We should NOT modify this name - pass it as-is to the API
  const userModelName = options.model || 'gpt-4';

  // Create a custom provider ID based on the hostname
  // This ensures we don't conflict with OpenCode's built-in providers
  const providerID = inferProviderFromUrl(baseURL);
  const customProviderID = `custom-${providerID}`;

  // Create a safe model key for the config (replace slashes with dashes)
  // This prevents issues with model names like "moonshotai/kimi-k2-thinking"
  // which would create "custom-nvidia/moonshotai/kimi-k2-thinking" (two slashes)
  const modelKey = userModelName.replace(/\//g, '-');

  console.log('[OpenCode] Configuration:');
  console.log('  - Base URL:', baseURL);
  console.log('  - Custom Provider ID:', customProviderID);
  console.log('  - User Model Name (API):', userModelName);
  console.log('  - Model Key (Config):', modelKey);

  // Create OpenCode configuration
  // The model key in the config uses dashes instead of slashes for safety
  // The model.id field contains the actual API model name with slashes
  const config: OpenCodeConfig = {
    provider: {
      [customProviderID]: {
        npm: '@ai-sdk/openai-compatible',
        name: `Custom Provider (${providerID})`,
        options: {
          baseURL,
          apiKey,
          headers: {
            'Content-Type': 'application/json',
          },
        },
        models: {
          // Use safe key without slashes
          [modelKey]: {
            name: userModelName, // Display name
            id: userModelName, // Actual API model ID (may contain slashes)
          },
        },
      },
    },
    // Set default model: customProviderID/modelKey (only one slash)
    model: `${customProviderID}/${modelKey}`,
  };

  console.log(
    '[OpenCode] Creating config:',
    JSON.stringify(
      config,
      (key, value) => {
        // Mask API key for security
        if (key === 'apiKey') return '***MASKED***';
        return value;
      },
      2
    )
  );

  const configPath = join(options.workspace, '.opencode', 'opencode.json');

  try {
    // Ensure .opencode directory exists
    await mkdir(join(options.workspace, '.opencode'), { recursive: true });

    // Write configuration
    await writeFile(configPath, JSON.stringify(config, null, 2));
    console.log(`[OpenCode] Created config at: ${configPath}`);
    console.log(`[OpenCode] Configured provider: ${customProviderID}, model: ${userModelName}`);
  } catch (error) {
    console.warn('[OpenCode] Failed to create config file:', error);
    // Don't throw - continue with default configuration
  }

  return {
    configuredModelString: `${customProviderID}/${modelKey}`,
    apiModelName: userModelName,
  };
}
