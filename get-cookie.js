// 📋 在 qoder 官网登录后，打开浏览器开发者工具（F12 或 Cmd+Option+I）
// 切换到 Console（控制台）标签，粘贴这段代码并回车
// 会自动复制完整的 Cookie 到剪贴板

(function() {
    const cookie = document.cookie;
    
    if (!cookie) {
        console.error('❌ 未找到 Cookie，请确保已登录');
        return;
    }
    
    // 复制到剪贴板
    if (navigator.clipboard) {
        navigator.clipboard.writeText(cookie).then(() => {
            console.log('✅ Cookie 已复制到剪贴板！');
            console.log('📝 Cookie 长度:', cookie.length, '字符');
            console.log('\n下一步：');
            console.log('1. 在项目目录创建 .env 文件');
            console.log('2. 添加一行: QODER_COOKIE=' + cookie.substring(0, 50) + '...');
            console.log('3. 启动服务: node server.js');
        }).catch(err => {
            console.error('复制失败，请手动复制下面的内容：');
            console.log(cookie);
        });
    } else {
        console.log('⚠️  自动复制不支持，请手动复制下面的 Cookie：');
        console.log(cookie);
    }
})();
