/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/restrict-template-expressions */
/* eslint-disable @typescript-eslint/no-floating-promises */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-var-requires */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/ban-types */
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, protocol, screen, Tray } from 'electron';
import log from 'electron-log';
import * as url from 'url';
import { Worker } from 'worker_threads';
import { DiscordApi } from './main/api/discord/discord-api';
import { SensitiveInformation } from './main/common/application/sensitive-information';
import { DiscordApiCommand } from './main/api/discord/discord-api-command';
import { DiscordApiCommandType } from './main/api/discord/discord-api-command-type';
import { FileAccess } from './main/common/io/file-access';
import { SettingsStore } from './main/common/settings/settings-store';

/**
 * Command line parameters
 */
app.commandLine.appendSwitch('disable-color-correct-rendering'); // Prevents incorrect color rendering
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // Prevents requiring user interaction to play audio
app.commandLine.appendSwitch('disable-http-cache'); // Disables clearing of the cache folder at each startup

/**
 * Settings
 */
const fileAccess = new FileAccess();
const settings = new SettingsStore(fileAccess);

/**
 * Logging
 */
log.create('main');
log.transports.file.resolvePath = () => fileAccess.combinePath([app.getPath('userData'), 'logs', 'Dopamine.log']);

// Prevent EPIPE crashes when stdout/stderr pipe is closed (e.g. launched from file manager on Linux)
process.stdout?.on?.('error', () => {});
process.stderr?.on?.('error', () => {});

/**
 * Variables
 */
const globalAny: any = global; // Global does not allow setting custom properties. We need to cast it to "any" first.
const args: string[] = process.argv.slice(1);
const isServing: boolean = args.some((val) => val === '--serve');
const discordApi = new DiscordApi(SensitiveInformation.discordClientId);

let mainWindow: BrowserWindow | undefined;
let tray: Tray;
let isQuitting: boolean;
let isQuit: boolean;
let fileProcessingTimeout: ReturnType<typeof setTimeout>;

// Static folder is not detected correctly in production
if (process.env.NODE_ENV !== 'development') {
    globalAny.__static = fileAccess.combinePath([__dirname, 'static']).replace(/\\/g, '\\\\');
}

// Static variables
globalAny.windowHasFrame = windowHasFrame();
globalAny.isMacOS = isMacOS();
globalAny.fileQueue = [];

/**
 * Functions
 */
function debounce(func: Function, wait: number) {
    let timeout: ReturnType<typeof setTimeout> | null;
    return function (...args: any[]) {
        const later = () => {
            timeout = null;
            func(...args);
        };
        if (timeout) {
            clearTimeout(timeout);
        }
        timeout = setTimeout(later, wait);
    };
}

function windowHasFrame(): boolean {
    return settings.get('useSystemTitleBar');
}

function isMacOS(): boolean {
    return process.platform === 'darwin';
}

function isWindows(): boolean {
    return process.platform === 'win32';
}

function zoomFactor(): number {
    const percentage = Number(settings.get('zoomPercentage'));
    return percentage >= 100 && percentage <= 200 ? percentage / 100 : 1;
}

// Window sizes are in screen pixels, so they grow with the zoom, but never beyond the screen.
function zoomedSize(width: number, height: number): [number, number] {
    const workArea = screen.getDisplayMatching(mainWindow!.getBounds()).workAreaSize;
    return [
        Math.min(Math.round(width * zoomFactor()), workArea.width),
        Math.min(Math.round(height * zoomFactor()), workArea.height),
    ];
}

function applyZoom(): void {
    if (!mainWindow) {
        return;
    }

    mainWindow.webContents.setZoomFactor(zoomFactor());

    if (settings.get('playerType') === 'cover') {
        const [width, height] = zoomedSize(350, 430);
        mainWindow.setMinimumSize(width, height);
        mainWindow.setContentSize(width, height);
        return;
    }

    const [minWidth, minHeight] = zoomedSize(700, 500);
    mainWindow.setMinimumSize(minWidth, minHeight);

    const [width, height] = mainWindow.getSize();
    if (!mainWindow.isMaximized() && !mainWindow.isFullScreen() && (width < minWidth || height < minHeight)) {
        mainWindow.setSize(Math.max(width, minWidth), Math.max(height, minHeight));
    }
}

function titleBarStyle(): 'hiddenInset' | 'default' {
    if (settings.get<boolean>('useSystemTitleBar')) {
        return 'default';
    }
    // makes traffic lights visible on macOS
    if (isMacOS()) {
        return 'hiddenInset';
    }
    return 'default';
}

function shouldShowIconInNotificationArea(): boolean {
    return settings.get('showIconInNotificationArea');
}

function shouldMinimizeToNotificationArea(): boolean {
    return settings.get('minimizeToNotificationArea');
}

function shouldCloseToNotificationArea(): boolean {
    return settings.get('closeToNotificationArea');
}

function getTrayIcon(): string {
    if (isMacOS()) {
        return fileAccess.combinePath([globalAny.__static, 'icons/trayTemplate.png']);
    }

    const invertColor: boolean = settings.get('invertNotificationAreaIconColor');

    if (isWindows()) {
        if (!invertColor) {
            // Defaulting to black for Windows
            return fileAccess.combinePath([globalAny.__static, 'icons/tray_black.ico']);
        } else {
            return fileAccess.combinePath([globalAny.__static, 'icons/tray_white.ico']);
        }
    } else {
        if (!invertColor) {
            // Defaulting to white for Linux
            return fileAccess.combinePath([globalAny.__static, 'icons/tray_white.png']);
        } else {
            return fileAccess.combinePath([globalAny.__static, 'icons/tray_black.png']);
        }
    }
}

function createTaskbarButtonIcon(name: 'play' | 'pause' | 'next' | 'previous') {
    const iconFileName: Record<'play' | 'pause' | 'next' | 'previous', string> = {
        play: 'taskbar_play.ico',
        pause: 'taskbar_pause.ico',
        next: 'taskbar_next.ico',
        previous: 'taskbar_previous.ico',
    };

    return nativeImage.createFromPath(fileAccess.combinePath([globalAny.__static, `icons/${iconFileName[name]}`]));
}

type WindowState = {
    x: number;
    y: number;
    width: number;
    height: number;
    isMaximized: number;
};

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function hasFiniteNumbers(values: number[]): boolean {
    return values.every((value) => Number.isFinite(value));
}

function normalizeWindowState(
    windowState: WindowState,
    minimumSize: { width: number; height: number },
): { normalized: WindowState; changed: boolean } {
    const fallbackDisplay = screen.getPrimaryDisplay();
    const matchingDisplay = screen.getDisplayMatching({
        x: windowState.x,
        y: windowState.y,
        width: windowState.width,
        height: windowState.height,
    });
    const display = matchingDisplay ?? fallbackDisplay;
    const workArea = display.workArea;

    const width = clamp(windowState.width, minimumSize.width, workArea.width);
    const height = clamp(windowState.height, minimumSize.height, workArea.height);

    const maxX = workArea.x + Math.max(0, workArea.width - width);
    const maxY = workArea.y + Math.max(0, workArea.height - height);
    const x = clamp(windowState.x, workArea.x, maxX);
    const y = clamp(windowState.y, workArea.y, maxY);

    const normalized: WindowState = {
        x,
        y,
        width,
        height,
        isMaximized: windowState.isMaximized === 1 ? 1 : 0,
    };

    const changed =
        normalized.x !== windowState.x ||
        normalized.y !== windowState.y ||
        normalized.width !== windowState.width ||
        normalized.height !== windowState.height ||
        normalized.isMaximized !== windowState.isMaximized;

    return { normalized, changed };
}

function getDefaultFullPlayerWindowState(): WindowState {
    return { x: 50, y: 50, width: 1000, height: 650, isMaximized: 0 };
}

function parseFullPlayerWindowState(stateAsString: string): WindowState | undefined {
    const parts = stateAsString.split(';').map(Number);

    if (parts.length < 4 || !hasFiniteNumbers(parts.slice(0, 4))) {
        return undefined;
    }

    return {
        x: parts[0],
        y: parts[1],
        width: parts[2],
        height: parts[3],
        isMaximized: parts.length >= 5 && parts[4] === 1 ? 1 : 0,
    };
}

function parseCoverPlayerWindowState(stateAsString: string): WindowState | undefined {
    const parts = stateAsString.split(';').map(Number);

    if (parts.length < 2 || !hasFiniteNumbers(parts.slice(0, 2))) {
        return undefined;
    }

    return {
        x: parts[0],
        y: parts[1],
        width: 350,
        height: 430,
        isMaximized: 0,
    };
}

function serializeFullPlayerWindowState(windowState: WindowState): string {
    return `${windowState.x};${windowState.y};${windowState.width};${windowState.height};${windowState.isMaximized}`;
}

function serializeCoverPlayerWindowPosition(windowState: WindowState): string {
    return `${windowState.x};${windowState.y}`;
}

function setInitialWindowState(mainWindow: BrowserWindow): void {
    try {
        let fullState = parseFullPlayerWindowState(settings.get('fullPlayerPositionSizeMaximized'));
        if (!fullState) {
            fullState = getDefaultFullPlayerWindowState();
            settings.set('fullPlayerPositionSizeMaximized', serializeFullPlayerWindowState(fullState));
        }

        const normalizedFullState = normalizeWindowState(fullState, { width: 700, height: 500 });
        if (normalizedFullState.changed) {
            settings.set('fullPlayerPositionSizeMaximized', serializeFullPlayerWindowState(normalizedFullState.normalized));
        }

        const isCoverPlayer = settings.get('playerType') === 'cover';
        let windowState = normalizedFullState.normalized;

        if (isCoverPlayer) {
            const parsedCoverState = parseCoverPlayerWindowState(settings.get('coverPlayerPosition'));
            if (!parsedCoverState) {
                const defaultCoverState: WindowState = { x: 50, y: 50, width: 350, height: 430, isMaximized: 0 };
                settings.set('coverPlayerPosition', serializeCoverPlayerWindowPosition(defaultCoverState));
                windowState = normalizeWindowState(defaultCoverState, { width: 350, height: 430 }).normalized;
            } else {
                const normalizedCoverState = normalizeWindowState(parsedCoverState, { width: 350, height: 430 });
                windowState = normalizedCoverState.normalized;
                if (normalizedCoverState.changed) {
                    settings.set('coverPlayerPosition', serializeCoverPlayerWindowPosition(windowState));
                }
            }
        }

        mainWindow.setPosition(windowState.x, windowState.y);

        if (isCoverPlayer) {
            mainWindow.resizable = false;
            mainWindow.maximizable = false;
            // The window minimum size (700x500) is larger than the cover player. On macOS this minimum
            // is strictly enforced, clamping the cover player size, so we lower it before resizing.
            const [width, height] = zoomedSize(windowState.width, windowState.height);
            mainWindow.setMinimumSize(width, height);
            mainWindow.setContentSize(width, height);
            if (isMacOS()) {
                mainWindow.fullScreenable = false;
            }
        } else {
            if (isMacOS()) {
                mainWindow.fullScreenable = true;
            }
            mainWindow.setMinimumSize(...zoomedSize(700, 500));
            mainWindow.setSize(windowState.width, windowState.height);
            if (windowState.isMaximized === 1) {
                mainWindow.maximize();
            }
        }
    } catch (e) {
        log.error(`[Main] [setInitialWindowState] Could not set initial window state. Error: ${e.message}`);

        settings.set('playerType', 'full');
        settings.set('fullPlayerPositionSizeMaximized', '50;50;1000;650;0');
        settings.set('coverPlayerPosition', '50;50');
        const windowPositionSizeMaximizedAsString: string = settings.get('fullPlayerPositionSizeMaximized');
        const windowPositionSizeMaximized: number[] = windowPositionSizeMaximizedAsString.split(';').map(Number);
        mainWindow.setPosition(windowPositionSizeMaximized[0], windowPositionSizeMaximized[1]);
        mainWindow.setSize(windowPositionSizeMaximized[2], windowPositionSizeMaximized[3]);
    }
}

function createMainWindow(): void {
    // Set custom AppUserModelID to ensure the app name shows up in Windows media controls
    app.setAppUserModelId('com.digimezzo.dopamine');

    // Suppress the default menu
    Menu.setApplicationMenu(null);

    const remoteMain = require('@electron/remote/main');
    remoteMain.initialize();

    // Create the browser window
    mainWindow = new BrowserWindow({
        backgroundColor: '#fff',
        frame: windowHasFrame(),
        titleBarStyle: titleBarStyle(),
        trafficLightPosition: isMacOS() ? { x: 10, y: 15 } : undefined,
        icon: fileAccess.combinePath([globalAny.__static, isWindows() ? 'icons/icon.ico' : 'icons/64x64.png']),
        minWidth: 700,
        minHeight: 500,
        webPreferences: {
            webSecurity: false,
            nodeIntegration: true,
            contextIsolation: false,
            devTools: !app.isPackaged,
        },
        show: false,
    });

    mainWindow.excludedFromShownWindowsMenu = true;

    setInitialWindowState(mainWindow);

    remoteMain.enable(mainWindow.webContents);

    if (isServing) {
        require('electron-reload')(__dirname, {
            electron: require(`${__dirname}/node_modules/electron`),
        });
        mainWindow.loadURL('http://localhost:4200');
    } else {
        mainWindow.loadURL(
            url.format({
                pathname: fileAccess.combinePath([__dirname, 'dist/index.html']),
                protocol: 'file:',
                slashes: true,
            }),
        );
    }

    // Emitted when the window is closed.
    mainWindow.on('closed', () => {
        // Dereference the window object, usually you would store window
        // in an array if your app supports multi windows, this is the time
        // when you should delete the corresponding element.
        mainWindow = undefined;
    });

    // Show the window at most once, regardless of which trigger fires first.
    let hasShownMainWindow = false;
    const showMainWindow = (reason: string) => {
        if (hasShownMainWindow || !mainWindow) {
            return;
        }

        hasShownMainWindow = true;
        log.info(`[Main] [showMainWindow] Showing main window (trigger: ${reason})`);
        mainWindow.show();
        mainWindow.focus();
    };

    // 'ready-to-show' doesn't fire on Windows in dev mode. In prod it seems to work.
    // See: https://github.com/electron/electron/issues/7779
    mainWindow.on('ready-to-show', () => showMainWindow('ready-to-show'));

    // On some Linux setups (e.g. the first launch of the snap package), GPU/compositor
    // initialization transiently fails and 'ready-to-show' never fires, leaving the window
    // hidden and the app appearing not to start. Fall back to showing the window once the
    // content has loaded, and use a safety timeout as a last resort.
    mainWindow.webContents.on('did-finish-load', () => {
        applyZoom();
        showMainWindow('did-finish-load');
    });
    setTimeout(() => showMainWindow('timeout'), 10000);

    // Makes links open in external browser
    const handleRedirect = (e: any, localUrl: string) => {
        // Check that the requested url is not the current page
        if (localUrl !== mainWindow?.webContents.getURL()) {
            e.preventDefault();
            require('electron').shell.openExternal(localUrl);
        }
    };

    mainWindow.webContents.on('will-navigate', handleRedirect);

    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (input.key.toLowerCase() === 'f12') {
            if (mainWindow) {
                mainWindow.webContents.toggleDevTools();
            }

            event.preventDefault();
        }
    });

    mainWindow.on('minimize', () => {
        if (shouldMinimizeToNotificationArea()) {
            if (mainWindow) {
                mainWindow.hide();
            }
        }
    });

    mainWindow.on('close', (event: any) => {
        if (!isQuitting) {
            event.preventDefault();
            if (mainWindow) {
                if (isQuit) {
                    mainWindow.webContents.send('application-close');
                    isQuitting = true;
                }
                // on MacOS, close button never closed entire app
                else if (isMacOS()) {
                    mainWindow.hide();
                } else if (shouldCloseToNotificationArea()) {
                    mainWindow.hide();
                } else {
                    mainWindow.webContents.send('application-close');
                    isQuitting = true;
                }
            }
        }
    });

    mainWindow.on(
        'move',
        debounce(() => {
            if (mainWindow && !mainWindow.isMaximized() && !mainWindow.isFullScreen()) {
                const position: number[] = mainWindow.getPosition();
                const size: number[] = mainWindow.getSize();

                if (settings.get('playerType') === 'full') {
                    const isMaximized: number = mainWindow.isMaximized() ? 1 : 0;
                    settings.set('fullPlayerPositionSizeMaximized', `${position[0]};${position[1]};${size[0]};${size[1]};${isMaximized}`);
                } else if (settings.get('playerType') === 'cover') {
                    settings.set('coverPlayerPosition', `${position[0]};${position[1]};350;430`);
                }
            }
        }, 300),
    );

    mainWindow.on(
        'resize',
        debounce(() => {
            if (mainWindow && !mainWindow.isMaximized() && !mainWindow.isFullScreen()) {
                const position: number[] = mainWindow.getPosition();
                const size: number[] = mainWindow.getSize();

                if (settings.get('playerType') === 'full') {
                    const isMaximized: number = mainWindow.isMaximized() ? 1 : 0;
                    settings.set('fullPlayerPositionSizeMaximized', `${position[0]};${position[1]};${size[0]};${size[1]};${isMaximized}`);
                } else if (settings.get('playerType') === 'cover') {
                    settings.set('coverPlayerPosition', `${position[0]};${position[1]}`);
                }
            }
        }, 300),
    );

    mainWindow.on('maximize', () => {
        if (mainWindow) {
            if (settings.get('playerType') === 'full') {
                const windowPositionSizeMaximizedAsString: string = settings.get('fullPlayerPositionSizeMaximized');
                const windowPositionSizeMaximized: number[] = windowPositionSizeMaximizedAsString.split(';').map(Number);
                console.log(windowPositionSizeMaximized);
                settings.set(
                    'fullPlayerPositionSizeMaximized',
                    `${windowPositionSizeMaximized[0]};${windowPositionSizeMaximized[1]};${windowPositionSizeMaximized[2]};${windowPositionSizeMaximized[3]};1`,
                );
            }
        }
    });

    mainWindow.on('unmaximize', () => {
        if (mainWindow) {
            if (settings.get('playerType') === 'full') {
                settings.set(
                    'fullPlayerPositionSizeMaximized',
                    `${mainWindow.getPosition().join(';')};${mainWindow.getSize().join(';')};0`,
                );
            }
        }
    });

    mainWindow.on('leave-full-screen', () => {
        if (!mainWindow) {
            return;
        }
        // On macOS, fullscreen transitions takes time
        // So, we need to wait for the leave-full-screen to finally resize the window
        if (!isMacOS()) {
            return;
        }

        // if mode is not cover anymore, return
        if (settings.get('playerType') !== 'cover') {
            return;
        }

        setCoverPlayer(mainWindow);
    });
}

function setCoverPlayer(mainWindow: BrowserWindow): void {
    const parsedCoverState = parseCoverPlayerWindowState(settings.get('coverPlayerPosition'));
    const coverState = parsedCoverState ?? { x: 50, y: 50, width: 350, height: 430, isMaximized: 0 };
    const normalizedCoverState = normalizeWindowState(coverState, { width: 350, height: 430 });

    if (!parsedCoverState || normalizedCoverState.changed) {
        settings.set('coverPlayerPosition', serializeCoverPlayerWindowPosition(normalizedCoverState.normalized));
    }

    if (isMacOS()) {
        mainWindow.fullScreenable = false;
    }
    mainWindow.resizable = false;
    mainWindow.maximizable = false;
    // The window minimum size (700x500) is larger than the cover player. On macOS this minimum
    // is strictly enforced, clamping the cover player size, so we lower it before resizing.
    const [width, height] = zoomedSize(normalizedCoverState.normalized.width, normalizedCoverState.normalized.height);
    mainWindow.setMinimumSize(width, height);
    mainWindow.setPosition(normalizedCoverState.normalized.x, normalizedCoverState.normalized.y);
    mainWindow.setContentSize(width, height);
}

function pushFilesToQueue(files: string[], functionName: string): void {
    globalAny.fileQueue.push(...files);
    log.info(`[App] [${functionName}] File queue: ${globalAny.fileQueue}`);
    clearTimeout(fileProcessingTimeout);
    fileProcessingTimeout = setTimeout(processFileQueue, debounceDelay);
}

function processFileQueue(): void {
    if (globalAny.fileQueue.length > 0) {
        log.info(`[App] [processFileQueue] Processing files: ${globalAny.fileQueue}`);
        if (mainWindow) {
            mainWindow.webContents.send('arguments-received', globalAny.fileQueue);
        }
    }
}

const debounceDelay: number = 100;

/**
 * Main
 */
try {
    log.info('[Main] [Main] +++ Starting +++');

    const gotTheLock = app.requestSingleInstanceLock();

    if (!gotTheLock) {
        log.info('[Main] [Main] There is already another instance running. Closing.');
        // Quit second instance
        app.quit();
    } else {
        if (process.platform === 'linux') {
            require('./main/linux-accent-monitor').startLinuxAccentMonitor({ app, BrowserWindow, log });
        }

        app.on('second-instance', (event, argv, workingDirectory) => {
            // First instance gets the arguments of the second instance and processes them
            log.info('[App] [second-instance] Attempt to run second instance. Showing existing window.');
            pushFilesToQueue(argv, 'second-instance');

            if (mainWindow) {
                // Someone tried to run a second instance, we should focus the existing window.
                // show() is needed to restore windows hidden to the notification area (tray).
                mainWindow.show();

                if (mainWindow.isMinimized()) {
                    mainWindow.restore();
                }

                mainWindow.focus();
            }
        });

        // This method will be called when Electron has finished
        // initialization and is ready to create browser windows.
        // Some APIs can only be used after this event occurs.
        app.on('ready', createMainWindow);

        // Quit when all windows are closed.
        app.on('window-all-closed', () => {
            log.info('[App] [window-all-closed] +++ Stopping +++');
            // On OS X it is common for applications and their menu bar
            // to stay active until the user quits explicitly with Cmd + Q
            if (!isMacOS()) {
                app.quit();
            }
        });

        app.on('activate', () => {
            // On macOS, it's common to re-create a window in the app when the
            // dock icon is clicked and there are no other windows open.
            if (mainWindow == undefined) {
                createMainWindow();
            }

            // On macOS, clicking the dock icon should show the window.
            if (isMacOS()) {
                if (mainWindow) {
                    mainWindow.show();
                    mainWindow.focus();
                }
            }
        });

        app.on('before-quit', () => {
            isQuit = true;
        });

        app.on('will-quit', () => {
            discordApi.shutdown();
        });

        app.whenReady().then(() => {
            // See: https://github.com/electron/electron/issues/23757
            protocol.registerFileProtocol('file', (request, callback) => {
                const pathname = decodeURI(request.url.replace('file:///', ''));
                callback(pathname);
            });

            if (shouldShowIconInNotificationArea()) {
                tray = new Tray(getTrayIcon());
                tray.setToolTip('Dopamine');
                if (isWindows()) {
                    const showWindow = () => {
                        if (mainWindow) {
                            mainWindow.show();
                            if (mainWindow.isMinimized()) {
                                mainWindow.restore();
                            }
                            mainWindow.focus();
                        }
                    };
                    tray.on('click', showWindow);
                    tray.on('double-click', showWindow);
                }
            }
        });

        app.on('open-file', (event, path) => {
            log.info(`[App] [open-file] File opened: ${path}`);
            // On macOS, the path of a double-clicked file is not passed as argument. Instead, it is passed as open-file event.
            // https://stackoverflow.com/questions/50935292/argv1-returns-unexpected-value-when-i-open-a-file-on-double-click-in-electron
            event.preventDefault();
            pushFilesToQueue([path], 'open-file');
        });

        nativeTheme.on('updated', () => {
            if (tray == undefined) {
                return;
            }

            tray.setImage(getTrayIcon());
        });

        ipcMain.on('update-tray-context-menu', (event: any, arg: any) => {
            if (tray == undefined) {
                return;
            }

            const contextMenu = Menu.buildFromTemplate([
                {
                    label: arg.showDopamineLabel,
                    click(): void {
                        if (mainWindow) {
                            mainWindow.show();
                            mainWindow.focus();
                        }
                    },
                },
                {
                    label: arg.exitLabel,
                    click(): void {
                        app.quit();
                    },
                },
            ]);

            tray.setContextMenu(contextMenu);
        });

        ipcMain.on('update-tray-icon', (event: any, arg: any) => {
            if (tray == undefined) {
                return;
            }

            tray.setImage(getTrayIcon());
        });

        ipcMain.on('indexing-worker', (event: any, arg: any) => {
            const workerThread = new Worker(fileAccess.combinePath([__dirname, 'main/background-work/workers/indexing-worker.js']), {
                workerData: { arg },
            });

            workerThread.on('message', (message): void => {
                if (mainWindow) {
                    mainWindow.webContents.send('indexing-worker-message', message);
                }
            });

            workerThread.on('exit', (): void => {
                if (mainWindow) {
                    mainWindow.webContents.send('indexing-worker-exit', 'Done');
                }
            });
        });

        ipcMain.on('closing-tasks-performed', (_) => {
            app.quit();
        });

        ipcMain.on('apply-zoom', () => applyZoom());

        ipcMain.on('set-full-player', (event: any, arg: any) => {
            log.info('[Main] [set-full-player] Setting playerType to full player');
            if (mainWindow) {
                mainWindow.setAlwaysOnTop(false);
                const parsedFullState = parseFullPlayerWindowState(settings.get('fullPlayerPositionSizeMaximized'));
                const fullState = parsedFullState ?? getDefaultFullPlayerWindowState();
                const normalizedFullState = normalizeWindowState(fullState, { width: 700, height: 500 });

                if (!parsedFullState || normalizedFullState.changed) {
                    settings.set('fullPlayerPositionSizeMaximized', serializeFullPlayerWindowState(normalizedFullState.normalized));
                }

                if (isMacOS()) {
                    mainWindow.fullScreenable = true;
                }
                mainWindow.resizable = true;
                mainWindow.maximizable = true;
                // Restore the full player minimum size, which was lowered for the cover player.
                mainWindow.setMinimumSize(...zoomedSize(700, 500));
                mainWindow.setPosition(normalizedFullState.normalized.x, normalizedFullState.normalized.y);
                mainWindow.setSize(normalizedFullState.normalized.width, normalizedFullState.normalized.height);

                if (normalizedFullState.normalized.isMaximized === 1) {
                    // On Linux/Wayland the compositor applies size changes asynchronously. Maximizing in
                    // the same tick makes the window remember the minimum size as its restored size, so we
                    // defer maximizing until after setSize has been applied.
                    setTimeout(() => {
                        if (mainWindow && settings.get('playerType') === 'full') {
                            mainWindow.maximize();
                        }
                    }, 100);
                }
            }
        });

        ipcMain.on('set-cover-player', (event: any, arg: any) => {
            log.info('[Main] [set-cover-player] Setting playerType to cover player');
            if (mainWindow) {
                // We cannot resize the window when it is still in full screen mode on macOS.
                if (isMacOS() && mainWindow.isFullScreen()) {
                    // If for whatever reason fullScreenable will be set to false
                    // mainWindow.fullScreen = false; will not work on macOS.
                    mainWindow.fullScreenable = true;
                    mainWindow.fullScreen = false;
                    return;
                }

                // Persist the maximized state and restored bounds before unmaximizing, so the full player
                // can be restored correctly later. The 'maximize' event is unreliable on Linux/Wayland,
                // so we read the state explicitly here instead of depending on it.
                if (mainWindow.isMaximized()) {
                    const normalBounds = mainWindow.getNormalBounds();
                    settings.set(
                        'fullPlayerPositionSizeMaximized',
                        serializeFullPlayerWindowState({
                            x: normalBounds.x,
                            y: normalBounds.y,
                            width: normalBounds.width,
                            height: normalBounds.height,
                            isMaximized: 1,
                        }),
                    );
                }

                mainWindow.unmaximize();
                setCoverPlayer(mainWindow);
                mainWindow.setAlwaysOnTop(settings.get('miniPlayerAlwaysOnTop'));
            }
        });

        ipcMain.on('clear-file-queue', (event: any, arg: any) => {
            log.info('[Main] [clear-file-queue] Clearing file queue');
            globalAny.fileQueue = [];
        });

        ipcMain.on('discord-api-command', (event: any, command: DiscordApiCommand) => {
            if (command.commandType === DiscordApiCommandType.SetPresence) {
                discordApi.setPresence(command.args!);
            } else if (command.commandType === DiscordApiCommandType.ClearPresence) {
                discordApi.clearPresence();
            }
        });

        ipcMain.on('update-dock-menu', (event: any, arg: any) => {
            if (isWindows() && mainWindow) {
                mainWindow.setThumbarButtons([
                    {
                        tooltip: arg.previousLabel,
                        icon: createTaskbarButtonIcon('previous'),
                        click(): void {
                            if (mainWindow) {
                                mainWindow.webContents.send('dock-previous');
                            }
                        },
                    },
                    {
                        tooltip: arg.playPauseLabel,
                        icon: createTaskbarButtonIcon(arg.isPlaying ? 'pause' : 'play'),
                        click(): void {
                            if (mainWindow) {
                                mainWindow.webContents.send('dock-play-pause');
                            }
                        },
                    },
                    {
                        tooltip: arg.nextLabel,
                        icon: createTaskbarButtonIcon('next'),
                        click(): void {
                            if (mainWindow) {
                                mainWindow.webContents.send('dock-next');
                            }
                        },
                    },
                ]);

                return;
            }

            if (!isMacOS() || !app.dock) {
                return;
            }

            const dockMenu = Menu.buildFromTemplate([
                {
                    label: arg.playPauseLabel,
                    click(): void {
                        if (mainWindow) {
                            mainWindow.webContents.send('dock-play-pause');
                        }
                    },
                },
                { type: 'separator' },
                {
                    label: arg.nextLabel,
                    click(): void {
                        if (mainWindow) {
                            mainWindow.webContents.send('dock-next');
                        }
                    },
                },
                {
                    label: arg.previousLabel,
                    click(): void {
                        if (mainWindow) {
                            mainWindow.webContents.send('dock-previous');
                        }
                    },
                },
            ]);

            app.dock.setMenu(dockMenu);
        });

        ipcMain.on('update-dock-icon', (event: any, arg: any) => {
            if (!isMacOS() || !app.dock) {
                return;
            }

            if (arg) {
                app.dock.setIcon(nativeImage.createFromBuffer(arg));
            } else {
                app.dock.setIcon(nativeImage.createFromPath(fileAccess.combinePath([globalAny.__static, 'icons/icon.icns'])));
            }
        });

        ipcMain.handle('settings:getAll', () => settings.getAll());
        ipcMain.handle('settings:set', (_, key: string, value: any) => settings.set(key, value));
    }
} catch (e) {
    log.error(`[Main] [Main] Could not start. Error: ${e.message}`);

    throw e;
}
