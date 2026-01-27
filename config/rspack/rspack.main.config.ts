/**
 * This config is used by the RspackPlugin in forge.config.ts
 * when USE_RSPACK=true environment variable is set.
 */
import type { Configuration } from '@rspack/core';
import { rules } from './rspack.rules';
import { plugins } from './rspack.plugins';
import path from 'path';

const isDevelopment = process.env.NODE_ENV !== 'production';

export const mainConfig: Configuration = {
  mode: isDevelopment ? 'development' : 'production',
  devtool: isDevelopment ? 'source-map' : false,
  entry: {
    index: './src/index.ts',
    worker: './src/worker/index.ts',
    gemini: './src/worker/gemini.ts',
    acp: './src/worker/acp.ts',
    codex: './src/worker/codex.ts',
  },
  output: {
    filename: '[name].js',
  },
  module: {
    rules,
  },
  plugins,
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.json'],
    alias: {
      '@': path.resolve(__dirname, '../../src'),
      '@common': path.resolve(__dirname, '../../src/common'),
      '@renderer': path.resolve(__dirname, '../../src/renderer'),
      '@process': path.resolve(__dirname, '../../src/process'),
      '@worker': path.resolve(__dirname, '../../src/worker'),
    },
  },
  externals: {
    bcrypt: 'commonjs bcrypt',
    'better-sqlite3': 'commonjs better-sqlite3',
    'node-pty': 'commonjs node-pty',
    'tree-sitter': 'commonjs tree-sitter',
    'tree-sitter-bash': 'commonjs tree-sitter-bash',
    'web-tree-sitter': 'commonjs web-tree-sitter',
  },
};

export default mainConfig;
