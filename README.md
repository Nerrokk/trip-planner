<div align="center">

# 同行 · 毕业旅行拼团规划

**把散落的我们，拼成一段旅程。**

组队 · 定目的地 · 排行程 · 分摊费用

[![Live Demo](https://img.shields.io/badge/Live_Demo-Online-E4572E?style=flat-square)](https://anonyme321.github.io/graduation-trip-planner/)
[![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-ES_Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub_Pages-222?style=flat-square&logo=github)](https://pages.github.com)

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


</div>
