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
