const { EventEmitter } = require('events');
const net = require('net');

jest.mock('electron-log', () => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
}));

const log = require('electron-log');
const { DiscordApi, sanitizeDiscordText } = require('./discord-api');
const { DiscordIpcClient, OPCODES, decodeFrames, encodeFrame, getIpcSocketPaths } = require('./discord-ipc-client');

function createMockSocket() {
    const socket = new EventEmitter();
    socket.destroyed = false;
    socket.writable = true;
    socket.written = [];
    socket.write = jest.fn((chunk) => {
        socket.written.push(chunk);
        return true;
    });
    socket.end = jest.fn();
    socket.destroy = jest.fn(() => {
        socket.destroyed = true;
    });
    return socket;
}

async function flushTicks() {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.resolve();
    await Promise.resolve();
}

async function flushMicrotasks() {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

describe('discord-ipc-client', () => {
    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    describe('encodeFrame and decodeFrames', () => {
        it('encodes and decodes a single frame with little-endian 8-byte header', () => {
            const payload = { cmd: 'SET_ACTIVITY', nonce: 'abc' };
            const frame = encodeFrame(OPCODES.FRAME, payload);

            expect(frame.readUInt32LE(0)).toBe(OPCODES.FRAME);
            expect(frame.readUInt32LE(4)).toBe(Buffer.byteLength(JSON.stringify(payload), 'utf8'));

            const decoded = decodeFrames(frame);
            expect(decoded.frames).toEqual([{ op: OPCODES.FRAME, data: payload }]);
            expect(decoded.remaining.length).toBe(0);
        });

        it('handles split frames across header and payload boundaries', () => {
            const payload = { cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } };
            const full = encodeFrame(OPCODES.FRAME, payload);

            const part1 = full.slice(0, 5); // partial header
            const part2 = full.slice(5, 16); // rest of header + partial body
            const part3 = full.slice(16); // rest of body

            let buffer = part1;
            let result = decodeFrames(buffer);
            expect(result.frames).toEqual([]);
            expect(result.remaining.length).toBe(5);

            buffer = Buffer.concat([result.remaining, part2]);
            result = decodeFrames(buffer);
            expect(result.frames).toEqual([]);
            expect(result.remaining.length).toBe(16);

            buffer = Buffer.concat([result.remaining, part3]);
            result = decodeFrames(buffer);
            expect(result.frames).toEqual([{ op: OPCODES.FRAME, data: payload }]);
            expect(result.remaining.length).toBe(0);
        });

        it('decodes multiple frames in a single chunk', () => {
            const frame1 = encodeFrame(OPCODES.PING, { n: 1 });
            const frame2 = encodeFrame(OPCODES.FRAME, { cmd: 'SET_ACTIVITY', nonce: '123' });
            const combined = Buffer.concat([frame1, frame2]);

            const result = decodeFrames(combined);
            expect(result.frames).toEqual([
                { op: OPCODES.PING, data: { n: 1 } },
                { op: OPCODES.FRAME, data: { cmd: 'SET_ACTIVITY', nonce: '123' } },
            ]);
            expect(result.remaining.length).toBe(0);
        });

        it('handles multibyte UTF-8 characters even when split mid-character', () => {
            const payload = { title: '日本語 — 🎵 Café', artist: 'Björk' };
            const encoded = encodeFrame(OPCODES.FRAME, payload);

            // Split mid-way through multibyte UTF-8 sequence
            const splitIndex = 20;
            const first = decodeFrames(encoded.slice(0, splitIndex));
            expect(first.frames).toEqual([]);

            const second = decodeFrames(Buffer.concat([first.remaining, encoded.slice(splitIndex)]));
            expect(second.frames).toEqual([{ op: OPCODES.FRAME, data: payload }]);
            expect(second.remaining.length).toBe(0);
        });
    });

    describe('getIpcSocketPaths', () => {
        it('returns Windows named pipes on win32', () => {
            const paths = getIpcSocketPaths('win32', {});
            expect(paths).toHaveLength(10);
            expect(paths[0]).toBe('\\\\?\\pipe\\discord-ipc-0');
            expect(paths[9]).toBe('\\\\?\\pipe\\discord-ipc-9');
        });

        it('returns deduplicated Flatpak, Snap, and standard socket paths on Linux', () => {
            const paths = getIpcSocketPaths('linux', {
                XDG_RUNTIME_DIR: '/run/user/1000/',
                TMPDIR: '/tmp',
                TMP: '/tmp/',
                TEMP: '/run/user/1000',
            });

            // 2 unique base dirs * 7 suffixes * 10 indices = 140 paths
            expect(paths).toHaveLength(140);
            expect(new Set(paths).size).toBe(140);
            expect(paths).toContain('/run/user/1000/discord-ipc-0');
            expect(paths).toContain('/run/user/1000/app/com.discordapp.Discord/discord-ipc-0');
            expect(paths).toContain('/run/user/1000/app/com.discordapp.DiscordCanary/discord-ipc-9');
            expect(paths).toContain('/run/user/1000/app/com.discordapp.DiscordPTB/discord-ipc-0');
            expect(paths).toContain('/run/user/1000/snap.discord/discord-ipc-0');
            expect(paths).toContain('/run/user/1000/snap.discord-canary/discord-ipc-0');
            expect(paths).toContain('/run/user/1000/snap.discord-ptb/discord-ipc-0');
            expect(paths).toContain('/tmp/discord-ipc-0');
        });

        it('falls back to /tmp with Flatpak and Snap suffixes when Linux env vars are empty', () => {
            const paths = getIpcSocketPaths('linux', {});
            expect(paths).toHaveLength(70);
            expect(paths[0]).toBe('/tmp/discord-ipc-0');
            expect(paths).toContain('/tmp/app/com.discordapp.Discord/discord-ipc-0');
            expect(paths).toContain('/tmp/snap.discord/discord-ipc-0');
        });
    });

    describe('DiscordIpcClient', () => {
        it('probes sockets, completes handshake, replies PONG to PING, and resolves matching nonces', async () => {
            const failedSocket = createMockSocket();
            const liveSocket = createMockSocket();
            let callIndex = 0;

            jest.spyOn(net, 'createConnection').mockImplementation(() => {
                const idx = callIndex++;
                const sock = idx === 0 ? failedSocket : liveSocket;
                process.nextTick(() => {
                    if (idx === 0) {
                        sock.emit('error', new Error('ENOENT'));
                    } else {
                        sock.emit('connect');
                    }
                });
                return sock;
            });

            const client = new DiscordIpcClient();
            const connectPromise = client.connect('client-123');

            await flushTicks();
            expect(liveSocket.written.length).toBe(1);
            const handshake = decodeFrames(liveSocket.written[0]).frames[0];
            expect(handshake).toEqual({ op: OPCODES.HANDSHAKE, data: { v: 1, client_id: 'client-123' } });

            liveSocket.emit('data', encodeFrame(OPCODES.FRAME, { cmd: 'DISPATCH', evt: 'READY', data: {} }));
            await connectPromise;

            // PING -> PONG
            liveSocket.emit('data', encodeFrame(OPCODES.PING, { ping: 1 }));
            expect(decodeFrames(liveSocket.written[1]).frames[0]).toEqual({ op: OPCODES.PONG, data: { ping: 1 } });

            // setActivity resolves on matching nonce
            const setPromise = client.setActivity({ details: 'Song', instance: false }, 4242);
            const sentFrame = decodeFrames(liveSocket.written[2]).frames[0];
            expect(sentFrame.op).toBe(OPCODES.FRAME);
            expect(sentFrame.data.cmd).toBe('SET_ACTIVITY');
            expect(sentFrame.data.args).toEqual({ pid: 4242, activity: { details: 'Song', instance: false } });

            liveSocket.emit(
                'data',
                encodeFrame(OPCODES.FRAME, { cmd: 'SET_ACTIVITY', nonce: sentFrame.data.nonce, data: { ok: true } }),
            );
            await expect(setPromise).resolves.toEqual({ ok: true });

            client.destroy();
            expect(decodeFrames(liveSocket.written[3]).frames[0]).toEqual({ op: OPCODES.CLOSE, data: {} });
            expect(liveSocket.end).toHaveBeenCalledTimes(1);
            expect(liveSocket.destroy).not.toHaveBeenCalled();
        });

        it('performs single-fire teardown on error/close/CLOSE, rejects pending requests, and emits disconnected once', async () => {
            const liveSocket = createMockSocket();
            jest.spyOn(net, 'createConnection').mockImplementation(() => {
                process.nextTick(() => liveSocket.emit('connect'));
                return liveSocket;
            });

            const client = new DiscordIpcClient();
            const onDisconnected = jest.fn();
            client.on('disconnected', onDisconnected);

            const connectPromise = client.connect('client-123');
            await flushTicks();
            liveSocket.emit('data', encodeFrame(OPCODES.FRAME, { cmd: 'DISPATCH', evt: 'READY', data: {} }));
            await connectPromise;

            const pendingReq = client.clearActivity(1234);
            liveSocket.emit('error', new Error('EPIPE'));
            liveSocket.emit('close');
            liveSocket.emit('data', encodeFrame(OPCODES.CLOSE, {}));

            await expect(pendingReq).rejects.toThrow();
            expect(onDisconnected).toHaveBeenCalledTimes(1);
            await expect(client.setActivity({ instance: false })).rejects.toThrow('not connected');

            // Null-safe destroy after closed
            expect(() => client.destroy()).not.toThrow();
        });

        it('never throws when destroy() is called on an unconnected client', () => {
            const client = new DiscordIpcClient();
            expect(() => client.destroy()).not.toThrow();
            expect(() => client.destroy()).not.toThrow();
        });
    });
});

describe('DiscordApi and sanitizeDiscordText', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    describe('sanitizeDiscordText', () => {
        it('returns undefined for undefined, empty, or whitespace-only text', () => {
            expect(sanitizeDiscordText(undefined)).toBeUndefined();
            expect(sanitizeDiscordText('')).toBeUndefined();
            expect(sanitizeDiscordText('   \t\n  ')).toBeUndefined();
        });

        it('pads single-character strings to 2 characters using zero-width space', () => {
            expect(sanitizeDiscordText('A')).toBe('A\u200B');
            expect(sanitizeDiscordText('  X  ')).toBe('X\u200B');
        });

        it('keeps normal strings trimmed and unchanged', () => {
            expect(sanitizeDiscordText('  Hello World  ')).toBe('Hello World');
            const exact128 = 'a'.repeat(128);
            expect(sanitizeDiscordText(exact128)).toBe(exact128);
        });

        it('truncates strings longer than 128 characters to 128 ending with ellipsis', () => {
            const longText = 'x'.repeat(150);
            const sanitized = sanitizeDiscordText(longText);
            expect(sanitized).toHaveLength(128);
            expect(sanitized.endsWith('…')).toBe(true);
            expect(sanitized).toBe(`${'x'.repeat(127)}…`);
        });
    });

    function createMockClient(connectImpl) {
        const client = new EventEmitter();
        client.connect = jest.fn(connectImpl || (() => Promise.resolve()));
        client.setActivity = jest.fn(() => Promise.resolve());
        client.clearActivity = jest.fn(() => Promise.resolve());
        client.destroy = jest.fn();
        return client;
    }

    describe('setPresence', () => {
        it('maps PresenceArgs to Discord SET_ACTIVITY payload with timestamps and assets when playing', async () => {
            const client = createMockClient();
            const api = new DiscordApi('client-id', () => client);

            api.setPresence({
                title: 'Track Title',
                artists: 'Artist Name',
                smallImageKey: 'play',
                smallImageText: 'Playing',
                largeImageKey: 'https://lastfm.freetls.fastly.net/i/u/300x300/cover.png',
                largeImageText: 'Album Name',
                shouldSendTimestamps: true,
                startTime: 1000500,
                endTime: 1200900,
                type: 2,
                statusDisplayType: 2,
            });

            await flushMicrotasks();

            expect(client.connect).toHaveBeenCalledWith('client-id');
            expect(client.setActivity).toHaveBeenCalledWith({
                type: 2,
                status_display_type: 2,
                details: 'Track Title',
                state: 'Artist Name',
                timestamps: {
                    start: 1000,
                    end: 1200,
                },
                assets: {
                    large_image: 'https://lastfm.freetls.fastly.net/i/u/300x300/cover.png',
                    large_text: 'Album Name',
                    small_image: 'play',
                    small_text: 'Playing',
                },
                instance: false,
            });
        });

        it('omits timestamps when paused or shouldSendTimestamps is false', async () => {
            const client = createMockClient();
            const api = new DiscordApi('client-id', () => client);

            api.setPresence({
                title: 'A',
                artists: 'Artist',
                smallImageKey: 'pause',
                smallImageText: 'Paused',
                largeImageKey: 'icon',
                largeImageText: 'Dopamine',
                shouldSendTimestamps: false,
                startTime: 0,
                endTime: 0,
                type: 2,
                statusDisplayType: 2,
            });

            await flushMicrotasks();

            const payload = client.setActivity.mock.calls[0][0];
            expect(payload.timestamps).toBeUndefined();
            expect(payload.details).toBe('A\u200B');
            expect(payload.type).toBe(2);
            expect(payload.status_display_type).toBe(2);
            expect(payload.instance).toBe(false);
        });

        it('omits oversized image keys over 256 characters and handles setActivity rejections safely', async () => {
            const client = createMockClient();
            client.setActivity.mockRejectedValueOnce(new Error('write failed'));
            const api = new DiscordApi('client-id', () => client);

            api.setPresence({
                title: 'Song',
                artists: 'Artist',
                largeImageKey: `https://example.com/${'a'.repeat(250)}`,
                largeImageText: 'Album',
                shouldSendTimestamps: true,
                startTime: 5000,
                endTime: 5000,
                type: 2,
            });

            await flushMicrotasks();

            const payload = client.setActivity.mock.calls[0][0];
            expect(payload.assets.large_image).toBeUndefined();
            expect(payload.timestamps).toEqual({ start: 5 });
            expect(log.error).toHaveBeenCalled();
        });
    });

    describe('clearPresence, shutdown, and reconnect backoff', () => {
        it('does not throw on clearPresence or shutdown when client is null/not ready', () => {
            const api = new DiscordApi('client-id', () => createMockClient());

            expect(() => api.clearPresence()).not.toThrow();
            expect(() => api.shutdown()).not.toThrow();
        });

        it('reconnects with fresh DiscordIpcClient using exponential backoff and cancels on clearPresence/shutdown', async () => {
            jest.useFakeTimers();

            const clients = [];
            const api = new DiscordApi('client-id', () => {
                const c = createMockClient(() => Promise.reject(new Error('ENOENT')));
                clients.push(c);
                return c;
            });

            api.setPresence({
                title: 'Song',
                artists: 'Artist',
                type: 2,
            });

            await flushMicrotasks();
            expect(clients).toHaveLength(1);
            expect(clients[0].destroy).toHaveBeenCalled();

            // First backoff: 5000ms
            jest.advanceTimersByTime(4999);
            await flushMicrotasks();
            expect(clients).toHaveLength(1);

            jest.advanceTimersByTime(1);
            await flushMicrotasks();
            expect(clients).toHaveLength(2);

            // Second backoff: 10000ms — cancel before it fires via clearPresence()
            jest.advanceTimersByTime(9999);
            await flushMicrotasks();
            expect(clients).toHaveLength(2);

            api.clearPresence();
            jest.advanceTimersByTime(60000);
            await flushMicrotasks();
            expect(clients).toHaveLength(2);

            // Reconnect on disconnected when presence is active, then cancel via shutdown()
            let shouldFail = false;
            const clients2 = [];
            const api2 = new DiscordApi('client-id', () => {
                const c = createMockClient(() => (shouldFail ? Promise.reject(new Error('down')) : Promise.resolve()));
                clients2.push(c);
                return c;
            });

            api2.setPresence({ title: 'Song', artists: 'Artist', type: 2 });
            await flushMicrotasks();
            expect(clients2).toHaveLength(1);
            expect(clients2[0].setActivity).toHaveBeenCalledTimes(1);

            shouldFail = true;
            clients2[0].emit('disconnected');
            await flushMicrotasks();

            jest.advanceTimersByTime(5000);
            await flushMicrotasks();
            expect(clients2).toHaveLength(2);

            api2.shutdown();
            jest.advanceTimersByTime(60000);
            await flushMicrotasks();
            expect(clients2).toHaveLength(2);
        });

        it('safely clears activity and destroys client on shutdown without throwing', async () => {
            const client = createMockClient();
            client.clearActivity.mockRejectedValueOnce(new Error('pipe broken'));
            const api = new DiscordApi('client-id', () => client);

            api.setPresence({ title: 'Song', artists: 'Artist', type: 2 });
            await flushMicrotasks();

            expect(() => api.shutdown()).not.toThrow();
            await flushMicrotasks();

            expect(client.clearActivity).toHaveBeenCalledTimes(1);
            expect(client.destroy).toHaveBeenCalledTimes(1);
            expect(log.error).toHaveBeenCalled();
        });
    });
});
