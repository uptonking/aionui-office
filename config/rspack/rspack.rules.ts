/**
 * Rspack rules for electron-forge-plugin-rspack
 *
 * These rules are shared between main and renderer processes.
 */
import type { RuleSetRule } from '@rspack/core';
import path from 'path';

export const rules: RuleSetRule[] = [
  // WASM files
  {
    test: /\.wasm$/,
    type: 'asset/resource',
    generator: {
      filename: 'wasm/[name][ext]',
    },
  },
  // Native node modules
  {
    test: /native_modules[/\\].+\.node$/,
    use: 'node-loader',
  },
  // ESM compatibility
  {
    test: /\.m?js/,
    resolve: {
      fullySpecified: false,
    },
  },
  // Node modules with native dependencies - handle without asset relocator
  // Rspack has better built-in handling for native modules
  {
    test: /\.node$/,
    type: 'asset/resource',
    generator: {
      filename: 'native_modules/[name][ext]',
    },
  },
  // TypeScript - use rspack's builtin swc-loader (much faster than ts-loader)
  {
    test: /\.tsx?$/,
    exclude: /(node_modules|\.webpack|\.rspack)/,
    loader: 'builtin:swc-loader',
    options: {
      jsc: {
        parser: {
          syntax: 'typescript',
          tsx: true,
        },
        transform: {
          react: {
            runtime: 'automatic',
          },
        },
      },
    },
  },
  // Icon Park loader - apply to specific files that need it
  // Note: This loader processes .tsx files for icon components, so it must be separate
  {
    test: /\.tsx$/,
    include: /src\/components\/Icon/, // Only apply to icon components
    use: [
      {
        loader: path.resolve(__dirname, './icon-park-loader.js'),
        options: {
          cacheDirectory: true,
          cacheIdentifier: 'icon-park-loader',
        },
      },
    ],
  },
  // Fonts
  {
    test: /\.(woff|woff2|eot|ttf|otf)$/i,
    type: 'asset/resource',
    generator: {
      filename: 'static/fonts/[name][ext]',
    },
  },
  // Images
  {
    test: /\.(png|jpe?g|gif|bmp|webp)$/i,
    type: 'asset/resource',
    generator: {
      filename: 'static/images/[name][ext]',
    },
  },
  // JSON
  {
    test: /\.json$/,
    type: 'json',
  },
  // SVG
  {
    test: /\.svg$/,
    type: 'asset/resource',
    generator: {
      filename: 'static/images/[name][ext]',
    },
  },
];
