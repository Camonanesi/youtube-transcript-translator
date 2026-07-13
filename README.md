# 字幕译制台

输入 YouTube URL，服务端获取公开字幕，分块调用 OpenAI 翻译为简体中文，并生成 Markdown 与 SRT 文件。

## 功能

- YouTube URL 校验，支持普通、短链接、Shorts、Live 和 Embed 地址
- 字幕自动合并和分块，降低请求大小并保留时间轴
- OpenAI Structured Outputs，确保翻译与字幕段一一对应
- 单进程内存队列、任务进度轮询和失败提示
- UTF-8 BOM 的 Markdown 与 SRT 下载，兼容常见中文编辑器

## 本地运行

要求 Node.js 20.19 或更高版本。

```bash
npm install
cp .env.example .env.local
npm run dev
```

Windows PowerShell 可用：

```powershell
Copy-Item .env.example .env.local
npm run dev
```

编辑 `.env.local`，至少设置：

```dotenv
OPENAI_API_KEY=sk-...
```

打开 `http://localhost:3000`。生产模式检查与运行：

```bash
npm run check
npm start
```

## 环境变量

| 名称 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | 是 | - | 服务端 OpenAI API Key |
| `OPENAI_MODEL` | 否 | `gpt-4.1-mini` | 支持 Structured Outputs 的模型 |
| `TRANSLATION_CHUNK_CHARS` | 否 | `6000` | 每个翻译分块的近似原文字符数，最小 500 |

API Key 只在服务端读取，不会发送到浏览器。

## API

- `POST /api/jobs`，请求体：`{ "url": "https://www.youtube.com/watch?v=..." }`
- `GET /api/jobs/:id`，返回任务状态和进度
- `GET /api/jobs/:id/download?format=markdown|srt`，下载完成的文件

## Docker 部署

先生成 lockfile，再构建镜像：

```bash
npm install
docker build -t transcript-studio .
docker run --rm -p 3000:3000 --env-file .env.local transcript-studio
```

可将镜像部署到 Railway、Render、Fly.io 或任意长期运行的 Node/Docker 主机。MVP 使用进程内队列，因此部署时必须保持单实例，且任务在重启或重新部署后会丢失。生产升级建议把任务和产物迁移到 Redis、BullMQ 与对象存储。

Vercel 等按请求执行的 Serverless 环境可能在 POST 响应后冻结后台任务，也无法保证后续轮询命中同一实例，因此当前 MVP 不适合直接部署到多实例 Serverless。若必须使用此类平台，应先接入持久化队列和独立 worker。

## 字幕获取限制

项目使用 `youtube-transcript` 的非官方 YouTube 接口。视频必须公开且提供字幕；YouTube 也可能限制云主机 IP。无字幕、字幕关闭、地区限制或请求频率过高时，任务会返回对应错误。
