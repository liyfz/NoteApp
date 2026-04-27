# AI Canvas Notes Prototype

一个零依赖的 AI 无限画布笔记 MVP 原型，用于验证“选择资料 -> 创建 Task Folder -> AI 处理 -> 结果回到画布”的核心产品闭环。

## 打开方式

直接用浏览器打开：

```text
index.html
```

或在项目目录启动静态服务器：

```bash
python3 -m http.server 4173
```

然后访问：

```text
http://127.0.0.1:4173/index.html
```

## 已实现

- 无限画布的 pan / zoom
- 文本、链接、图片节点
- 节点拖拽、编辑、删除
- 框选工具和多选状态
- 由选择内容创建 Task Folder
- Folder 面板中查看资料列表
- Local Draft AI 原型回答
- OpenAI-compatible AI 配置入口
- AI Result Card 回到画布
- 相关性 / 时间模式切换
- 本地 localStorage 持久化

## 下一步

- 迁移到 React / Next.js 或 Tauri 桌面壳
- 接入真实 AI provider adapter
- 增加链接正文抓取、图片 OCR、PDF 解析
- 给 Folder 做摘要缓存和 embeddings
- 支持 agent skills/tools 配置
- 增加画布搜索、快捷键和版本历史
