# 更新日志 (Changelog)

> **当前版本**：`v2.1.1` · **引擎 Schema**：`v2` · **SW 缓存**：`watercam-v62` · **文档版本**：`v2.1.1`

## v2.1.1 (2026-12-19)

- **模板精校工作台 Inspector 模块化与交互重构**
  - 根治下拉切换、微调及重绘时 `<details>` 面板自动收缩、滚动条跳顶与丢焦点问题：将原 625 行内联 `renderInspectorUI()` 拆分为三层单向依赖模块——`calibrate_schema.js`（零 DOM 配置/枚举/默认样式/数值范围层）、`calibrate_controls.js`（全控件 `focusKey` 覆盖的原子控件层）与 `calibrate_inspector.js`（持久化折叠状态、规避浏览器异步 `toggle` 竞态、实时刷新摘要文案）。
  - 重组属性面板为 5 个清晰一级分组（1. 基础与显隐 / 2. 位置与尺寸 / 3. 专属结构与排版 / 4. 外观与特效 / 5. 主页交互暴露），并新增选中元素信息头、旋转箭头与子节分隔线；`dateDotStyle` 改为仅在 `bindField === 'date'` 时显现。
  - 方向键微调与画布拖拽松手改用 `syncNudgeInputs()` 原地更新数值并同步分组摘要，避免重建 DOM。
- **中文展示一致性与暗色表单样式修复**
  - 消除裸露的底层英文枚举 key：锚点/宽度模式摘要通过 `getOptionLabel()` 映射为中文（如 `左下角 · 宽:固定宽`），节点层级改为 `第 N 层`，`imageFitMode` 下拉文案补充中文说明，新增节点 Toast 使用 `TYPE_LABEL_ZH`（移除 `calibrate.js` 中的重复定义）。
  - `style.css` 将 `input[type="number"]` 与 `input[type="password"]` 纳入暗色表单规范并添加 `color-scheme: dark`；`calibrate.css` 统一控件圆角/内边距并启用 `tabular-nums` 等宽数字对齐。
- **版本与离线缓存同步**
  - 同步 `config.js`、`sw.js`（`watercam-v62`，补录新增 3 个模块共 20 项资产）、`ARCHITECTURE_CONSISTENCY.md`、`TEMPLATE_ENGINE_V2.md` 至 `v2.1.1`。
  - 已通过 `node --check`、SW 资产存在性检查、Node 行为回归测试及真实浏览器端到端验证（零 console 错误、所有资源 HTTP `200 OK`）。

## v2.1.0 (2026-12-06)

- **修复时间数字与文本线性渐变失效**
  - 修复 `engine_v2.js` 在 `ctx.translate` + `ctx.scale` 之前按世界坐标创建线性渐变，导致渐变区间与局部字形坐标错位、整段文字只显示首色标的问题；现统一在局部字形坐标系下构建线性渐变（兼容单行、多行、等宽防伪码与方点日期）。
- **全面修复数据溢出与跨端/跨模板不一致隐患**
  - **EXIF 缓冲区边界 (`exif.js`)**：严格归一化日期时间为恒定 20 字节 ASCII（`YYYY:MM:DD HH:MM:SS\0`），支持含秒时间，防止异常超长年份越界覆写 TIFF `ExifSubIFD` 结构。
  - **多行排版与防溢出 (`engine_v2.js` / `templates.js` / `app.js`)**：`canvasCapW` 扣除祖先左侧偏移防止放大后右侧溢出；`wrapText` 超出 `maxLines` 时输出 `warnings`；主页限制地点最大换行数；`getVisualCharUnits` / `sliceByVisualUnits` 升级为 `Intl.Segmenter` 字素簇计量，防止切碎组合 Emoji；为固定宽度卡片（`minimal_work`）开启 `clipChildren` 防溢框；`drawGuillochePattern` 增加 `u <= 0` 与迭代上限防死循环。
  - **数值范围与状态隔离 (`app.js` / `calibrate.js` / `presets_v2.js` / `index.html`)**：统一 `mainOpacity` 滑块下限为 `0.3`；主页滑块与精校台数字输入强制 clamp；切换模板前重置缺省样式字段与 `customToggles`、增加异步 Logo 加载代次校验；精校台导出 `defaults` 同步完整运行态参数。
  - **存储配额与显存防溢出 (`vault.js` / `app.js` / `calibrate.js` / `engine_v2.js`)**：`vault.js` 存储满时不再假装已缓存，而是如实降级并提示；`DISCLAIMER_KEY` 写入加异常捕获；精校台超大样张自动等比适配（≤2560px / 6.5MP）防移动端双 Canvas 白屏；资产缓存 Key 升级为头+中+尾采样并限制最大 64 条；字体预加载补齐 `remark` 与 `cornerTitle` 样本；导出文件名过滤非法字符。
- **建立统一版本控制体系**
  - 在 `config.js` 集中声明 `version`、`engineSchemaVersion`、`swCacheVersion`、`docVersion`，在主页与精校台 UI 自动展示版本号，并同步 `sw.js`（`watercam-v61`）与架构/规格文档版本。

## v2.0.0 (2026-12-06)

- **V2 声明式模板引擎与树形精校工作台上线** (`4611294`, `1da20c3`, `7149cca`)
  - 实现 `engine_v2.js` 三阶段确定性渲染流水线、`presets_v2.js` 无损 V1→V2 迁移器与树形 Inspector 精校工作台。
  - 修复移动端纯数字/黑体负 `actualBoundingBoxDescent` 导致的胶囊文字上偏、同步 8 组字体显式预加载，并完善 `ARCHITECTURE_CONSISTENCY.md`。

## 2026-12-05

- **防伪码生成简化与固定位置等宽对齐**
  - 去掉强制字符与数字数量约束，恢复为 14 位 `0-9` + `A-Z` 纯随机生成，保留固定单元格位置等宽绘制，确保总宽度恒定。
  - 升级 Service Worker 缓存版本至 `watercam-v54`。

- **时间胶囊固定宽度与窄时间居中**
  - 右侧时间槽以标准 `00:00` 宽度作为固定基准（`timeSlotW = Math.max(timeTextW, refTimeW)`），解决 `11:11` 等窄数字时间导致胶囊整体缩窄的问题。
  - 窄时间文本在固定时间槽内自动水平居中，左右留白对称，并与既有精校参数兼容。
  - 升级 Service Worker 缓存版本至 `watercam-v51`。

- **右下角防伪编码算法与等宽渲染重构** (`db15129`)
  - 编码字符集调整为全大写字母（`A-Z`）与数字（`0-9`），固定 14 位长度。
  - 每次生成强制包含 `1`、`I`、`J` 及至少 3~4 位数字，采用 Fisher-Yates 洗牌随机分布。
  - 引入 `Roboto Mono` 等宽字体并在 Canvas 渲染层增加固定单元格步进绘制（`drawMonospaceCode`），同时为 `#codeInput` / `#calCodeInput` 启用等宽字体，确保无论如何随机，所有字符占宽与整行视觉长度均绝对一致。
  - 升级 Service Worker 缓存版本至 `watercam-v50`。

## 2026-12-04

- **地点两行排版与视觉字符计量** (`942209f`)：按 2 ASCII = 1 中文全角单位计量地点长度，优化两行排版与左侧黄色竖条样式。
- **统一标准画布分辨率** (`fb3d994`)：上传照片统一经居中裁剪铺满标准分辨率后再叠加水印。
- **方点日期与缓存/发布工具** (`8a4b5fc`)：默认启用方点日期分隔符，新增清除本地缓存按钮与「替换到服务器」弹窗。
- **验证条与角标精细拆分控制** (`ab299d1`, `b880426`, `670ab71`, `cc0b910`)：支持验证条左/竖线/右独立调节，角标 3 层独立字宽比与透明度控制，徽章几何与亮度统一。
