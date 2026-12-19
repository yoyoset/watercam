# WaterCam 系统架构与渲染一致性规范

> **版本对齐**：应用 `v2.1.1` · 引擎 Schema `v2` · SW 缓存 `watercam-v62` · 文档 `v2.1.1`（与 `config.js`、`sw.js`、`CHANGELOG.md` 严格一致）
> **文档定位**：本文档梳理 WaterCam 全链路架构（精校台 ↔ 相机主页预览 ↔ 高清导出 ↔ 移动端直接拍照 ↔ 模板持久化与 PWA 部署），并沉淀「**精校所见 = 主页预览 = 手机实拍导出**」的硬性一致性规范与排查清单。
> **关联规格**：V2 场景树 Schema 与三阶段布局算法详见 [TEMPLATE_ENGINE_V2.md](./TEMPLATE_ENGINE_V2.md)。

---

## 一、系统总体架构

WaterCam 是纯前端零后端的图片水印应用，核心设计原则是 **单一确定性渲染内核 (`engine_v2.js`)** 驱动全部渲染出口：

```mermaid
flowchart TB
  subgraph Sources["模板与资产来源"]
    S1["内置预设<br/>presets_v2.js"]
    S2["本地精校缓存<br/>localStorage"]
    S3["本地文件导入<br/>.watercam.json"]
    S4["口令加密模板<br/>vault/*.enc + vault.js"]
  end

  Facade["模板门面与迁移层<br/>templates.js<br/>(V1→V2 无损迁移 / wrapTemplateV2)"]

  subgraph Core["单一纯渲染内核（零 DOM 依赖）"]
    Engine["engine_v2.js<br/>Stage 0 运行态合并 → Pass 1A 测量 → Pass 1B DAG/拉伸 → Pass 2 绘制"]
    Assets["AssetCache<br/>异步图片预解码缓存"]
  end

  subgraph Clients["两大业务入口"]
    Cal["模板精校工作台<br/>calibrate.html / calibrate.js"]
    App["相机主页<br/>index.html / app.js"]
  end

  subgraph Outputs["最终输出与运行环境"]
    Out1["精校叠加画布<br/>watermarkLayer → calCanvas"]
    Out2["主页实时预览<br/>previewCanvas"]
    Out3["高清 JPEG + EXIF 导出<br/>exportCanvas + exif.js"]
    SW["PWA 离线缓存<br/>sw.js (Network-First)"]
  end

  S1 & S2 & S3 & S4 --> Facade
  Facade --> Cal
  Facade --> App
  Cal --> Engine
  App --> Engine
  Engine <--> Assets
  Cal --> Out1
  App --> Out2
  App --> Out3
  SW -.管理静态资源版本.-> Cal & App
```

### 核心模块职责边界

| 模块 | 职责 | 严禁越界 |
| :--- | :--- | :--- |
| `engine_v2.js` | 纯 Canvas 2D 布局与绘制内核、资产预解码缓存、HitBox 采集 | 零 DOM 依赖、不读 `localStorage`、不耦合页面状态 |
| `presets_v2.js` | 内置 V2 模板定义、V1→V2 无损迁移器、`extractTemplateMeta` | 不直接操作 Canvas 或 DOM |
| `templates.js` | 模板仓库统一门面、V1/V2 兼容读写、封装 `tpl.render()` | 不写具体绘制算法 |
| `vault.js` | PBKDF2-SHA256 + AES-256-GCM 模板加解密与口令缓存 | 不关心模板 Schema 内部结构 |
| `calibrate.js` | 树形结构编辑、样张叠加对比、画布拖拽微调、导入/导出/保存 | 与主页共用同一 `engine_v2`、字体加载策略必须对齐 |
| `calibrate_inspector.js` | 单元素 Inspector 5 分组编排、折叠状态持久化、滚动/焦点保护、实时摘要刷新 | 单向依赖 `calibrate_controls.js` 与 `calibrate_schema.js` |
| `calibrate_controls.js` | Inspector 原子表单控件工厂（统一 `focusKey` 与 focus→input 单次 Undo） | 不直接读取全局 `calState` |
| `calibrate_schema.js` | Inspector 属性枚举、默认样式工厂、数值范围与中英文映射表 | 零 DOM 依赖 |
| `app.js` | 选图/拍照、统一标准画幅裁切、表单/滑块运行态管理、导出 + EXIF | 不绕过 `tpl.render()` 自行拼装水印 |
| `sw.js` | PWA 静态资源缓存（Network-First，离线回退缓存） | `ASSETS` 中严禁出现未部署的 404 路径 |

---

## 二、全链路数据流与状态分层

保证一致性的前提，是清晰区分 **4 层状态** 的来源与覆盖优先级：

```text
[1] 模板静态定义 (templateV2.roots / globalScale / assets)
      ↓ 合并默认值 (applyTemplate / loadBaseTemplate)
[2] 模板默认运行态 (templateV2.defaults)
      ↓ 叠加用户交互或本地缓存 (app.js state / calibrate.js renderState)
[3] 实时运行态 (runtimeState: 文本、时间、开关、滑块、临时上传图片)
      ↓ Stage 0: runtimeBindings 注入 (override / multiply)
[4] 节点有效属性 (eff) → 渲染输出
```

### 1. 相对单位换算公式（全端唯一）
所有几何数值（字号、宽高、间距、圆角、边距、`nudgeX/Y`）统一按画布短边缩放：

$$u = \frac{\min(\text{canvasW}, \text{canvasH})}{1000} \times (\text{runtimeState.scale} \parallel 1) \times (\text{templateV2.globalScale} \parallel 1)$$

- **主页 (`app.js`)**：默认 `standard_auto` 将照片居中裁切至 `768×1024`（竖/方图）或 `1024×768`（横图），此时基础 `u = 0.768`。
- **精校台 (`calibrate.js`)**：直接使用样张原图尺寸（默认演示底图 `1080×1440`，`u = 1.08`）。只要宽高比一致（如均为 3:4），按 `u` 缩放后几何比例完全一致。

### 2. 图片资产双源回退协议
`image` 节点解析顺序（`engine_v2.js`）：
1. 优先取 `runtimeState` 注入的临时上传图（`eff._runtimeImage`，如主页临时上传的 `logoImage` / `cornerLogoImage`）；
2. 若为空，则回退取模板内嵌资产池 `templateV2.assets[eff.assetId]`；
3. 若仍为空且 `collapseWhenEmpty: true`，则节点折叠不占位（且不触发 `exclusiveNodeId` 互斥隐藏）。

---

## 三、跨端/跨页面渲染一致性 7 大铁律

以下 7 条均来自真实排坑实测，后续任何重构或新增功能必须严格遵守：

### 铁律 1：Canvas 字体必须显式 `document.fonts.load()`，严禁仅依赖 `document.fonts.ready`
- **根因**：`@font-face` 自定义字体（`WaterCamNum`、`WaterCamTag`）与按 `unicode-range` 分片的 CDN 字体（`MiSans`、`Inter`、`Noto Sans`、`Roboto`、`Roboto Mono`），若未在 DOM 中直接渲染对应字符，浏览器不会触发下载，`document.fonts.ready` 会立即 resolve，导致 Canvas 静默回退到系统字体。
- **硬约束**：
  - `app.js`（`ensureWatermarkFontsLoaded`）与 `calibrate.js`（`ensureCalFontsLoaded`）必须保持**完全一致的 8 组字体加载列表**。
  - 以下 5 个时机必须触发字体加载并在完成后重绘：
    1. 页面首次初始化（`init`）；
    2. 切换/导入模板（`applyTemplate` / `loadBaseTemplate`）；
    3. **手机直接拍照 / 从相册选图返回**（`onPhotoChange`——切出系统相机 App 后移动端可能回收字体缓存）；
    4. 用户编辑文本内容（触发新的 `MiSans` 中文分片下载）；
    5. 导出高清图片前（`exportWatermarkedImage` 必须 `await Promise.all([ensureWatermarkFontsLoaded(), preloadTemplateAssets(tpl)])`）。

### 铁律 2：跨浏览器文本度量允许 `actualBoundingBoxDescent <= 0`
- **根因**：在移动端（iOS Safari / WebKit / 部分 Android 浏览器）测量纯数字（`17:49`）或紧凑黑体字（`打卡`）时，字形底边可能略高于 `alphabetic` 基线，`actualBoundingBoxDescent` 返回微小负数（如 `-1.5`）。若用 `rawDesc >= 0` 判断，会错误回退成 `+fontSize * 0.16`，凭空多出底部空白，导致居中文本（尤其时间胶囊内部）整体往上偏移 4~5px。
- **硬约束**（`engine_v2.js`）：
  - 仅在 `typeof rawDesc !== 'number' || Number.isNaN(rawDesc)`（浏览器不支持该指标）时才回退 `fontSize * 0.16`；
  - 真实墨迹高度按 `Math.max(1, ascent + descent)` 计算，确保桌面端与移动端居中对齐误差为 `0.00px`。

### 铁律 3：`nudgeX / nudgeY` 语义锁定——仅作用于当前节点，不向下累加
- **现状与兼容约束**：`engine_v2.js` 的 `paintNode` 中，`nudgeX/nudgeY` 仅平移当前节点的 `drawBox`，不向下传递给子孙节点。所有已精校并落盘的 V2 模板（含个人 `.watercam.json` 与线上 `vault/*.enc`）均基于此语义独立校准了父容器与子元素（例如 `time_capsule` 与内部的 `tag_box` / `tag_text` / `time_text` 各自带有精确的 `nudgeY`）。
- **硬约束**：**严禁修改 `paintNode` 让容器 `nudge` 向下累加**，否则会破坏所有存量 V2 模板的对齐。未来若需「父子整体平移」，只能在精校台 UI 层提供「同步修改子树偏移」的编辑动作，而不能改变引擎渲染语义。

### 铁律 4：`runtimeBindings` 优先级与 `defaults` 同步边界
- **机制**：节点声明 `runtimeBindings`（`mode: 'override'`）时，运行态字段（如 `mainOpacity`、`verifyOpacity`、`cornerOpacity`、`fontWeight`、`patternOpacity`、`showVerify`、`showCorner`、`showLogo`）会直接覆盖节点静态属性。
- **硬约束**：
  - 在精校台修改受绑定控制的节点属性前，需留意顶部的「受主页运行态绑定控制」提示条；若希望该属性完全静态固化在模板中不受主页滑块影响，应点击「解除绑定」。
  - `app.js` 在页面刷新初始化时，对 `scope === 'custom'` 与 `scope === 'vault'` 模板均须执行 `applyTemplate()`，确保 `defaults` 与内嵌资产正确同步。

### 铁律 5：图片资产清理与 UI 状态双向一致
- **硬约束**：
  - 精校台点击清除顶部 Logo 或角标 Logo 时，**必须同步清理三处**：`calState.renderState` 运行态图像、`node.assetId`、`calState.templateV2.assets[assetId]`，并纳入 Undo 快照，防止回主页后资产幽灵重现。
  - 主页 `updateFieldVisibility()` 必须同时检测运行态上传图（`state.logoImage` / `state.cornerLogoImage`）与 V2 模板内嵌资产（`tpl.assets`），保证 Logo 缩放滑块显隐与角标标题禁用状态准确。

### 铁律 6：精校对比视图与真实出图的视觉差异认知
- **叠加透明度**：精校台默认 `compareMode = 'overlay'`、`overlayAlpha = 0.75`，水印层在离屏 `watermarkLayer` 绘制后再以 75% 透明度叠到底图上，仅用于对准位置。**验收真实颜色、亮度与透明度时，务必切换到「仅看渲染」或将叠加透明度拉至 `100%`**。
- **画幅比例**：主页默认裁切为 3:4（`768×1024`）或 4:3（`1024×768`）。若精校样张为 9:16 等非 3:4 比例，需注意宽屏/窄屏下多行地址的右边界折行（`canvasCapW`）可能存在差异。

### 铁律 7：PWA Service Worker、版本控制与线上部署一致性
- **硬约束**：
  - **四端版本单一事实源**：每次功能迭代或修复发版，必须同步更新 4 处版本号并保持一致：
    1. `config.js`：`APP_CONFIG.version`、`swCacheVersion`、`docVersion`（UI 页脚/顶栏自动读取展示）；
    2. `sw.js`：`CACHE_NAME` 必须递增，确保手机端 PWA 主动淘汰旧缓存；
    3. `CHANGELOG.md`：按语义化版本（SemVer）追加变更记录；
    4. `ARCHITECTURE_CONSISTENCY.md` / `TEMPLATE_ENGINE_V2.md`：同步顶部版本元信息。
  - `sw.js` 的 `ASSETS` 数组中每一项必须真实存在于部署产物中，严禁出现 404 路径导致 `cache.addAll()` 失败、整站 SW 更新卡死。
  - 本项目托管于 Cloudflare Pages（项目名 `watercam`，非 Git 自动构建），上线命令为：
    ```bash
    npx wrangler pages deploy . --project-name=watercam --branch=main --commit-dirty=true
    ```

### 铁律 8：数据边界与防溢出硬约束（v2.1.0 新增）
- **文本渐变坐标系**：凡经过 `ctx.translate` + `ctx.scale` 的文本绘制原语，线性渐变必须在变换后的**局部字形包围盒**（`y ∈ [-ascent/scaleY, descent/scaleY]`）内创建，严禁按世界坐标创建渐变。
- **二进制与画布边界**：`exif.js` 写入固定槽位前必须正则归一化为恒定 20 字节；精校台加载超高像素样张必须按 `≤2560px / 6.5MP` 等比适配（保持 `u = min(w,h)/1000` 比例等价）；多行文本 `canvasCapW` 必须扣除祖先左侧偏移；`localStorage` 写入失败不得向用户谎报成功。

---

## 四、改版 / 发版前一致性自检清单

在修改渲染引擎、精校台或主页逻辑后，部署前按序核对以下 6 项：

- [ ] **语法校验**：`node --check engine_v2.js calibrate.js app.js templates.js presets_v2.js sw.js` 全部退出码为 `0`。
- [ ] **负 `descent` 回归测试**：用 Node 模拟 `actualBoundingBoxDescent = 0` 与 `-1.5` 渲染同一模板，确认时间胶囊内 `tag_box` / `tag_text` / `time_text` 相对胶囊中心的偏移量完全一致。
- [ ] **存量模板兼容性**：确认未破坏已有 `.watercam.json` 与 `vault/*.enc` 的 `nudge`、资产引用与 V1 迁移结果。
- [ ] **字体双端一致性**：确认 `calibrate.js` 与 `app.js` 的 `document.fonts.load()` 清单同步，手机直接拍照返回后文字字体与位置不跳变。
- [ ] **SW 缓存一致性**：`sw.js` 的 `CACHE_NAME` 已递增，且 `ASSETS` 中无悬空/404 文件。
- [ ] **Git 提交纪律**：仅按具体修改文件路径 `git add <files>` 提交，不混入工作区临时测试文件或未完成草稿；部署后用手机刷新验证实拍出图。
