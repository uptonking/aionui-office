/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { spawn, type ChildProcess } from 'child_process';
import path from 'path';

/**
 * Options for creating an opencode server
 */
export interface OpencodeServerOptions {
  workspace: string;
  hostname?: string;
  port?: number;
  timeout?: number;
  config?: Record<string, unknown>;
}

/**
 * Opencode server instance
 */
export interface OpencodeServer {
  url: string;
  workspace: string;
  close: () => void;
}

/**
 * Find the opencode binary path
 * First tries node_modules/.bin, then falls back to global
 */
function findOpencodeBinary(): string {
  // Try to find in node_modules/.bin first
  const localBin = path.join(process.cwd(), 'node_modules', '.bin', 'opencode');
  // For electron apps, also check the app directory
  const appDir = process.env.APP_PATH || process.cwd();
  const appBin = path.join(appDir, 'node_modules', '.bin', 'opencode');

  // Return the path - spawn will handle if it doesn't exist
  // Priority: app directory > cwd > global
  return appBin || localBin || 'opencode';
}

/**
 * Create and start an opencode server for a workspace
 */
export async function createOpencodeServer(options: OpencodeServerOptions): Promise<OpencodeServer> {
  const {
    workspace,
    hostname = '127.0.0.1',
    port = 0, // 0 means random available port
    timeout = 15000,
    config = {},
  } = options;

  const opencodeBin = findOpencodeBinary();
  const args = ['serve', `--hostname=${hostname}`];

  // Use port 0 for random port, or specific port
  if (port > 0) {
    args.push(`--port=${port}`);
  }

  return new Promise((resolve, reject) => {
    let proc: ChildProcess;
    let output = '';
    let resolved = false;

    const timeoutId = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        proc?.kill();
        reject(new Error(`Timeout waiting for opencode server to start after ${timeout}ms\nOutput: ${output}`));
      }
    }, timeout);

    try {
      proc = spawn(opencodeBin, args, {
        cwd: workspace,
        env: {
          ...process.env,
          OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      clearTimeout(timeoutId);
      reject(new Error(`Failed to spawn opencode: ${err}`));
      return;
    }

    proc.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      output += text;

      // Look for server URL in output
      // Format: "opencode server listening on http://127.0.0.1:PORT"
      const lines = output.split('\n');
      for (const line of lines) {
        if (line.includes('opencode server listening')) {
          const match = line.match(/on\s+(https?:\/\/[^\s]+)/);
          if (match && !resolved) {
            resolved = true;
            clearTimeout(timeoutId);
            resolve({
              url: match[1],
              workspace,
              close: () => {
                proc.kill();
              },
            });
            return;
          }
        }
      }
    });

    proc.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });

    proc.on('error', (err) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeoutId);
        reject(new Error(`Failed to start opencode server: ${err.message}`));
      }
    });

    proc.on('exit', (code) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeoutId);
        reject(new Error(`Opencode server exited with code ${code}\nOutput: ${output}`));
      }
    });
  });
}
