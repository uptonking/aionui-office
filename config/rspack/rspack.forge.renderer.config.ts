/**
 * This config is used by the RspackPlugin in forge.config.ts
 * when USE_RSPACK=true environment variable is set.
 */
import type { Configuration, RuleSetRule } from '@rspack/core';
import { CssExtractRspackPlugin, ProvidePlugin } from '@rspack/core';
import path from 'path';
import { plugins } from './rspack.plugins';

const isDevelopment = process.env.NODE_ENV !== 'production';

// Define rules inline to use CssExtractRspackPlugin.loader
const rules: RuleSetRule[] = [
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
  // TypeScript - use rspack's builtin swc-loader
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
  // UnoCSS virtual CSS file - must be before general CSS rule
  {
    test: /[\\/]\.virtual[\\/].*\.css$/,
    use: [CssExtractRspackPlugin.loader, 'css-loader'],
  },
  // CSS files (excluding virtual modules)
  {
    test: /\.css$/,
    exclude: /[\\/]\.virtual[\\/]/,
    use: [
      CssExtractRspackPlugin.loader,
      {
        loader: 'css-loader',
        options: {
          importLoaders: 1,
        },
      },
      'postcss-loader',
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
  // Note: The Icon Park HOC transformation is now handled within the TypeScript compilation
  // by modifying the swc-loader output or using a different approach
  // The original icon-park-loader is removed to prevent conflicts with TypeScript compilation
];

export const rendererConfig: Configuration = {
  mode: isDevelopment ? 'development' : 'production',
  devtool: isDevelopment ? 'source-map' : false,
  target: 'electron-renderer', // Explicitly set target to Electron renderer
  // Disable built-in HMR that might be causing refresh loops
  experiments: {
    css: false,
  },
  // @ts-expect-error fix types
  builtins: {
    pluginImport: [],
    react: {
      runtime: 'automatic',
      development: false, // Force disable React Fast Refresh
      refresh: false, // Disable React refresh
    },
  },
  // Add specific optimization to disable hot module replacement
  optimization: {
    runtimeChunk: false,
    removeAvailableModules: false,
    removeEmptyChunks: false,
    splitChunks: false,
  },
  watchOptions: {
    // Avoid excessive rebuilds that might trigger auth refreshes
    aggregateTimeout: 1000,
    poll: false,
    ignored: /node_modules/,
  },
  module: {
    rules,
  },
  plugins: [
    ...plugins,
    // CSS extraction plugin
    new CssExtractRspackPlugin({
      filename: '[name].css',
      chunkFilename: '[id].css',
    }),
    // Provide Buffer and process globals for renderer
    new ProvidePlugin({
      Buffer: ['buffer', 'Buffer'],
      process: 'process/browser',
    }),
    // Explicitly disable HMR plugin if it's being added
    // Note: Rspack doesn't have a HotModuleReplacementPlugin like Webpack
    // HMR is controlled by the dev server hot option
  ],
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css'],
    alias: {
      '@': path.resolve(__dirname, '../../src'),
      '@common': path.resolve(__dirname, '../../src/common'),
      '@renderer': path.resolve(__dirname, '../../src/renderer'),
      '@process': path.resolve(__dirname, '../../src/process'),
      '@worker': path.resolve(__dirname, '../../src/worker'),
      'process/browser': require.resolve('process/browser.js'),
      streamdown: path.resolve(__dirname, '../../node_modules/streamdown/dist/index.js'),
    },
    fallback: {
      crypto: false,
      'node:crypto': false,
      stream: require.resolve('stream-browserify'),
      buffer: require.resolve('buffer'),
      process: require.resolve('process/browser.js'),
      'process/browser': require.resolve('process/browser.js'),
      zlib: false,
      util: false,
    },
  },
  externals: {
    'node:crypto': 'commonjs2 crypto',
    crypto: 'commonjs2 crypto',
  },
  // @ts-expect-error fix types
  optimization: {
    realContentHash: true,
    minimize: !isDevelopment,
    splitChunks: isDevelopment
      ? false
      : {
          chunks: 'all',
          maxInitialRequests: 25,
          minSize: 20000,
          cacheGroups: {
            react: {
              test: /[\\/]node_modules[\\/](react|react-dom|react-router-dom)[\\/]/,
              name: 'react',
              priority: 30,
            },
            arco: {
              test: /[\\/]node_modules[\\/]@arco-design[\\/]/,
              name: 'arco',
              priority: 25,
            },
            markdown: {
              test: /[\\/]node_modules[\\/](react-markdown|react-syntax-highlighter|katex|rehype-katex|remark-)[\\/]/,
              name: 'markdown',
              priority: 20,
            },
            codemirror: {
              test: /[\\/]node_modules[\\/](@uiw|@codemirror)[\\/]/,
              name: 'codemirror',
              priority: 20,
            },
            vendors: {
              test: /[\\/]node_modules[\\/]/,
              name: 'vendors',
              priority: 10,
            },
          },
        },
  },
};

export default rendererConfig;
