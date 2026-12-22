import log from 'electron-log';
import { DiscordIpcClient } from './discord-ipc-client';
import { PresenceArgs } from './presence-args';

const INITIAL_RECONNECT_DELAY_MS = 5000;
const MAX_RECONNECT_DELAY_MS = 60000;
const MAX_TEXT_LENGTH = 128;
const MAX_IMAGE_LENGTH = 256;

export interface DiscordActivity {
    type?: number;
    status_display_type?: number;
    name?: string;
    details?: string;
    state?: string;
    timestamps?: {
        start?: number;
        end?: number;
    };
    assets?: {
        large_image?: string;
        large_text?: string;
        small_image?: string;
        small_text?: string;
    };
    instance: boolean;
}

export function sanitizeDiscordText(text: string | undefined): string | undefined {
    if (text === undefined) {
        return undefined;
    }

    const trimmed = text.trim();
    if (trimmed.length === 0) {
        return undefined;
    }

    if (trimmed.length === 1) {
        return `${trimmed}\u200B`;
    }

    if (trimmed.length > MAX_TEXT_LENGTH) {
        return `${trimmed.slice(0, MAX_TEXT_LENGTH - 1)}…`;
    }

    return trimmed;
}

function sanitizeImageKeyOrUrl(value: string | undefined): string | undefined {
    if (value === undefined) {
        return undefined;
    }

    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_IMAGE_LENGTH) {
        return undefined;
    }

    return trimmed;
}

export function buildDiscordActivity(args: PresenceArgs): DiscordActivity {
    const activity: DiscordActivity = {
        instance: false,
    };

    if (args.type !== undefined) {
        activity.type = args.type;
    }

    if (args.statusDisplayType !== undefined) {
        activity.status_display_type = args.statusDisplayType;
    }

    const name = sanitizeDiscordText(args.name);
    if (name !== undefined) {
        activity.name = name;
    }

    const details = sanitizeDiscordText(args.title);
    if (details !== undefined) {
        activity.details = details;
    }

    const state = sanitizeDiscordText(args.artists);
    if (state !== undefined) {
        activity.state = state;
    }

    if (args.shouldSendTimestamps === true && args.startTime !== undefined && args.startTime > 0) {
        const timestamps: { start: number; end?: number } = {
            start: Math.floor(args.startTime / 1000),
        };
        if (args.endTime !== undefined && args.endTime > args.startTime) {
            timestamps.end = Math.floor(args.endTime / 1000);
        }
        activity.timestamps = timestamps;
    }

    const largeImage = sanitizeImageKeyOrUrl(args.largeImageKey);
    const largeText = sanitizeDiscordText(args.largeImageText);
    const smallImage = sanitizeImageKeyOrUrl(args.smallImageKey);
    const smallText = sanitizeDiscordText(args.smallImageText);

    if (largeImage !== undefined || largeText !== undefined || smallImage !== undefined || smallText !== undefined) {
        const assets: NonNullable<DiscordActivity['assets']> = {};
        if (largeImage !== undefined) {
            assets.large_image = largeImage;
        }
        if (largeText !== undefined) {
            assets.large_text = largeText;
        }
        if (smallImage !== undefined) {
            assets.small_image = smallImage;
        }
        if (smallText !== undefined) {
            assets.small_text = smallText;
        }
        activity.assets = assets;
    }

    return activity;
}

export class DiscordApi {
    private readonly _clientId: string;
    private readonly _createClient: () => DiscordIpcClient;
    private _client: DiscordIpcClient | undefined;
    private _isReady: boolean = false;
    private _isConnecting: boolean = false;
    private _isShuttingDown: boolean = false;
    private _presenceToSetWhenReady: PresenceArgs | undefined;
    private _lastPresence: PresenceArgs | undefined;
    private _reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    private _reconnectAttempt: number = 0;

    public constructor(clientId: string, createClient: () => DiscordIpcClient = () => new DiscordIpcClient()) {
        this._clientId = clientId;
        this._createClient = createClient;
    }

    public setPresence(args: PresenceArgs): void {
        if (this._isShuttingDown) {
            return;
        }

        this._lastPresence = args;

        if (!this._isReady || !this._client) {
            log.warn('[DiscordApi] [setPresence] Discord client is not ready. Attempting connect.');
            this._presenceToSetWhenReady = args;
            if (!this._isConnecting && !this._reconnectTimer) {
                void this.connect();
            }
            return;
        }

        this.sendActivity(args);
    }

    public clearPresence(): void {
        this._presenceToSetWhenReady = undefined;
        this._lastPresence = undefined;
        this.clearReconnectTimer();

        if (!this._isReady || !this._client) {
            log.warn('[DiscordApi] [clearPresence] Discord client is not ready. Cannot clear presence.');
            return;
        }

        this._client
            .clearActivity()
            .then(() => {
                log.info('[DiscordApi] [clearPresence] Rich Presence cleared.');
            })
            .catch((error: unknown) => {
                log.error(`[DiscordApi] [clearPresence] Failed to clear Rich Presence: ${this.formatError(error)}`);
            });
    }

    public shutdown(): void {
        this._isShuttingDown = true;
        this._presenceToSetWhenReady = undefined;
        this._lastPresence = undefined;
        this.clearReconnectTimer();

        const client = this._client;
        const wasReady = this._isReady;
        this._isReady = false;
        this._client = undefined;

        if (!client) {
            log.warn('[DiscordApi] [shutdown] Discord client not found.');
            return;
        }

        client.removeAllListeners('disconnected');

        if (wasReady) {
            client.clearActivity().catch((error: unknown) => {
                log.error(`[DiscordApi] [shutdown] Failed to clear Rich Presence: ${this.formatError(error)}`);
            });
        }

        try {
            client.destroy();
            log.info('[DiscordApi] [shutdown] Discord client destroyed.');
        } catch (error: unknown) {
            log.error(`[DiscordApi] [shutdown] Failed to destroy Discord client: ${this.formatError(error)}`);
        }
    }

    private async connect(): Promise<void> {
        if (this._isConnecting || this._isShuttingDown) {
            return;
        }

        this._isConnecting = true;
        this._isReady = false;
        this.destroyCurrentClient();

        const client = this._createClient();
        this._client = client;

        client.on('disconnected', () => {
            if (this._client !== client) {
                return;
            }
            log.info('[DiscordApi] [disconnected] Discord client disconnected.');
            this._isReady = false;
            this.destroyCurrentClient();

            if (!this._isShuttingDown && (this._presenceToSetWhenReady !== undefined || this._lastPresence !== undefined)) {
                this._presenceToSetWhenReady = this._presenceToSetWhenReady ?? this._lastPresence;
                this.scheduleReconnect();
            }
        });

        try {
            await client.connect(this._clientId);
            if (this._isShuttingDown || this._client !== client) {
                this.safeDestroyClient(client);
                return;
            }

            log.info('[DiscordApi] [ready] Discord client is ready!');
            this._isReady = true;
            this._reconnectAttempt = 0;

            if (this._presenceToSetWhenReady !== undefined) {
                const pending = this._presenceToSetWhenReady;
                this._presenceToSetWhenReady = undefined;
                this.sendActivity(pending);
            }
        } catch (error: unknown) {
            log.error(`[DiscordApi] [connect] Failed to connect to Discord IPC: ${this.formatError(error)}`);
            if (this._client === client) {
                this.destroyCurrentClient();
            } else {
                this.safeDestroyClient(client);
            }

            if (!this._isShuttingDown && this._presenceToSetWhenReady !== undefined) {
                this.scheduleReconnect();
            }
        } finally {
            this._isConnecting = false;
        }
    }

    private sendActivity(args: PresenceArgs): void {
        if (!this._client) {
            log.error('[DiscordApi] [setPresence] Discord client not found.');
            return;
        }

        const activity = buildDiscordActivity(args);
        this._client
            .setActivity(activity as unknown as Record<string, unknown>)
            .then(() => {
                log.info(
                    `[DiscordApi] [setPresence] Rich Presence updated: ${activity.state ?? ''} - ${activity.details ?? ''} (${
                        activity.assets?.small_image ?? ''
                    }, cover=${activity.assets?.large_image ?? ''}, end=${activity.timestamps?.end ?? 'none'})`,
                );
            })
            .catch((error: unknown) => {
                log.error(`[DiscordApi] [setPresence] Failed to set Rich Presence: ${this.formatError(error)}`);
            });
    }

    private scheduleReconnect(): void {
        if (this._isShuttingDown || this._reconnectTimer !== undefined) {
            return;
        }

        const delayMs = Math.min(INITIAL_RECONNECT_DELAY_MS * Math.pow(2, this._reconnectAttempt), MAX_RECONNECT_DELAY_MS);
        this._reconnectAttempt++;

        log.info(`[DiscordApi] [reconnect] Scheduling reconnect in ${delayMs}ms`);
        const timer = setTimeout(() => {
            this._reconnectTimer = undefined;
            if (!this._isShuttingDown && this._presenceToSetWhenReady !== undefined) {
                void this.connect();
            }
        }, delayMs);
        this._reconnectTimer = timer;

        const unrefable = timer as unknown as { unref?: () => void };
        if (typeof unrefable.unref === 'function') {
            unrefable.unref();
        }
    }

    private clearReconnectTimer(): void {
        if (this._reconnectTimer !== undefined) {
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = undefined;
        }
    }

    private destroyCurrentClient(): void {
        const client = this._client;
        this._client = undefined;
        if (client) {
            this.safeDestroyClient(client);
        }
    }

    private safeDestroyClient(client: DiscordIpcClient): void {
        client.removeAllListeners('disconnected');
        try {
            client.destroy();
        } catch (error: unknown) {
            log.error(`[DiscordApi] [destroy] Failed to destroy Discord client: ${this.formatError(error)}`);
        }
    }

    private formatError(error: unknown): string {
        return error instanceof Error ? error.message : String(error);
    }
}
