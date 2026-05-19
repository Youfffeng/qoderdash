const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');

// 配置文件路径（保存在用户目录）
const APP_DATA_DIR = path.join(os.homedir(), '.qoderdash');
const ENV_FILE_PATH = path.join(APP_DATA_DIR, '.env');

// 确保配置目录存在
if (!fs.existsSync(APP_DATA_DIR)) {
    fs.mkdirSync(APP_DATA_DIR, { recursive: true });
}

let mainWindow;
let serverProcess = null;
let tray = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 800,
        height: 600,
        minWidth: 700,
        minHeight: 500,
        titleBarStyle: 'hiddenInset',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'index.html'));

    mainWindow.on('close', (event) => {
        if (serverProcess) {
            event.preventDefault();
            mainWindow.hide();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function createTray() {
    // 创建一个简单的托盘图标
    const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAIRlWElmTU0AKgAAAAgABQESAAMAAAABAAEAAAEaAAUAAAABAAAASgEbAAUAAAABAAAAUgEoAAMAAAABAAIAAIdpAAQAAAABAAAAWgAAAAAAAABIAAAAAQAAAEgAAAABAAOgAQADAAAAAQABAACgAgAEAAAAAQAAACCgAwAEAAAAAQAAACAAAAAAGRxVKQAAAAlwSFlzAAALEwAACxMBAJqcGAAAAVlpVFh0WE1MOmNvbS5hZG9iZS54bXAAAAAAADx4OnhtcG1ldGEgeG1sbnM6eD0iYWRvYmU6bnM6bWV0YS8iIHg6eG1wdGs9IlhNUCBDb3JlIDYuMC4wIj4KICAgPHJkZjpSREYgeG1sbnM6cmRmPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5LzAyLzIyLXJkZi1zeW50YXgtbnMjIj4KICAgICAgPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9IiIKICAgICAgICAgICAgeG1sbnM6dGlmZj0iaHR0cDovL25zLmFkb2JlLmNvbS90aWZmLzEuMC8iPgogICAgICAgICA8dGlmZjpPcmllbnRhdGlvbj4xPC90aWZmOk9yaWVudGF0aW9uPgogICAgICA8L3JkZjpEZXNjcmlwdGlvbj4KICAgPC9yZGY6UkRGPgo8L3g6eG1wbWV0YT4KGV7hBwAAAuRJREFUWAntVs1rE1EQn/0jbP4AS7UgVqwHoQcPHjx58ODBgwcPHrx48ODBgwcPHjx48ODBgwcPHjx48ODBgwcPHjx48ODBgwcPHrx68ODBgwcPHjx48ODBgwcPHjx48ODfbPZNd5vNpklMWy3XmTfzezPvY94HE8p/jUajXq/X0+l0Op1Op9PpdDqdTqfT6XQ6nU6n0+l0Op1Op9PpdDqdTqfT6XQ6nU6n0+l0Op1O5/+M41qttlqt1mq1Wu12u91ut1ut1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq1Wq9VqtVqt1mq1Wq3/x/kJr1TSUVBQVBEAAAAASUVORK5CYII=');
    
    tray = new Tray(icon.resize({ width: 16, height: 16 }));
    
    const contextMenu = Menu.buildFromTemplate([
        {
            label: '显示主窗口',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                } else {
                    createWindow();
                }
            }
        },
        {
            label: '服务状态',
            enabled: false
        },
        {
            label: serverProcess ? '✓ 运行中' : '✗ 未启动',
            enabled: false
        },
        { type: 'separator' },
        {
            label: '退出',
            click: () => {
                stopServer();
                app.quit();
            }
        }
    ]);
    
    tray.setToolTip('QoderDash');
    tray.setContextMenu(contextMenu);
    
    tray.on('click', () => {
        if (mainWindow) {
            mainWindow.show();
        } else {
            createWindow();
        }
    });
}

function startServer() {
    if (serverProcess) {
        return { success: false, message: '服务已在运行中' };
    }

    const serverPath = path.join(__dirname, '..', 'server.js');
    
    serverProcess = spawn('node', [serverPath], {
        cwd: path.join(__dirname, '..'),
        env: { 
            ...process.env,
            // 使用用户目录下的 .env 文件
            DOTENV_CONFIG_PATH: ENV_FILE_PATH
        }
    });

    serverProcess.stdout.on('data', (data) => {
        console.log(`服务输出: ${data}`);
        if (mainWindow) {
            mainWindow.webContents.send('server-log', data.toString());
        }
    });

    serverProcess.stderr.on('data', (data) => {
        console.error(`服务错误: ${data}`);
        if (mainWindow) {
            mainWindow.webContents.send('server-error', data.toString());
        }
    });

    serverProcess.on('close', (code) => {
        console.log(`服务进程退出，代码: ${code}`);
        serverProcess = null;
        if (mainWindow) {
            mainWindow.webContents.send('server-stopped', code);
        }
        updateTray();
    });

    updateTray();
    return { success: true, message: '服务启动成功' };
}

function stopServer() {
    if (!serverProcess) {
        return { success: false, message: '服务未运行' };
    }

    serverProcess.kill();
    serverProcess = null;
    updateTray();
    return { success: true, message: '服务已停止' };
}

function updateTray() {
    if (!tray) return;
    
    const contextMenu = Menu.buildFromTemplate([
        {
            label: '显示主窗口',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                } else {
                    createWindow();
                }
            }
        },
        {
            label: '服务状态',
            enabled: false
        },
        {
            label: serverProcess ? '✓ 运行中 (端口 3456)' : '✗ 未启动',
            enabled: false
        },
        { type: 'separator' },
        {
            label: '退出',
            click: () => {
                stopServer();
                app.quit();
            }
        }
    ]);
    
    tray.setContextMenu(contextMenu);
}

// IPC 通信
ipcMain.handle('start-server', () => {
    return startServer();
});

ipcMain.handle('stop-server', () => {
    return stopServer();
});

ipcMain.handle('get-server-status', () => {
    return { running: serverProcess !== null };
});

ipcMain.handle('update-cookie', async (event, cookie) => {
    try {
        let envContent = '';
        if (fs.existsSync(ENV_FILE_PATH)) {
            envContent = fs.readFileSync(ENV_FILE_PATH, 'utf-8');
        }
        
        // 更新或添加 QODER_COOKIE
        const lines = envContent.split('\n');
        let found = false;
        
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith('QODER_COOKIE=')) {
                lines[i] = `QODER_COOKIE=${cookie}`;
                found = true;
                break;
            }
        }
        
        if (!found) {
            lines.push(`QODER_COOKIE=${cookie}`);
        }
        
        fs.writeFileSync(ENV_FILE_PATH, lines.join('\n'));
        
        // 如果服务正在运行,通知服务更新 Cookie
        if (serverProcess) {
            try {
                const response = await fetch('http://localhost:3456/api/cookie', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ cookie })
                });
                
                const result = await response.json();
                return { success: result.success, message: result.message || 'Cookie 已更新' };
            } catch (err) {
                return { success: true, message: `Cookie 已保存到 ${ENV_FILE_PATH},请重启服务` };
            }
        }
        
        return { success: true, message: `Cookie 已保存到 ${ENV_FILE_PATH},重启服务后生效` };
    } catch (error) {
        return { success: false, message: '保存失败: ' + error.message };
    }
});

app.whenReady().then(() => {
    createWindow();
    createTray();
    
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    // macOS 下保持应用运行
    if (process.platform !== 'darwin') {
        stopServer();
        app.quit();
    }
});

app.on('before-quit', () => {
    stopServer();
});
