// 📋 在 qoder 官网登录后，打开浏览器开发者工具（F12 或 Cmd+Option+I）
// 切换到 Console（控制台）标签，粘贴这段代码并回车
// 会显示完整的 Cookie，方便你复制

(function() {
    const cookie = document.cookie;
    
    if (!cookie) {
        console.error('❌ 未找到 Cookie，请确保已登录');
        return;
    }
    
    console.log('✅ 找到 Cookie！');
    console.log('📝 Cookie 长度:', cookie.length, '字符');
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('请复制下面的完整内容（点击后 Cmd+C）：');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(cookie);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    // 尝试自动复制（可能会失败）
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cookie).then(() => {
            console.log('\n🎉 已自动复制到剪贴板！');
        }).catch(err => {
            console.log('\n⚠️  自动复制失败，请手动选中上面的内容复制');
        });
    } else {
        console.log('\n⚠️  请手动选中上面的内容复制（浏览器不支持自动复制）');
    }
    
    // 创建一个可选中的文本区域
    const pre = document.createElement('pre');
    pre.textContent = cookie;
    pre.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#2d2d2d;color:#f8f8f2;padding:20px;border-radius:8px;max-width:80%;max-height:80%;overflow:auto;z-index:999999;box-shadow:0 8px 32px rgba(0,0,0,0.3);font-size:12px;line-height:1.5;user-select:text;';
    
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕ 关闭（已复制）';
    closeBtn.style.cssText = 'position:absolute;top:10px;right:10px;background:#667eea;color:white;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:600;';
    closeBtn.onclick = () => document.body.removeChild(pre);
    
    pre.appendChild(closeBtn);
    document.body.appendChild(pre);
    
    console.log('\n💡 页面上也弹出了一个窗口，可以直接从那里复制');
})();
