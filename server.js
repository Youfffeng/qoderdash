const express = require('express');
const cors = require('cors');
const { chromium } = require('playwright-core');
const path = require('path');

// 支持从环境变量指定的路径加载 .env
const dotenvPath = process.env.DOTENV_CONFIG_PATH || path.join(__dirname, '.env');
require('dotenv').config({ path: dotenvPath });

const app = express();
const PORT = process.env.PORT || 3456;

app.use(cors());
app.use(express.json());

// 提供静态文件服务
app.use(express.static(path.join(__dirname)));
app.use('/obs-widget', express.static(path.join(__dirname, 'obs-widget')));

// 缓存数据，避免频繁抓取
let cachedData = null;
let lastFetchTime = 0;
const CACHE_DURATION = 60 * 1000; // 60秒缓存

// 配置：qoder 官网地址和 Cookie
const QODER_URL = process.env.QODER_URL || 'https://qoder.com';
const QODER_COOKIE = process.env.QODER_COOKIE || '';

// 从 Cookie 中提取 CSRF Token
function extractCsrfToken(cookie) {
    const match = cookie.match(/qoder_csrf_token=([^;]+)/);
    return match ? match[1] : '';
}

// 抓取数据的核心函数
async function fetchQoderData(useCookie = true) {
    const now = Date.now();
    
    // 返回缓存数据
    if (cachedData && (now - lastFetchTime < CACHE_DURATION)) {
        console.log('返回缓存数据');
        return { ...cachedData, cached: true };
    }
    
    try {
        // 方案1: 使用已有 Cookie 直接请求（推荐）
        if (useCookie && QODER_COOKIE) {
            const csrfToken = extractCsrfToken(QODER_COOKIE);
            
            const response = await fetch(`${QODER_URL}/api/v2/me/usages/big_model_credits`, {
                headers: {
                    'accept': 'application/json, text/plain, */*',
                    'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
                    'cache-control': 'no-cache',
                    'Cookie': QODER_COOKIE,
                    'dnt': '1',
                    'pragma': 'no-cache',
                    'referer': 'https://qoder.com/account/usage',
                    'sec-fetch-dest': 'empty',
                    'sec-fetch-mode': 'cors',
                    'sec-fetch-site': 'same-origin',
                    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
                    'x-csrf-token': csrfToken,
                    'x-requested-with': 'XMLHttpRequest'
                }
            });
            
            if (response.ok) {
                const data = await response.json();
                cachedData = parseQoderData(data);
                lastFetchTime = now;
                return cachedData;
            } else {
                console.error('API 请求失败:', response.status, await response.text());
            }
        }
        
        // 方案2: 使用本地已安装的浏览器抓取（需要先登录过，会复用浏览器 Cookie）
        console.log('使用浏览器抓取数据...');
        const browser = await chromium.launch({
            headless: true,
            executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' // macOS Chrome 路径
        });
        
        const context = await browser.newContext({
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
        });
        
        const page = await context.newPage();
        
        // 访问页面
        await page.goto(`${QODER_URL}/dashboard`, { waitUntil: 'networkidle' });
        
        // 这里需要根据实际页面结构提取数据
        // 示例：从页面元素中提取信用数据
        const data = await page.evaluate(() => {
            // TODO: 根据实际 qoder 官网的 DOM 结构提取数据
            // 这是一个示例，需要替换为真实的选择器
            const usedElement = document.querySelector('[data-credit-used]');
            const totalElement = document.querySelector('[data-credit-total]');
            
            return {
                used: usedElement ? parseInt(usedElement.textContent) : 0,
                total: totalElement ? parseInt(totalElement.textContent) : 0,
                // 可以添加更多字段
            };
        });
        
        await browser.close();
        
        cachedData = parseQoderData(data);
        lastFetchTime = now;
        return cachedData;
        
    } catch (error) {
        console.error('抓取失败:', error.message);
        
        // 如果有缓存，即使过期也返回
        if (cachedData) {
            return { ...cachedData, cached: true, error: error.message };
        }
        
        throw error;
    }
}

// 解析和标准化数据
function parseQoderData(rawData) {
    // qoder 实际返回的数据结构
    const totalQuota = rawData.total_quota?.quota_summary || {};
    const planQuota = rawData.plan_quota?.quota_summary || {};
    const resourceQuota = rawData.resource_package_quota?.quota_summary || {};
    
    const used = totalQuota.used_value || 0;
    const total = totalQuota.limit_value || 0;
    const remaining = totalQuota.remaining_value || 0;
    const percentage = totalQuota.usage_percentage || 0;
    
    return {
        // 总体数据
        used,
        total,
        remaining,
        percentage,
        
        // 详细分类
        plan: {
            used: planQuota.used_value || 0,
            total: planQuota.limit_value || 0,
            remaining: planQuota.remaining_value || 0,
            percentage: planQuota.usage_percentage || 0
        },
        resource_package: {
            used: resourceQuota.used_value || 0,
            total: resourceQuota.limit_value || 0,
            remaining: resourceQuota.remaining_value || 0,
            percentage: resourceQuota.usage_percentage || 0
        },
        
        // 时间信息
        lastResetAt: rawData.lastResetAt ? new Date(rawData.lastResetAt).toISOString() : null,
        nextResetAt: rawData.nextResetAt ? new Date(rawData.nextResetAt).toISOString() : null,
        
        timestamp: new Date().toISOString()
    };
}

// API 端点
app.get('/api/credit', async (req, res) => {
    try {
        const data = await fetchQoderData();
        res.json({
            success: true,
            data
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 手动刷新缓存
app.post('/api/refresh', async (req, res) => {
    try {
        lastFetchTime = 0; // 强制刷新
        const data = await fetchQoderData();
        res.json({
            success: true,
            data,
            message: '刷新成功'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// 更新 Cookie（通过 POST 请求）
app.post('/api/cookie', (req, res) => {
    const { cookie } = req.body;
    if (cookie) {
        process.env.QODER_COOKIE = cookie;
        lastFetchTime = 0; // 重置缓存
        res.json({ success: true, message: 'Cookie 已更新' });
    } else {
        res.status(400).json({ success: false, error: '缺少 cookie 参数' });
    }
});

// 健康检查
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
    console.log(`
🚀 Qoder Credit 数据服务已启动
📍 本地地址: http://localhost:${PORT}
📊 数据接口: http://localhost:${PORT}/api/credit
🔄 手动刷新: POST http://localhost:${PORT}/api/refresh
🍪 更新Cookie: POST http://localhost:${PORT}/api/cookie

使用方法：
1. 在 .env 文件中配置 QODER_COOKIE（从浏览器复制）
2. 或者在代码中直接修改 QODER_URL 的爬取逻辑
3. OBS 小组件的 URL 参数设置为: ?api=http://localhost:${PORT}/api/credit
    `);
});
