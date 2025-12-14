import type { Configuration, RuleSetRule } from '@rspack/core';
import { CssExtractRspackPlugin, ProvidePlugin } from '@rspack/core';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import path from 'path';
import { plugins } from './rspack.plugins';

const isDevelopment = process.env.NODE_ENV !== 'production';

/**
 * Rspack configuration for Electron renderer process / WebUI
 *
 * This config provides fast development builds using rspack.
 * For Electron Forge builds, use the webpack config (npm start).
 *
 * Usage:
 *   Development: npm run rspack:dev
 *   Production:  npm run rspack:build
 */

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
  // Apply Icon Park loader AFTER TypeScript compilation
  // This ensures we're working with transpiled JavaScript
  // UnoCSS virtual CSS file - must be before general CSS rule
  // Exclude from postcss-loader to avoid config lookup in virtual directory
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
  target: 'web',
  entry: {
    renderer: './src/renderer/index.ts',
  },
  output: {
    filename: isDevelopment ? '[name].js' : '[name].[contenthash].js',
    path: path.resolve(__dirname, '../../.rspack/renderer'),
    publicPath: '/',
    clean: true,
  },
  module: {
    rules,
  },
  plugins: [
    ...plugins,
    // CSS extraction plugin
    new CssExtractRspackPlugin({
      filename: isDevelopment ? '[name].css' : '[name].[contenthash].css',
      chunkFilename: isDevelopment ? '[id].css' : '[id].[contenthash].css',
    }),
    // 提供 Buffer 和 process 全局变量，仅用于渲染进程的 Node.js polyfills
    new ProvidePlugin({
      Buffer: ['buffer', 'Buffer'],
      process: 'process/browser',
    }),
    // HTML template - use rspack-specific template with valid HTML structure
    // new HtmlRspackPlugin({
    new HtmlWebpackPlugin({
      template: path.resolve(__dirname, './index.html'),
      filename: 'index.html',
      inject: true,
    }),
  ],
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css'],
    alias: {
      '@': path.resolve(__dirname, '../../src'),
      '@common': path.resolve(__dirname, '../../src/common'),
      '@renderer': path.resolve(__dirname, '../../src/renderer'),
      '@process': path.resolve(__dirname, '../../src/process'),
      '@worker': path.resolve(__dirname, '../../src/worker'),
      // 解决 ESM 模块中 process/browser 的导入问题
      'process/browser': require.resolve('process/browser.js'),
      // 强制使用 Streamdown 的 ESM 版本
      streamdown: path.resolve(__dirname, '../../node_modules/streamdown/dist/index.js'),
      // UnoCSS virtual module - handled by UnoCSS plugin
      // The plugin creates this virtual module at build time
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
  devServer: {
    port: 3001, // Different port to avoid conflict with webpack dev server (3000)
    hot: true,
    open: false,
    historyApiFallback: true,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
    client: {
      overlay: {
        errors: true,
        warnings: false,
      },
    },
    // Proxy configuration for standalone rspack dev server mode
    // Note: For full functionality (WebSocket, chat history), use `npm run rspack:webui` instead
    // 代理配置用于独立 rspack 开发服务器模式
    // 注意：如需完整功能（WebSocket、聊天记录），请使用 `npm run rspack:webui`
    proxy: [
      {
        // Proxy all API routes to backend (must run `npm run webui` first)
        context: ['/api', '/login', '/logout'],
        target: 'http://localhost:25808',
        changeOrigin: true,
      },
    ],
    // Configure HMR WebSocket to use a specific path to avoid conflicts with app WebSocket
    // 配置 HMR WebSocket 使用特定路径，避免与应用 WebSocket 冲突
    webSocketServer: {
      type: 'ws',
      options: {
        path: '/ws-hmr', // HMR uses this path
      },
    },
    setupMiddlewares: (middlewares, devServer) => {
      // Proxy app WebSocket connections to backend
      // 代理应用 WebSocket 连接到后端
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { createProxyMiddleware } = require('http-proxy-middleware');
      const wsProxy = createProxyMiddleware({
        target: 'ws://localhost:25808',
        ws: true,
        changeOrigin: true,
        logLevel: 'warn',
        onError: (err: Error) => {
          // Suppress connection errors when backend is not running
          if (!err.message.includes('ECONNREFUSED')) {
            console.error('[WS Proxy Error]', err.message);
          }
        },
      });

      // Handle WebSocket upgrade requests for app (not HMR)
      devServer.server?.on('upgrade', (req: any, socket: any, head: any) => {
        const url = req.url || '';
        // Only proxy non-HMR WebSocket connections
        if (!url.includes('ws-hmr') && !url.includes('webpack') && !url.includes('hot-update')) {
          wsProxy.upgrade(req, socket, head);
        }
      });

      return middlewares;
    },
  },
};

export default rendererConfig;
