# Dify AI 对话前端

科技感十足的 Dify AI 对话前端应用。

## 🚀 快速开始

### 一键启动（推荐）

```bash
./start.sh
```

### 手动启动

```bash
# 安装依赖（首次使用）
npm install

# 启动开发服务器
npm run dev
```

应用将在 `http://localhost:5001` 启动。

## ⚙️ 配置

API 配置位于 `src/config.js`：

```javascript
export const API_CONFIG = {
  BASE_URL: 'http://localhost/v1',
  API_KEY: 'app-UnYZL7dwFaWx9oTsf0G8ct16'
}
```

## 📝 使用说明

- 在输入框中输入消息，按 `Enter` 发送
- 按 `Shift + Enter` 换行
- 点击右上角"清空对话"重置对话
