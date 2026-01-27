import type { Configuration } from '@rspack/core';
import { rules } from './rspack.rules';
import { plugins } from './rspack.plugins';
import path from 'path';

const isDevelopment = process.env.NODE_ENV !== 'production';

/**
 * Rspack configuration for Electron main process
 *
 * Note: This config is for standalone rspack builds.
 * For Electron Forge builds, use the webpack config (npm start).
 *
 * Usage:
 *   npm run rspack:build:main
 */
export const mainConfig: Configuration = {
  mode: isDevelopment ? 'development' : 'production',
  devtool: isDevelopment ? 'source-map' : false,
  target: 'electron-main',
  entry: {
    index: './src/index.ts',
    worker: './src/worker/index.ts',
    gemini: './src/worker/gemini.ts',
    acp: './src/worker/acp.ts',
    codex: './src/worker/codex.ts',
  },
  output: {
    filename: '[name].js',
    path: path.resolve(__dirname, '../../.rspack/main'),
    clean: true,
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
    // tree-sitter dependencies need to be external to avoid processing .wasm files
    'tree-sitter': 'commonjs tree-sitter',
    'tree-sitter-bash': 'commonjs tree-sitter-bash',
    'web-tree-sitter': 'commonjs web-tree-sitter',
  },
};

export default mainConfig;
