import { DefinePlugin } from '@rspack/core';
import type { RspackPluginInstance } from '@rspack/core';
import { UnoCSSRspackPlugin } from '@unocss/webpack/rspack';

// Note: Use UnoCSSRspackPlugin from @unocss/webpack/rspack for rspack compatibility
// This is the official rspack-compatible version of the UnoCSS plugin

// Note: ForkTsCheckerWebpackPlugin is not needed with rspack
// rspack's builtin:swc-loader handles TypeScript much faster
// Run `tsc --noEmit` separately if you need type checking

export const plugins: RspackPluginInstance[] = [
  new DefinePlugin({
    'process.env.env': JSON.stringify(process.env.env),
  }),
  // UnoCSS plugin - use rspack-specific version
  UnoCSSRspackPlugin() as unknown as RspackPluginInstance,
];
