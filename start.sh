#!/bin/bash

# Dify AI 对话前端一键启动脚本

echo "🚀 启动 Dify AI 对话前端..."

# 检查 node_modules 是否存在
if [ ! -d "node_modules" ]; then
    echo "📦 首次运行，正在安装依赖..."
    npm install
fi

# 启动开发服务器
echo "✨ 启动开发服务器，端口: 5001"
npm run dev

