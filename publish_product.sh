#!/bin/bash

# 通用产品自动发布/更新脚本
#
# 功能：
#   自动发布或更新产品到 agilebox.solutions
#   支持多种项目类型（Tauri/Node.js/Python）
#   可通过配置文件或环境变量自定义
#
# 使用方法：
#   1. 使用默认配置文件：
#      ./publish_product.sh
#
#   2. 使用自定义配置文件：
#      ./publish_product.sh my-config.json
#
#   3. 使用环境变量：
#      PROJECT_DIR=./myapp WEBSITE_URL=https://example.com ./publish_product.sh
#
# 配置文件格式（.publish_config.json）：
#   {
#     "titleEn": "ProductName",
#     "titleZh": "产品名称",
#     "category": "效率工具",
#     "descriptionEn": "English description",
#     "descriptionZh": "中文描述",
#     "features": [{"titleZh": "功能", "titleEn": "Feature", ...}],
#     "tags": ["标签1", "标签2"],
#     "downloadUrl": "https://github.com/user/repo/releases/latest"
#   }
#
# 环境变量：
#   WEBSITE_URL       - 官网地址（默认：https://agilebox.solutions）
#   PROJECT_DIR       - 项目目录（默认：./）
#   PRODUCT_ID_FILE   - 保存产品ID的文件（默认：.product_id）
#
# 依赖：
#   - curl
#   - jq
#
# 作者：有风
# 官网：https://agilebox.solutions

set -e  # 遇到错误立即退出

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 配置文件路径（可通过参数传入）
CONFIG_FILE="${1:-.publish_config.json}"

# API 配置（可通过环境变量覆盖）
WEBSITE_URL="${WEBSITE_URL:-https://agilebox.solutions}"
API_LOGIN_URL="${WEBSITE_URL}/api/auth/callback/credentials"
API_PRODUCTS_URL="${WEBSITE_URL}/api/products"
API_ADMIN_PRODUCTS_URL="${WEBSITE_URL}/api/admin/products"

# 项目信息（将从配置文件或自动检测获取）
PROJECT_DIR="${PROJECT_DIR:-./}"
PRODUCT_ID_FILE="${PRODUCT_ID_FILE:-.product_id}"  # 保存产品ID的文件

# 临时文件
COOKIE_FILE="/tmp/agilebox_cookies.txt"
RESPONSE_FILE="/tmp/agilebox_response.json"

# 清理临时文件
cleanup() {
    rm -f "$COOKIE_FILE" "$RESPONSE_FILE"
}
trap cleanup EXIT

# 打印消息
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# 检查依赖
check_dependencies() {
    print_info "检查依赖..."
    
    if ! command -v curl &> /dev/null; then
        print_error "需要安装 curl"
        exit 1
    fi
    
    if ! command -v jq &> /dev/null; then
        print_error "需要安装 jq (用于 JSON 解析)"
        echo "安装方法: brew install jq"
        exit 1
    fi
    
    print_success "依赖检查通过"
}

# 加载配置文件
load_config() {
    if [ -f "$CONFIG_FILE" ]; then
        print_info "从配置文件加载: $CONFIG_FILE"
        
        # 读取配置文件中的所有字段
        PRODUCT_TITLE_EN=$(jq -r '.titleEn // empty' "$CONFIG_FILE")
        PRODUCT_TITLE_ZH=$(jq -r '.titleZh // empty' "$CONFIG_FILE")
        PRODUCT_SUBTITLE_EN=$(jq -r '.subtitleEn // empty' "$CONFIG_FILE")
        PRODUCT_SUBTITLE_ZH=$(jq -r '.subtitleZh // empty' "$CONFIG_FILE")
        PRODUCT_CATEGORY=$(jq -r '.category // "效率工具"' "$CONFIG_FILE")
        PRODUCT_DESC_EN=$(jq -r '.descriptionEn // empty' "$CONFIG_FILE")
        PRODUCT_DESC_ZH=$(jq -r '.descriptionZh // empty' "$CONFIG_FILE")
        PRODUCT_FEATURES=$(jq -c '.features // "[]"' "$CONFIG_FILE")
        PRODUCT_TAGS=$(jq -c '.tags // "[]"' "$CONFIG_FILE")
        DOWNLOAD_URL=$(jq -r '.downloadUrl // empty' "$CONFIG_FILE")
        SEO_KEYWORDS=$(jq -r '.seoKeywords // empty' "$CONFIG_FILE")
        SEO_DESC=$(jq -r '.seoDescription // empty' "$CONFIG_FILE")
    else
        print_warning "未找到配置文件: $CONFIG_FILE，将尝试自动检测"
    fi
}

# 读取项目配置
read_project_config() {
    print_info "读取项目配置..."
    
    # 检测项目类型并读取配置
    if [ -f "$PROJECT_DIR/package.json" ]; then
        # Node.js / Tauri 项目
        VERSION=$(jq -r '.version // "0.1.0"' "$PROJECT_DIR/package.json")
        
        # 如果是 Tauri 项目
        if [ -f "$PROJECT_DIR/src-tauri/tauri.conf.json" ]; then
            PRODUCT_NAME=$(jq -r '.productName // .identifier' "$PROJECT_DIR/src-tauri/tauri.conf.json")
            PRODUCT_IDENTIFIER=$(jq -r '.identifier' "$PROJECT_DIR/src-tauri/tauri.conf.json")
            
            # 如果配置文件未提供英文名，使用 productName
            if [ -z "$PRODUCT_TITLE_EN" ]; then
                PRODUCT_TITLE_EN="$PRODUCT_NAME"
            fi
        else
            # 普通 Node.js 项目
            PRODUCT_NAME=$(jq -r '.name' "$PROJECT_DIR/package.json")
            if [ -z "$PRODUCT_TITLE_EN" ]; then
                PRODUCT_TITLE_EN="$PRODUCT_NAME"
            fi
        fi
    elif [ -f "$PROJECT_DIR/setup.py" ]; then
        # Python 项目
        PRODUCT_NAME=$(grep -E '^name\s*=' "$PROJECT_DIR/setup.py" | sed -E 's/.*name\s*=\s*["'\''](.*)["'\''].*/\1/' || echo "unknown")
        VERSION=$(grep -E '^version\s*=' "$PROJECT_DIR/setup.py" | sed -E 's/.*version\s*=\s*["'\''](.*)["'\''].*/\1/' || echo "0.1.0")
        if [ -z "$PRODUCT_TITLE_EN" ]; then
            PRODUCT_TITLE_EN="$PRODUCT_NAME"
        fi
    else
        print_error "无法识别项目类型，请提供配置文件或确保项目包含 package.json 或 setup.py"
        exit 1
    fi
    
    print_success "项目配置读取完成"
    echo "  产品英文名: ${PRODUCT_TITLE_EN}"
    echo "  版本号: ${VERSION}"
}

# 登录到官网
login() {
    print_info "请输入官网管理员账号信息"
    
    read -p "用户名: " USERNAME
    read -sp "密码: " PASSWORD
    echo
    
    print_info "正在登录..."
    
    # 第一步：获取 CSRF token
    CSRF_RESPONSE=$(curl -s -c "$COOKIE_FILE" "${WEBSITE_URL}/api/auth/csrf")
    CSRF_TOKEN=$(echo "$CSRF_RESPONSE" | jq -r '.csrfToken')
    
    if [ -z "$CSRF_TOKEN" ] || [ "$CSRF_TOKEN" = "null" ]; then
        print_error "无法获取 CSRF token"
        exit 1
    fi
    
    # 第二步：使用 CSRF token 登录
    LOGIN_RESPONSE=$(curl -s -b "$COOKIE_FILE" -c "$COOKIE_FILE" \
        -X POST \
        -H "Content-Type: application/x-www-form-urlencoded" \
        "${WEBSITE_URL}/api/auth/callback/credentials" \
        -d "csrfToken=${CSRF_TOKEN}&username=${USERNAME}&password=${PASSWORD}&json=true")
    
    # 检查登录是否成功
    if echo "$LOGIN_RESPONSE" | grep -q '"url"'; then
        print_success "登录成功"
    else
        print_error "登录失败，请检查用户名和密码"
        echo "响应: $LOGIN_RESPONSE"
        exit 1
    fi
}

# 查找现有产品
find_existing_product() {
    print_info "查找现有产品..."
    
    # 获取所有产品列表
    curl -s -b "$COOKIE_FILE" "$API_PRODUCTS_URL" > "$RESPONSE_FILE"
    
    # 通过产品英文名称查找
    EXISTING_PRODUCT_ID=$(jq -r ".[] | select(.titleEn == \"${PRODUCT_TITLE_EN}\") | .id" "$RESPONSE_FILE" | head -n 1)
    
    if [ -n "$EXISTING_PRODUCT_ID" ] && [ "$EXISTING_PRODUCT_ID" != "null" ]; then
        print_success "找到现有产品，ID: $EXISTING_PRODUCT_ID"
        return 0
    else
        print_info "未找到现有产品，将创建新产品"
        return 1
    fi
}

# 创建产品数据
create_product_data() {
    # 使用 jq 构建 JSON，确保正确转义
    jq -n \
        --arg titleEn "${PRODUCT_TITLE_EN}" \
        --arg titleZh "${PRODUCT_TITLE_ZH:-$PRODUCT_TITLE_EN}" \
        --arg subtitleEn "${PRODUCT_SUBTITLE_EN:-}" \
        --arg subtitleZh "${PRODUCT_SUBTITLE_ZH:-}" \
        --arg category "${PRODUCT_CATEGORY:-效率工具}" \
        --arg version "${VERSION}" \
        --arg descEn "${PRODUCT_DESC_EN:-}" \
        --arg descZh "${PRODUCT_DESC_ZH:-}" \
        --argjson features "${PRODUCT_FEATURES:-[]}" \
        --argjson tags "${PRODUCT_TAGS:-[]}" \
        --arg downloadUrl "${DOWNLOAD_URL:-}" \
        --arg seoKeywords "${SEO_KEYWORDS:-}" \
        --arg seoDesc "${SEO_DESC:-}" \
        '{
            type: "product",
            category: $category,
            titleZh: $titleZh,
            titleEn: $titleEn,
            subtitleZh: $subtitleZh,
            subtitleEn: $subtitleEn,
            currentVersion: $version,
            descriptionZh: $descZh,
            descriptionEn: $descEn,
            features: ($features | tostring),
            tags: ($tags | tostring),
            downloadType: "direct",
            downloadUrl: $downloadUrl,
            sortOrder: 10,
            status: "published",
            seoKeywords: $seoKeywords,
            seoDescription: $seoDesc
        }'
}

# 创建新产品
create_product() {
    print_info "创建新产品..."
    
    PRODUCT_DATA=$(create_product_data)
    
    RESPONSE=$(curl -s -b "$COOKIE_FILE" -c "$COOKIE_FILE" \
        -X POST \
        -H "Content-Type: application/json" \
        "$API_ADMIN_PRODUCTS_URL" \
        -d "$PRODUCT_DATA")
    
    echo "$RESPONSE" > "$RESPONSE_FILE"
    
    # 检查是否成功
    SUCCESS=$(jq -r '.success' "$RESPONSE_FILE" 2>/dev/null || echo "false")
    
    if [ "$SUCCESS" = "true" ]; then
        PRODUCT_ID=$(jq -r '.data.id' "$RESPONSE_FILE")
        print_success "产品创建成功！产品 ID: $PRODUCT_ID"
        return 0
    else
        ERROR_MSG=$(jq -r '.error.message // .error // "未知错误"' "$RESPONSE_FILE")
        print_error "产品创建失败: $ERROR_MSG"
        return 1
    fi
}

# 更新现有产品
update_product() {
    local PRODUCT_ID=$1
    print_info "更新产品 (ID: $PRODUCT_ID)..."
    
    PRODUCT_DATA=$(create_product_data)
    
    RESPONSE=$(curl -s -b "$COOKIE_FILE" -c "$COOKIE_FILE" \
        -X PUT \
        -H "Content-Type: application/json" \
        "${API_ADMIN_PRODUCTS_URL}/${PRODUCT_ID}" \
        -d "$PRODUCT_DATA")
    
    echo "$RESPONSE" > "$RESPONSE_FILE"
    
    # 检查是否成功
    SUCCESS=$(jq -r '.success' "$RESPONSE_FILE" 2>/dev/null || echo "false")
    
    if [ "$SUCCESS" = "true" ]; then
        print_success "产品更新成功！"
        return 0
    else
        ERROR_MSG=$(jq -r '.error.message // .error // "未知错误"' "$RESPONSE_FILE")
        print_error "产品更新失败: $ERROR_MSG"
        return 1
    fi
}

# 主流程
main() {
    echo "========================================"
    echo "  产品自动发布脚本（通用版）"
    echo "  开发者：有风"
    echo "  官网：${WEBSITE_URL}"
    echo "========================================"
    echo
    
    # 检查依赖
    check_dependencies
    
    # 加载配置文件
    load_config
    
    # 读取项目配置
    read_project_config
    
    echo
    
    # 登录
    login
    
    echo
    
    # 查找现有产品
    if find_existing_product; then
        # 自动更新现有产品
        print_info "检测到现有产品，自动更新中..."
        update_product "$EXISTING_PRODUCT_ID"
        PRODUCT_ID="$EXISTING_PRODUCT_ID"
    else
        # 自动创建新产品
        print_info "未检测到现有产品，自动创建中..."
        create_product
        # PRODUCT_ID 已在 create_product 函数中设置
    fi
    
    # 保存产品ID到文件
    if [ -n "$PRODUCT_ID" ]; then
        echo "$PRODUCT_ID" > "$PRODUCT_ID_FILE"
        print_success "产品 ID 已保存到 $PRODUCT_ID_FILE"
    fi
    
    echo
    print_success "操作完成！"
    echo "访问官网查看: ${WEBSITE_URL}"
    echo
    echo "PRODUCT_ID=${PRODUCT_ID}"
}

# 运行主流程
main
