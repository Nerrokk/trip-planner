<div align="center">

# 同行 · 毕业旅行拼团规划

**把散落的我们，拼成一段旅程。**

组队 · 定目的地 · 排行程 · 分摊费用

[![Live Demo](https://img.shields.io/badge/Live_Demo-Online-E4572E?style=flat-square)](https://anonyme321.github.io/graduation-trip-planner/)
[![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-ES_Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub_Pages-222?style=flat-square&logo=github)](https://pages.github.com)

[在线体验](https://anonyme321.github.io/graduation-trip-planner/) · [产品流程](#产品流程) · [本地运行](#本地运行) · [部署](#部署)

</div>

---

## 这是什么

「同行」是一个面向毕业旅行的多人协作规划工具。

它把一次旅行拆成四个可以真正协作的阶段：

**组队 → 定目的地 → 排行程 → 分摊费用**

和普通行程工具不同的是，它把「目的地」做成一个明确的决策门禁：

- **已经知道去哪**：创建时直接选城市，跳过投票，进入行程规划。
- **还没定去哪**：先收偏好和心愿，再投票、看匹配度，由组织者确认后锁定。
- 目的地确认后，行程、记账和结算都围绕同一个最终版本展开。

它解决的不是“怎么记行程”，而是“一群人怎么把一趟旅行对齐”。

---

## 在线体验

**[https://anonyme321.github.io/graduation-trip-planner/](https://anonyme321.github.io/graduation-trip-planner/)**

首次打开会看到两趟示例旅行：

| 示例 | 邀请码 | 适合体验 |
| --- | --- | --- |
| 毕业旅行 · 去看海 | `GRAD26` | 目的地已定、行程已确认、账目已发生 |
| 毕业旅行 · 去哪儿都行 | `GRAD27` | 目的地待定、投票和匹配度 |

> 示例数据保存在当前浏览器；在线时自己创建的旅行会保存到 Supabase，可邀请其他人跨设备加入。

---

## 功能

| 模块 | 能做什么 |
| --- | --- |
| 组队 | 邀请码 / 邀请链接加入、成员偏好、出发地、预算、组织者移除成员 |
| 目的地 | 双入口创建、成员投票、预算/风格/心愿/季节匹配度、组织者确认、目的地攻略、重新讨论 |
| 行程 | 生成偏好感知的行程草稿、按天查看、手动添加/排序/删除、成员「想去」、组织者确认定稿 |
| 费用 | 付款人与参与人、人均分摊、最少转账方案、逐笔结清、CSV 导出、行程项一键记账 |
| 协作 | Supabase 匿名登录、实时同步、云端不可用时回退本地模式 |
| 移动端 | 底部导航、顶部切换旅行、旅行设置、响应式布局 |

### 产品上的几个坚持

- **生成不等于定稿**：AI 生成的是草稿，组织者确认后才算最终行程。
- **没有数据就不硬算**：没人填偏好时，城市显示「待评估」，不编造匹配分。
- **不伪造队友表态**：生成的行程项默认没有“想去”，投票只来自真实成员。
- **目的地是一个决策，不是一个功能页**：确认后页面切换为攻略，不再反复让你投票。

---

## 产品流程

```mermaid
flowchart LR
  A[创建旅行] --> B{目的地已定?}
  B -- 是 --> C[邀请队友 + 收偏好]
  B -- 否 --> D[邀请队友 + 收偏好]
  D --> E[投票 / 匹配度]
  E --> F[组织者确认目的地]
  F --> C
  C --> G[生成行程草稿]
  G --> H[共同编辑 / 表态]
  H --> I[组织者确认行程]
  I --> J[记账 / 结算]
```

### 目的地的三种状态

| 状态 | 页面形态 | 主要动作 |
| --- | --- | --- |
| 未定 | 选目的地 | 投票、看匹配度、邀请填偏好 |
| 共识中 | 选目的地 | 看投票进度、等待组织者确认 |
| 已定 | 目的地攻略 | 查看行程、换目的地、重新讨论 |

### 权限

- **组织者**：确认 / 更换目的地、确认 / 重新生成行程、移除成员。
- **成员**：填写偏好、投票、编辑行程、记账、标记结清。

当前权限主要在界面层执行；`save_trip` 仍是整份文档保存，服务端字段级权限在 Roadmap 中。

---

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | 原生 HTML / CSS / JavaScript（ES Modules），无构建步骤 |
| 后端 | Supabase（PostgreSQL、Auth、Realtime、RPC） |
| 数据访问 | supabase-js（本地 vendor，不依赖 CDN） |
| 部署 | GitHub Pages（静态托管） |
| 测试 | Puppeteer 手动验收脚本（本地，不随仓库发布） |

### 架构

```mermaid
flowchart TB
  Browser["Browser<br/>Vanilla JS + CSS"] --> Store["store.js<br/>状态与业务逻辑"]
  Store --> Cloud["cloud.js<br/>Supabase 适配层"]
  Cloud --> Auth["Supabase Auth<br/>匿名登录"]
  Cloud --> DB[("Postgres<br/>trips + trip_members")]
  Cloud --> Realtime["Realtime<br/>旅行更新"]
  DB --> RPC["RPC<br/>create / join / save"]
```

---

## 本地运行

项目没有构建步骤，但需要通过 HTTP 访问（ES Modules 不支持 `file://`）。

```bash
git clone https://github.com/anonyme321/graduation-trip-planner.git
cd graduation-trip-planner
python -m http.server 4176
```

打开 `http://127.0.0.1:4176`。也可以使用 VS Code Live Server、`npx serve` 等任意静态服务器。

---

## 接入自己的 Supabase

仓库里的 `js/config.js` 默认指向线上演示项目。部署自己的版本时：

1. 在 [supabase.com](https://supabase.com) 新建免费项目，区域建议 Singapore / Tokyo。
2. 打开 **SQL Editor**，粘贴 [`supabase/schema.sql`](supabase/schema.sql) 全部内容并执行。
3. 打开 **Authentication → Providers → Anonymous sign-ins**。
4. 打开 **Project Settings → API Keys**，复制 **Project URL** 和 **Publishable key**（旧版控制台叫 `anon public`）。
5. 修改 `js/config.js`：

```js
export const SUPABASE_URL = "https://<project-ref>.supabase.co";
export const SUPABASE_KEY = "<publishable-key>";
export const CLOUD_ENABLED = true;
```

注意事项：

- `publishable` / `anon` key 是给浏览器使用的公开密钥，受 RLS 保护，可以提交。
- **不要**把 `service_role` 或 `secret` key 写进前端。
- 免费项目 7 天无请求会休眠，首次访问可能需要等待几秒；前端会自动回退到本地模式。

---

## 部署

1. 推送到 `main` 分支。
2. 仓库 **Settings → Pages**。
3. Source 选择 **Deploy from a branch**。
4. 分支选择 `main`，目录选择 `/ (root)`。
5. 保存并等待 GitHub Pages 构建完成。

项目是纯静态的，更新 `main` 后会自动重新发布，不需要 Actions 或构建产物。

---

## 目录结构

```text
.
├── index.html                 # 页面骨架与图标 sprite
├── assets/
│   └── styles.css             # 全部样式与响应式
├── js/
│   ├── app.js                 # 视图渲染、交互、事件委托
│   ├── store.js               # 状态、计算、业务操作、示例数据
│   ├── cloud.js               # Supabase 适配层、匿名登录、实时订阅
│   ├── config.js              # Supabase URL / publishable key
│   ├── data.js                # 城市、景点、分类等静态数据
│   └── vendor/
│       └── supabase.js        # supabase-js UMD 构建
├── supabase/
│   └── schema.sql             # 表、RLS、RPC、Realtime 配置
└── README.md
```

---

## 数据模型

### 表

| 表 | 作用 |
| --- | --- |
| `trips` | 旅行主表：邀请码、组织者、名称、`data jsonb`、版本号 |
| `trip_members` | 成员关系：`trip_id`、`user_id`、角色（`organizer` / `member`） |

旅行内容都保存在 `trips.data` 中，包括：

`members`、`candidates`、`itinerary`、`expenses`、`activity`、`destinationMode`、`destinationStatus`、`destinationDecidedBy`、`itineraryConfirmed`、`settledKeys` 等。

### RPC

| 函数 | 作用 |
| --- | --- |
| `create_trip` | 创建旅行、写入组织者成员关系 |
| `join_trip` | 校验邀请码、合并成员 |
| `save_trip` | 乐观锁保存整份旅行文档 |
| `remove_trip_member` | 组织者移除成员 |
| `leave_trip` | 主动退出旅行 |

### 权限与同步

- RLS 只允许成员 `select` 自己加入的旅行。
- 写入通过 `security definer` 函数完成，避免前端绕过邀请码校验。
- `version` 用于乐观锁；多人同时保存时返回最新文档，前端提示并载入最新版本。
- Realtime 监听 `trips` 表的更新，把行程、投票和账目变化同步给成员。

---

## Roadmap

- [ ] 邮箱 / 手机号绑定登录，解决匿名身份换设备后无法找回的问题
- [ ] 服务端字段级权限：目的地确认、行程确认只允许组织者写入
- [ ] 邀请二维码、站内通知、未填偏好提醒
- [ ] 接入真实 LLM / POI / 天气 / 票价数据
- [ ] 多人同时编辑时的字段级合并，替代当前的冲突提示

---

## 说明

- 匿名身份绑定当前浏览器：清除站点数据或更换设备后，会变成新的匿名用户；已创建的旅行仍可通过邀请码以成员身份加入，但无法找回组织者身份。
- 当前 AI 行程是基于成员偏好、预算和城市素材的启发式生成，可替换为真实大模型；界面中已明确标为“草稿”。
- 示例城市、景点、价格和成员均为演示数据，不构成真实报价。
- 本项目为课程 / 作品集项目，暂未指定 License。

---

<div align="center">

如果这个项目对你有帮助，欢迎点一个 Star。

</div>
