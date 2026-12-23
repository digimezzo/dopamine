import * as crypto from 'crypto';
import { EventEmitter } from 'events';
import * as net from 'net';
import * as path from 'path';

export const OPCODES = {
    HANDSHAKE: 0,
    FRAME: 1,
    CLOSE: 2,
    PING: 3,
    PONG: 4,
} as const;

export interface DecodedFrame {
    op: number;
    data: unknown;
}

const HANDSHAKE_TIMEOUT_MS = 10000;
const UNIX_IPC_SUFFIXES = [
    '',
    'app/com.discordapp.Discord',
    'app/com.discordapp.DiscordCanary',
    'app/com.discordapp.DiscordPTB',
    'snap.discord',
    'snap.discord-canary',
    'snap.discord-ptb',
];

export function encodeFrame(op: number, data: unknown): Buffer {
    const payload = Buffer.from(JSON.stringify(data), 'utf8');
    const header = Buffer.alloc(8);
    header.writeUInt32LE(op, 0);
    header.writeUInt32LE(payload.length, 4);
    return Buffer.concat([header, payload]);
}

export function decodeFrames(buffer: Buffer): { frames: DecodedFrame[]; remaining: Buffer } {
    const frames: DecodedFrame[] = [];
    let offset = 0;

    while (offset + 8 <= buffer.length) {
        const op = buffer.readUInt32LE(offset);
        const byteLength = buffer.readUInt32LE(offset + 4);
        if (offset + 8 + byteLength > buffer.length) {
            break;
        }

        const rawJson = buffer.slice(offset + 8, offset + 8 + byteLength).toString('utf8');
        const data: unknown = rawJson.length > 0 ? (JSON.parse(rawJson) as unknown) : null;
        frames.push({ op, data });
        offset += 8 + byteLength;
    }

    return {
        frames,
        remaining: buffer.slice(offset),
    };
}

export function getIpcSocketPaths(
    platform: NodeJS.Platform = process.platform,
    env: NodeJS.ProcessEnv = process.env,
): string[] {
    if (platform === 'win32') {
        const pipes: string[] = [];
        for (let i = 0; i < 10; i++) {
            pipes.push(`\\\\?\\pipe\\discord-ipc-${i}`);
        }
        return pipes;
    }

    const rawDirs = [env.XDG_RUNTIME_DIR, env.TMPDIR, env.TMP, env.TEMP, '/tmp'];
    const baseDirs: string[] = [];
    const seen = new Set<string>();

    for (const rawDir of rawDirs) {
        if (rawDir === undefined || rawDir.length === 0) {
            continue;
        }
        const normalized = rawDir.length > 1 ? rawDir.replace(/\/+$/, '') : rawDir;
        if (!seen.has(normalized)) {
            seen.add(normalized);
            baseDirs.push(normalized);
        }
    }

    const paths: string[] = [];
    for (const dir of baseDirs) {
        for (const suffix of UNIX_IPC_SUFFIXES) {
            const base = suffix.length > 0 ? path.posix.join(dir, suffix) : dir;
            for (let i = 0; i < 10; i++) {
                paths.push(path.posix.join(base, `discord-ipc-${i}`));
            }
        }
    }

    return paths;
}

interface PendingRequest {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
}

export class DiscordIpcClient extends EventEmitter {
    private _socket: net.Socket | null = null;
    private _buffer: Buffer = Buffer.alloc(0);
    private _closed: boolean = false;
    private _ready: boolean = false;
    private _pending: Map<string, PendingRequest> = new Map();
    private _handshakeTimer: ReturnType<typeof setTimeout> | undefined;
    private _handshakeResolve: (() => void) | undefined;
    private _handshakeReject: ((error: Error) => void) | undefined;

    public async connect(clientId: string): Promise<void> {
        if (this._closed || this._socket !== null) {
            throw new Error('Discord IPC client cannot be reused');
        }

        const socket = await this.openFirstAvailableSocket(getIpcSocketPaths());
        if (this._closed) {
            try {
                socket.destroy();
            } catch {
                // Ignore
            }
            throw new Error('Discord IPC client destroyed');
        }
        this._socket = socket;

        return new Promise<void>((resolve, reject) => {
            this._handshakeResolve = resolve;
            this._handshakeReject = reject;

            const timer = setTimeout(() => {
                this.teardown(new Error('Discord IPC handshake timed out'), false);
            }, HANDSHAKE_TIMEOUT_MS);
            this._handshakeTimer = timer;
            const unrefable = timer as unknown as { unref?: () => void };
            if (typeof unrefable.unref === 'function') {
                unrefable.unref();
            }

            socket.on('data', (chunk: Buffer) => this.handleData(chunk));
            socket.on('error', (error: Error) => this.teardown(error, this._ready));
            socket.on('close', () => this.teardown(new Error('Discord IPC socket closed'), this._ready));

            try {
                socket.write(encodeFrame(OPCODES.HANDSHAKE, { v: 1, client_id: clientId }));
            } catch (error) {
                this.teardown(error instanceof Error ? error : new Error(String(error)), false);
            }
        });
    }

    public request(cmd: string, args: Record<string, unknown>): Promise<unknown> {
        if (this._closed || this._socket === null || !this._ready) {
            return Promise.reject(new Error('Discord IPC client is not connected'));
        }

        const nonce = crypto.randomBytes(16).toString('hex');
        return new Promise<unknown>((resolve, reject) => {
            this._pending.set(nonce, { resolve, reject });
            try {
                this._socket!.write(encodeFrame(OPCODES.FRAME, { cmd, args, nonce }));
            } catch (error) {
                this._pending.delete(nonce);
                reject(error instanceof Error ? error : new Error(String(error)));
            }
        });
    }

    public setActivity(activity: Record<string, unknown>, pid: number = process.pid): Promise<unknown> {
        return this.request('SET_ACTIVITY', { pid, activity });
    }

    public clearActivity(pid: number = process.pid): Promise<unknown> {
        return this.request('SET_ACTIVITY', { pid });
    }

    public destroy(): void {
        if (this._closed) {
            return;
        }
        const socket = this._socket;
        let endedGracefully = false;
        if (socket !== null) {
            try {
                if (!socket.destroyed && socket.writable) {
                    socket.write(encodeFrame(OPCODES.CLOSE, {}));
                    socket.end();
                    endedGracefully = true;
                }
            } catch {
                // Ignore
            }
        }
        this.teardown(new Error('Discord IPC client destroyed'), false, !endedGracefully);
    }

    private async openFirstAvailableSocket(paths: string[]): Promise<net.Socket> {
        let lastError: Error = new Error('No Discord IPC sockets found');
        for (const socketPath of paths) {
            if (this._closed) {
                throw new Error('Discord IPC client destroyed');
            }
            try {
                return await this.tryConnectSocket(socketPath);
            } catch (error) {
                lastError = error instanceof Error ? error : new Error(String(error));
            }
        }
        throw lastError;
    }

    private tryConnectSocket(socketPath: string): Promise<net.Socket> {
        return new Promise<net.Socket>((resolve, reject) => {
            const socket = net.createConnection(socketPath);
            const cleanup = (): void => {
                socket.removeListener('connect', onConnect);
                socket.removeListener('error', onError);
                socket.removeListener('close', onClose);
            };
            const onConnect = (): void => {
                cleanup();
                resolve(socket);
            };
            const onError = (error: Error): void => {
                cleanup();
                try {
                    socket.destroy();
                } catch {
                    // Ignore destroy errors on probe socket
                }
                reject(error);
            };
            const onClose = (): void => {
                onError(new Error('Discord IPC probe socket closed'));
            };
            socket.once('connect', onConnect);
            socket.once('error', onError);
            socket.once('close', onClose);
        });
    }

    private handleData(chunk: Buffer): void {
        if (this._closed) {
            return;
        }
        this._buffer = Buffer.concat([this._buffer, chunk]);

        let decoded: { frames: DecodedFrame[]; remaining: Buffer };
        try {
            decoded = decodeFrames(this._buffer);
        } catch (error) {
            this.teardown(error instanceof Error ? error : new Error(String(error)), this._ready);
            return;
        }

        this._buffer = decoded.remaining;
        for (const frame of decoded.frames) {
            this.handleFrame(frame);
            if (this._closed) {
                return;
            }
        }
    }

    private handleFrame(frame: DecodedFrame): void {
        if (frame.op === OPCODES.PING) {
            try {
                if (this._socket !== null && !this._socket.destroyed && this._socket.writable) {
                    this._socket.write(encodeFrame(OPCODES.PONG, frame.data ?? {}));
                }
            } catch {
                // Ignore PONG write failure; socket error/close will tear down
            }
            return;
        }

        if (frame.op === OPCODES.CLOSE) {
            this.teardown(new Error('Discord IPC connection closed by peer'), this._ready);
            return;
        }

        if (frame.op !== OPCODES.FRAME || typeof frame.data !== 'object' || frame.data === null) {
            return;
        }

        const data = frame.data as Record<string, unknown>;
        if (!this._ready && data.cmd === 'DISPATCH' && data.evt === 'READY') {
            this.clearHandshakeTimer();
            this._ready = true;
            const resolve = this._handshakeResolve;
            this._handshakeResolve = undefined;
            this._handshakeReject = undefined;
            if (resolve !== undefined) {
                resolve();
            }
            return;
        }

        if (typeof data.nonce === 'string') {
            const pending = this._pending.get(data.nonce);
            if (pending !== undefined) {
                this._pending.delete(data.nonce);
                if (data.evt === 'ERROR') {
                    const errorPayload = typeof data.data === 'object' && data.data !== null ? (data.data as { message?: unknown }) : undefined;
                    const message = typeof errorPayload?.message === 'string' ? errorPayload.message : 'Discord IPC request failed';
                    pending.reject(new Error(message));
                } else {
                    pending.resolve(data.data);
                }
            }
        }
    }

    private clearHandshakeTimer(): void {
        if (this._handshakeTimer !== undefined) {
            clearTimeout(this._handshakeTimer);
            this._handshakeTimer = undefined;
        }
    }

    private teardown(error: Error, emitDisconnected: boolean, destroySocket: boolean = true): void {
        if (this._closed) {
            return;
        }
        this._closed = true;
        this._ready = false;
        this.clearHandshakeTimer();

        const socket = this._socket;
        this._socket = null;
        if (socket !== null) {
            socket.removeAllListeners();
            if (destroySocket) {
                try {
                    if (!socket.destroyed) {
                        socket.destroy();
                    }
                } catch {
                    // Ignore
                }
            }
        }

        if (this._handshakeReject !== undefined) {
            const reject = this._handshakeReject;
            this._handshakeResolve = undefined;
            this._handshakeReject = undefined;
            reject(error);
        }

        for (const pending of this._pending.values()) {
            pending.reject(error);
        }
        this._pending.clear();

        if (emitDisconnected) {
            this.emit('disconnected');
        }
    }
}
