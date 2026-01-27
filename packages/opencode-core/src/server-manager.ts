/**
 * OpenCode Server Manager
 * Singleton pattern to ensure only one OpenCode server instance runs
 * across all chat sessions
 */

import { spawn, type ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

export class OpenCodeServerManager {
  private static instance: OpenCodeServerManager | null = null;
  private serverProcess: ChildProcess | null = null;
  private port: number = 4096;
  private isStarting: boolean = false;
  private startPromise: Promise<void> | null = null;
  private refCount: number = 0;

  private constructor() {}

  static getInstance(): OpenCodeServerManager {
    if (!OpenCodeServerManager.instance) {
      OpenCodeServerManager.instance = new OpenCodeServerManager();
    }
    return OpenCodeServerManager.instance;
  }

  async ensureServerRunning(port: number, workspace: string, timeout: number, config?: { baseUrl?: string; apiKey?: string; platform?: string; providerId?: string }): Promise<void> {
    // If server is already running on the same port, just increment ref count
    if (this.serverProcess && this.port === port) {
      this.refCount++;
      console.log(`[OpenCode] Server already running on port ${port}, ref count: ${this.refCount}`);
      return;
    }

    // If server is starting, wait for it
    if (this.isStarting && this.startPromise) {
      console.log('[OpenCode] Server is starting, waiting...');
      await this.startPromise;
      this.refCount++;
      return;
    }

    // Start new server
    this.isStarting = true;
    this.port = port;
    this.startPromise = this.startServerInternal(port, workspace, timeout, config);

    try {
      await this.startPromise;
      this.refCount = 1;
      console.log(`[OpenCode] Server started successfully on port ${port}`);
    } finally {
      this.isStarting = false;
      this.startPromise = null;
    }
  }

  private async startServerInternal(port: number, workspace: string, timeout: number, config?: { baseUrl?: string; apiKey?: string; platform?: string; providerId?: string }): Promise<void> {
    const opencodeBin = this.findOpenCodeBinary();
    console.log('[OpenCode] Starting server on port', port);
    console.log('[OpenCode] Using binary:', opencodeBin);
    console.log('[OpenCode] Working directory:', workspace);

    // Prepare environment variables
    const env = {
      ...process.env,
    };

    // Custom provider configuration is handled via opencode.json file
    // created in the workspace directory before server starts
    if (config?.baseUrl || config?.apiKey) {
      console.log('[OpenCode] Custom provider configured via opencode.json file');
    }

    this.serverProcess = spawn(opencodeBin, ['serve', '--port', String(port)], {
      cwd: workspace,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false,
      env,
    });

    // Log server output
    this.serverProcess.stdout?.on('data', (data) => {
      const output = data.toString().trim();
      if (output) {
        console.log('[OpenCode Server]', output);
      }
    });

    this.serverProcess.stderr?.on('data', (data) => {
      const output = data.toString().trim();
      if (output) {
        console.error('[OpenCode Server]', output);
      }
    });

    this.serverProcess.on('error', (error) => {
      console.error('[OpenCode] Server process error:', error);
    });

    this.serverProcess.on('exit', (code, signal) => {
      console.log(`[OpenCode] Server exited with code ${code}, signal ${signal}`);
      this.serverProcess = null;
      this.refCount = 0;
    });

    // Wait for server to be ready
    await this.waitForServer(port, timeout);
  }

  private findOpenCodeBinary(): string {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    const projectRoot = join(__dirname, '../../..');

    const possiblePaths = [
      join(projectRoot, 'node_modules/.bin/opencode'),
      join(projectRoot, 'node_modules/opencode-darwin-arm64/bin/opencode'),
      join(projectRoot, 'node_modules/opencode-darwin-x64/bin/opencode'),
      join(projectRoot, 'node_modules/opencode-linux-x64/bin/opencode'),
      join(projectRoot, 'node_modules/opencode-linux-arm64/bin/opencode'),
      join(projectRoot, 'node_modules/opencode-win32-x64/bin/opencode.exe'),
      'opencode', // Fallback to PATH
    ];

    for (const path of possiblePaths) {
      if (existsSync(path)) {
        return path;
      }
    }

    return 'opencode';
  }

  private async waitForServer(port: number, timeout: number): Promise<void> {
    const startTime = Date.now();
    const checkInterval = 500;

    while (Date.now() - startTime < timeout) {
      try {
        const response = await fetch(`http://localhost:${port}/session`, {
          method: 'GET',
        });

        if (response.ok || response.status === 404) {
          console.log('[OpenCode] Server is ready');
          return;
        }
      } catch (error) {
        // Server not ready yet, continue waiting
      }

      await new Promise((resolve) => setTimeout(resolve, checkInterval));
    }

    throw new Error(`Failed to start server on port ${port}`);
  }

  async releaseServer(): Promise<void> {
    this.refCount--;
    console.log(`[OpenCode] Released server reference, ref count: ${this.refCount}`);

    // Only stop server when no more references
    if (this.refCount <= 0 && this.serverProcess) {
      console.log('[OpenCode] Stopping server');
      this.serverProcess.kill('SIGTERM');

      // Force kill after 5 seconds if not stopped
      setTimeout(() => {
        if (this.serverProcess) {
          console.log('[OpenCode] Force killing server');
          this.serverProcess.kill('SIGKILL');
        }
      }, 5000);

      this.serverProcess = null;
      this.refCount = 0;
    }
  }

  getPort(): number {
    return this.port;
  }

  isRunning(): boolean {
    return this.serverProcess !== null;
  }
}
