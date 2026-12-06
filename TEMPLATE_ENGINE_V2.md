# WaterCam 模板引擎与精校工作台 V2：模块化工程规格说明书

> **版本对齐**：应用 `v2.1.0` · 引擎 Schema `v2` · SW 缓存 `watercam-v61` · 文档 `v2.1.0`
> **文档定位**：本文件为 WaterCam V2 升级的**可执行工程规格书**，遵循「模块化分层 + 契约驱动 + 先本地像素回归验证再部署 Cloudflare」原则。
> **核心目标**：消除现有 `templates.js` / `calibrate.js` 的 90+ 扁平硬编码滑块，建立**「5 类标准元素 + 声明式场景树 + 三阶段确定性布局引擎 + 运行时绑定协议 + 树形 Inspector 精校台」**，实现对现有 `classic_checkin` / `minimal_work` 及线上 `vault/*.enc` 的 100% 兼容与自由扩展。

---

## 一、核心痛点与四大底层铁律

本项目历史实测踩过的 4 个排版坑，上升为 V2 引擎的一等公民不变量：

1. **【铁律 1：防文字宽度变化引发连锁抖动】**
   - `08:30` → `11:11` 或 14 位随机防伪码刷新时，绝不能导致胶囊缩水或相邻元素左右跳动。
   - **机制**：统一通过 `sizing.widthMode` 区分 `auto` / `refSample`（按样本串如 `"00:00"` 锁死最小槽宽并槽内居中）/ `monospaceGrid`（单字等宽栅格步进）/ `fixed` / `matchTarget` / `fill`。
2. **【铁律 2：自底向上生长与反向流式紧贴】**
   - 左下地址 1 行变 2 行时必须底部锚定、自底向上把胶囊和 Logo 往上推；右下角标必须右对齐自右向左紧贴。
   - **机制**：容器原生支持 `direction: 'column-up' | 'column-down' | 'row' | 'row-reverse'`。
3. **【铁律 3：布局推挤与纯视觉微调严格解耦】**
   - 精校对图时微调某个元素 `1.5px`，绝不能把父框和邻居全带歪。
   - **机制**：`margin` / `gap` / `padding` 参与布局占位（决定 `slotBox`）；`nudgeX` / `nudgeY` 仅在最终绘制阶段做平移（决定 `drawBox`），**绝不影响自身 `slotBox`、父框宽高与兄弟位置**。
4. **【铁律 4：跨元素尺寸联动与空内容自动折叠】**
   - 黄竖条随「地址 + 日期」自动拉伸；角标第 1 层 Logo 自动对齐第 2 层总宽；`tagText` 为空或 `verifyText` 无 `|` 时不残留空框或孤立竖线。
   - **机制**：支持 `stretch`、`matchTarget`（含 `fallback` 兜底值）与 `collapseWhenEmpty`。

---

## 二、模块化架构与文件职责边界

遵循高内聚、低耦合原则，明确每个模块的单一职责，避免把渲染算法、预设树、状态管理和 UI 搅在一起：

```text
watercam/
├── engine_v2.js          # 【新增】纯渲染与布局内核（零 DOM 依赖，可独立单测）
│                         #   - 节点默认工厂 (createNode)
│                         #   - 资产缓存与预解码 (AssetCache + preloadTemplateAssets)
│                         #   - 三阶段布局引擎 (Pass 1A 内在测量 / Pass 1B DAG 拓扑求解 / Pass 2 坐标绘制)
│                         #   - HitBox/SlotBox/DrawBox 采集器
│                         #   - 文本/方点日期/双遍描边/guilloche 底纹/内置矢量图标绘制原语
├── presets_v2.js         # 【新增】内置 V2 模板定义与 V1→V2 无损迁移器
│                         #   - buildClassicCheckinV2()  (1:1 像素级还原经典打卡风)
│                         #   - buildMinimalWorkV2()     (1:1 像素级还原极简外勤卡)
│                         #   - migrateV1ToV2(v1Tpl)     (兼容本地旧缓存、.json 与线上 vault/*.enc)
│                         #   - extractTemplateMeta(v2)  (扫描节点树自动推导主页字段、开关、maxLocationChars)
├── templates.js          # 【改造】模板仓库与统一门面
│                         #   - 兼容 schemaVersion: 1/2 读取与持久化
│                         #   - 统一封装 render(ctx, w, h, state) 路由到 engine_v2
│                         #   - 保持导出签名向后兼容 (getAllTemplates, saveCustomTemplate 等)
├── app.js                # 【改造】相机主页控制器
│                         #   - 根据 extractTemplateMeta 动态显隐输入项与开关
│                         #   - 将主页滑块/上传图片通过 runtimeState 注入 V2 渲染器
├── calibrate.html/css/js # 【重构】V2 模板精校工作台
│                         #   - 上方元素结构树 + 下方单元素 Inspector
│                         #   - 画布 Z-order 拾取、双线高亮框、Undo/Redo 快照栈
│                         #   - 修复旧版导入校验、硬编码替换 ID 等历史遗留问题
├── sw.js                 # 【同步】将 engine_v2.js、presets_v2.js 加入 ASSETS 并升级 CACHE_NAME
└── test_v2.html          # 【新增·仅本地】V1 vs V2 像素级回归对比与自动化断言页（上线前可留或加到 .gitignore）
```

---

## 三、V2 模板数据契约（Schema v2）

> **统一单位约定**：所有几何数值（宽高、字号、字距、圆角、边距、微调）均基于相对单位 `u = (Math.min(canvasW, canvasH) / 1000) * (runtimeState.scale || 1) * (template.globalScale || 1)`。

### 3.1 模板顶层结构 (`TemplateV2`)

```js
{
  schemaVersion: 2,
  id: 'classic_checkin',
  name: '经典打卡风',
  badge: '通用',              // '通用' | '精校' | '专属'
  scope: 'public',            // 'public' | 'custom' | 'vault'
  owner: '通用标准模板',
  description: '...',
  globalScale: 1.0,
  updatedAt: '2026-12-05T00:00:00.000Z',

  // 顶层资源池：图片节点通过 assetId 引用，避免复制节点导致体积翻倍、撑爆 localStorage
  assets: {
    // 'asset_logo_1': 'data:image/webp;base64,...'
  },

  // 主页初始默认值（与 V1 defaults 字段对齐）
  defaults: {
    tagText: '打卡',
    verifyText: '时间水印相机已记录 | 时间地点已同步',
    cornerTitle: '时间水印',
    cornerSub: '相机',
    cornerBadge: '真实记录',
    codePrefix: '防伪',
    scale: 1,
    logoScale: 1,
    cornerLogoScale: 1,
    fontWeight: 500,
    mainOpacity: 0.96,
    verifyOpacity: 0.52,
    cornerOpacity: 0.92,
    showPattern: true,
    patternOpacity: 0.72,
    showLogo: false,
    showVerify: true,
    showCorner: true,
  },

  // 顶层根节点列表（通常为画布锚定根栈，如「左下主水印栈」「右下角标三层栈」）
  roots: [ /* BaseNode[] */ ]
}
```

### 3.2 元素分类体系（5 大标准类）

| `type` | 中文名 | 可含 `children` | 典型用途 |
| :--- | :--- | :---: | :--- |
| `group` | 纯布局容器 | 是 | 左下主栈、右下三层栈、日期星期同行组、验证条行 |
| `box` | 视觉底框容器 | 是 | 时间胶囊（含扭索纹）、黄标签框、白底徽章、外勤深色卡 |
| `text` | 文本元素 | 否 | 打卡词、时间、多行地址、方点日期、星期、防伪码、验证文案 |
| `line` | 装饰线/分割条 | 否 | 地址左侧黄竖条、验证条中间竖线 `\|`、外勤卡横分割线 |
| `image` | 图片/矢量图标 | 否 | 顶部品牌 Logo、角标替换 Logo、内置盾牌矢量图标 |

> **嵌套深度约束**：编辑器限制容器最大嵌套深度为 **4 层**（根栈 → 行/胶囊 → 内嵌框 → 叶子），既覆盖全部水印场景，又防止右侧结构树缩进过深难以操作。

### 3.3 所有元素通用底座 (`BaseNode`)

统一收敛尺寸模型，**严禁在 `text` / `line` / `image` 上另造多套重复的宽高命名**。

```js
{
  id: 'node_xxx',                  // 模板内唯一 ID
  type: 'group' | 'box' | 'text' | 'line' | 'image',
  name: '时间数字',                 // 图层树显示名称
  visible: true,
  opacity: 1.0,                    // 0.00 ~ 1.00，容器作用于整个子树
  collapseWhenEmpty: true,         // true: 自身无内容或子节点全折叠时，不占位且不产生父容器 gap

  // 参照定位
  layoutMode: 'flow',              // 'flow' (父容器流式排布) | 'anchor' (画布锚点定位，用于 roots)
  anchor: {                        // 仅 layoutMode === 'anchor' 时生效
    refTarget: 'canvas',           // V2.0 仅支持 'canvas'（V2.1 扩展 'parent' | 'node:<id>'）
    point: 'bottom-left',          // 'bottom-left'|'bottom-right'|'bottom-center'|'top-left'|'top-center'|'top-right'|'center'
  },

  // 布局边距（参与流式推挤，不做外边距塌陷）
  margin: { top: 0, right: 0, bottom: 0, left: 0 },

  // 纯视觉微调（仅绘制时平移 drawBox，绝不改变 slotBox 与兄弟位置）
  nudgeX: 0,
  nudgeY: 0,

  // 统一尺寸契约（所有 5 类元素共用）
  sizing: {
    widthMode: 'auto',             // 'auto' | 'fixed' | 'stretch' | 'matchTarget' | 'fill' | 'refSample' | 'monospaceGrid'
    heightMode: 'auto',            // 'auto' | 'fixed' | 'stretch' | 'matchTarget'
    fixedWidth: 0,                 // widthMode === 'fixed' 时生效
    fixedHeight: 0,                // heightMode === 'fixed' 时生效
    matchTargetId: '',             // widthMode/heightMode === 'matchTarget' 时指向目标节点 ID
    matchScale: 1.0,               // 匹配倍率 (0.2 ~ 2.5)
    fallbackWidth: 138,            // 目标隐藏或宽为 0 时的兜底宽（如角标第 2 层隐藏时）
    fallbackHeight: 0,             // 目标隐藏或高为 0 时的兜底高
  },

  // 主页运行时绑定协议（解决 app.js 主页控件与节点静态属性的控制权冲突）
  // 键为节点属性路径，值为 { stateKey, mode: 'override' | 'multiply' }
  runtimeBindings: {
    // 示例：
    // visible: { stateKey: 'showVerify', mode: 'override' },
    // opacity: { stateKey: 'mainOpacity', mode: 'multiply' },
    // fontWeight: { stateKey: 'fontWeight', mode: 'override' },
    // imageSource: { stateKey: 'logoImage', mode: 'override' },
    // scale: { stateKey: 'logoScale', mode: 'multiply' },
    // patternEnabled: { stateKey: 'showPattern', mode: 'override' },
    // patternIntensity: { stateKey: 'patternOpacity', mode: 'override' },
  },

  // 可选：主页快捷显隐开关文案（若填写，主页自动生成开关）
  exposeToggle: '',
}
```

### 3.4 各元素专属属性

#### ① `group`（纯布局容器）
- `direction`: `'column-up' | 'column-down' | 'row' | 'row-reverse'`
- `gap`: `number`（`0 ~ 120`，仅在两个**未折叠**的相邻子节点之间插入）
- `alignItems`: 横向时 `'top' | 'center' | 'baseline' | 'bottom' | 'stretch'`；纵向时 `'left' | 'center' | 'right' | 'stretch'`
- `children`: `BaseNode[]`

#### ② `box`（视觉底框容器）
继承 `group` 的 `direction / gap / alignItems / children`，额外增加：
- `padding`: `{ top, right, bottom, left }`（`0 ~ 80`）
- `radius`: `number`（`0 ~ 100`，`999` 自动钳制为半圆胶囊；V2.1 再扩展四角独立圆角）
- `fill`: `{ type: 'none' | 'solid' | 'linearGradient', color: '#ffffff', alpha: 1, gradientAngle: 0, stops: [{ pos, color, alpha }] }`
- `border`: `{ enabled: false, width: 2, color: '#ffffff', alpha: 0.62 }`
- `pattern`: `{ type: 'none' | 'guilloche', intensity: 0.72, density: 5.4, lineWidth: 0.9, topGlowAlpha: 0.38 }`
  - > **保真要求**：`guilloche` 必须完整保留 [templates.js#L300-L389](file:///f:/my_ai/watercam/templates.js#L300-L389) 的 6 层钞票级复合绘制算法（底光渐变 + 左同心椭圆 + 中花结 + 全幅双曲交叉弧 + 顶部白光），仅将 `intensity`、`density`（对应 `spacing`）、`lineWidth`、`topGlowAlpha` 参数化，不破坏原版配色质感。
- `shadow`: `{ enabled: false, color: '#000000', alpha: 0.24, blur: 10, offsetX: 0, offsetY: 2.5 }`

#### ③ `text`（文本元素）
- **数据源**：
  - `bindField`: `'static' | 'time' | 'date' | 'weekday' | 'tagText' | 'location' | 'verifyText' | 'verifyLeft' | 'verifyRight' | 'cornerTitle' | 'cornerSub' | 'cornerBadge' | 'codePrefix' | 'antiFakeCode' | 'remark'`
  - `textValue`: 默认/静态文案；`prefix` / `suffix`: 前后缀（仅在主体非空时拼接）
  - **单字段兼容规则**：当 `bindField` 为 `'verifyLeft'` 或 `'verifyRight'` 时，引擎自动从 `runtimeState.verifyText` 按 `/^(.*?)\s*([|｜])\s*(.*)$/` 切分取值（无 `|` 时左侧取全文、右侧为空串），**保持主页只需填一个「验证文案」框且 100% 兼容旧版 `vault/*.enc`**。
- **字体与几何**：
  - `fontFamily`: `'misans' | 'tag_heavy' | 'time_num' | 'inter' | 'noto' | 'roboto' | 'roboto_mono' | 'system'`
  - `fontSize`: `8 ~ 160`、`fontWeight`: `300 ~ 900`
  - `scaleX`: `0.55 ~ 1.40`、`scaleY`: `0.70 ~ 1.30`（默认 `1`）、`tracking`: `-8.0 ~ +30.0`
  - `opticalVerticalCenter`: `boolean`（开启后通过 `actualBoundingBoxAscent/Descent` 计算垂直光学居中）
- **锁宽防抖**：
  - `refSampleText`: 字符串（当 `sizing.widthMode === 'refSample'` 时生效，如 `"00:00"`）
  - `monoCellRatio`: `0.45 ~ 0.90`（默认 `0.62`，当 `sizing.widthMode === 'monospaceGrid'` 时生效）
  - `slotAlign`: `'left' | 'center' | 'right'`
- **多行折行与格式化**：
  - `multiline`: `boolean`
  - `maxVisualUnitsPerLine`: `4 ~ 50`（如 `19`）
  - `maxLines`: `1 ~ 6`（如 `2`，自动推导主页输入总字数上限 `maxVisualUnitsPerLine * maxLines`）
  - `lineStep`: `12 ~ 140`（如 `51`）
  - `canvasRightMargin`: `number`（默认 `60`，多行折行像素上限取 `min(按 maxVisualUnitsPerLine 算出的像素宽, canvasWidth - nodeLeftX - canvasRightMargin * u)`，防止窄图/大缩放时文字戳出画布右边界）
  - `specialFormat`: `'none' | 'dotDate' | 'randomCode'`
  - `dateDotStyle`: `'square' | 'round' | 'hyphen' | 'slash' | 'cn'`、`dotSizeRatio`: `0.135`
  - `codeLength`: `14`
- **填充/描边/阴影**：
  - `fill`: `{ type: 'solid' | 'linearGradient', color: '#ffffff', alpha: 1, gradientAngle: 90, stops: [...] }`
  - `stroke`: `{ enabled: false, width: 6.8, color: '#ffffff', alpha: 1, join: 'round' }`（绘制顺序严格为：先 `scale(scaleX, scaleY)` → 先整行 `strokeText` → 再整行 `fillText`）
  - `shadow`: `{ enabled: false, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 }`

#### ④ `line`（装饰线 / 分割条）
- `orientation`: `'vertical' | 'horizontal'`
  - 主轴长度复用 `sizing.heightMode`（竖线）或 `sizing.widthMode`（横线），辅轴厚度由 `thickness` 控制。
- `thickness`: `0.5 ~ 30`
- `startTrim` / `endTrim`: `-80 ~ +80`（首尾修剪，如调整黄竖条顶部露头高度而不影响同行文字）
- `visibleOnlyWithBothSiblings`: `boolean`（为 `true` 时，仅当前后兄弟均未折叠时显示；专用于验证条中间竖线 `|`）
- `radius`: `0 ~ 20`
- `fill`: `{ type: 'solid' | 'linearGradient', color: '#ffce1a', alpha: 1, ... }`
- `shadow`: `{ enabled: false, color: '#000000', alpha: 0.35, blur: 4, offsetX: 0, offsetY: 0 }`

#### ⑤ `image`（图片 / 矢量图标）
- `sourceType`: `'upload' | 'builtinIcon'`
- `builtinIconName`: `'shield-check'`（V2.0 先实现当前实需的盾牌勾；V2.1 扩展其他图标）
- `assetId`: 指向顶层 `template.assets[assetId]`
- `fitMode`: `'fitBox' | 'fixedHeight' | 'matchTargetWidth'`
  - `fitBox`：在 `(maxW, maxH) * scale` 内等比缩放
  - `fixedHeight`：按 `sizing.fixedHeight * scale` 定高，宽按原图/图标比例自适应
  - `matchTargetWidth`：宽 = 目标节点宽（或 `sizing.fallbackWidth`）× `sizing.matchScale × scale`，高按原图比例自适应
- `maxW` / `maxH`: `10 ~ 600`、`scale`: `0.20 ~ 2.50`
- `tintColor` / `tintAlpha`: 内置矢量图标着色
- `exclusiveNodeId`: 可选互斥节点 ID（当本图片有效且显示时，自动令目标节点折叠隐藏，如角标 Logo 与角标文字互斥）
- `shadow`: `{ enabled: false, color: '#000000', alpha: 0.25, blur: 8, offsetX: 0, offsetY: 0 }`

---

## 四、确定性三阶段渲染引擎规范 (`engine_v2.js`)

为彻底消除跨子树引用顺序问题与循环依赖，引擎采用 **三阶段流水线**：

```text
renderSceneGraph(ctx, width, height, templateV2, runtimeState, options)
   │
   ├── 0. 预处理 (resolveEffectiveProps)
   │      - 合并 runtimeBindings（override / multiply）
   │      - 解析 exclusiveNodeId 互斥显隐
   │      - 解析文本内容（含 verifyText 按 '|' 切分、date 格式化、空内容判断）
   │
   ├── Pass 1A: 内在尺寸测量 (measureIntrinsic)
   │      - 自底向上测量所有非外部依赖节点，输出 { slotW, slotH, ascent, descent, baselineY, collapsed }
   │      - 文本基线模型：
   │          单行：ascent/descent 取实际测量或经验兜底，slotH = ascent + descent（或 fontSize）
   │          多行：slotH = ascent + (lines.length - 1) * lineStep + descent
   │      - 容器仅汇总未折叠 (collapsed === false) 的子节点；无外边距塌陷
   │
   ├── Pass 1B: 依赖求解 (resolveDependentSizes)
   │      - 收集所有 sizing 含 matchTarget / stretch / fill 的节点，构建依赖有向图
   │      - 拓扑排序求解（检测环路：若成环则断开并回退 fallbackWidth/auto，记录 warning）
   │      - matchTarget：读取目标节点 slotW/slotH（若目标 collapsed 或为 0，取 fallbackWidth/fallbackHeight）
   │      - stretch：沿交叉轴拉伸至父容器内容区宽/高（再叠加 line 的 startTrim/endTrim）
   │      - 尺寸变更的节点向上增量重算其祖先容器的 slotW/slotH
   │
   └── Pass 2: 坐标分配与绘制 (layoutAndPaint)
          - 自顶向下计算每个节点的布局槽 slotBox = { x, y, w, h }
          - 应用纯视觉偏移 drawBox = { x: slotBox.x + nudgeX*u, y: slotBox.y + nudgeY*u, w, h }
          - 按绘制顺序将 { nodeId, slotBox, drawBox, depth, isLeaf } 压入 hitList（供精校台拾取）
          - box 严格绘制顺序：
              ① save → 外阴影 + 圆角底色填充 → restore（避免阴影被 clip 裁掉）
              ② save → 圆角 clip → pattern(guilloche) + 顶部高光 → restore
              ③ save → 圆角边框描边 → restore
              ④ 递归绘制 children
```

### 异步资源缓存协议 (`AssetCache`)
- 模块内维护 `Map<string, HTMLImageElement>`（按 `assetId + dataUrl.length + prefix` 哈希索引）。
- 导出 `async preloadTemplateAssets(templateV2)`：在切换模板、导入 `.json`、解锁 `.enc` 时一次性预解码全部 `template.assets`。
- `renderSceneGraph` 保持 **100% 同步无闪烁**；若偶发未命中缓存，同步跳过并触发异步加载后回调重绘。
- 上传图片入口统一做客户端轻压缩（最大边 ≤ `1024px`，保留透明通道优先 `image/webp` / `image/png`），并监测 `localStorage` 写入异常给出清晰提示。

---

## 五、1:1 像素级还原校验清单 (`presets_v2.js`)

`buildClassicCheckinV2()` 与 `buildMinimalWorkV2()` 必须与原版 [templates.js](file:///f:/my_ai/watercam/templates.js) 做到像素级对齐，重点核对以下细节：

1. **经典打卡风 (`classic_checkin`)**：
   - 左下主栈：`anchor: bottom-left`，`margin: { left: 19.5, bottom: 25 }`，`direction: column-up`。
   - 底部验证条：`runtimeBindings.visible = showVerify`、`opacity = verifyOpacity`；中间竖线开启 `visibleOnlyWithBothSiblings: true`。
   - 地址黄条行：黄竖条 `heightMode: stretch`、`thickness: 7`、`startTrim / endTrim` 精确匹配原版 `barTopY = baseTopBaselineY - locFontSize * 0.86 - 8.5*u` 与 `barBottomY = cursorY`。
   - 时间胶囊：`heightMode: fixed(79.5)`、`pattern: guilloche`；内部黄框 `collapseWhenEmpty: true`；时间数字 `widthMode: refSample("00:00")`、`slotAlign: center`、双遍描边 `6.8u` 亮白圆角 + 蓝黑垂直渐变。
   - 右下角标三层栈：`anchor: bottom-right`，`direction: column-up`，`alignItems: right`；第 3 层防伪码 `widthMode: monospaceGrid`；第 2 层 `id: 'corner_row2'`；第 1 层 Logo `fitMode: matchTargetWidth` 指向 `corner_row2`（`fallbackWidth: 138`）且 `exclusiveNodeId: 'corner_title_text'`。
2. **极简外勤卡 (`minimal_work`)**：
   - 以前在 `calibrate.js` 被硬编码过滤，现在直接用 `[box]`（深色磨砂圆角卡）+ 顶部 `[group row]`（时间 + 蓝色竖分割线 + 标签/日期栈）+ 横分割 `[line]` + 多行地点 `[text]` + 备注 `[text]`（`collapseWhenEmpty: true`）+ 右下角 ID 编号还原，**天然支持精校台编辑**。
3. **V1 → V2 无损迁移器 (`migrateV1ToV2(v1Tpl)`)**：
   - 以 `buildClassicCheckinV2()`（或按 `baseTemplateId` 选 `buildMinimalWorkV2()`）为骨架，将 V1 的 `calibration` 90+ 扁平参数、`defaults`、`customLogoDataUrl` / `customCornerLogoDataUrl` 精确映射到对应 V2 节点属性与顶层 `assets` 资源池中。
   - 线上已部署的 `vault/*.enc` 解密后若无 `schemaVersion` 或为 `1`，自动经 `migrateV1ToV2` 转换，**对现有用户零破坏**。

---

## 六、精校工作台重构规范 (`calibrate.html` / `calibrate.css` / `calibrate.js`)

### 6.1 面板布局（上下两段式 Inspector）
- **顶栏**：基准模板选择（不再过滤 `minimal_work`）| 样张上传 | 对比模式（叠加/差值/仅渲染/仅样张）| **撤销 `Ctrl+Z` / 重做 `Ctrl+Shift+Z`**（40 步深拷贝快照栈）| 保存 / 导出 / 替换服务器。
- **右侧上半区（元素结构树，限高 ~220px 可滚动）**：
  - 展示完整节点树，支持折叠、`+ 新增元素`（5 类，限制最大嵌套 4 层）、复制、上移/下移、移入/移出容器、显隐 `[👁]`、删除。
- **右侧下半区（当前选中元素 Inspector）**：
  - 仅渲染当前选中节点的 3~4 张属性卡（基础与定位微调 / 尺寸与防抖槽 / 元素专属样式 / 绑定与开关）。
  - 下拉框选择 `matchTargetId` 时自动过滤掉自身、祖先与后代，从 UI 层杜绝成环。

### 6.2 画布交互与可视化反馈
- **Z-order 点击拾取**：将鼠标事件坐标经过 `zoom` / `panX` / `panY` 逆变换为 Canvas 原始像素坐标，逆序遍历 `hitList`（优先命中顶层叶子节点）；按住 `Alt` 点击可向上穿透选中父容器。
- **双线参考框**：选中元素时，画布用 **青色虚线框** 标出原始 `slotBox`，用 **青色实线框** 标出 `nudge` 偏移后的实际 `drawBox`，直观展示推挤槽与视觉偏移。

### 6.3 顺手清理的历史遗留债
1. **导入校验兼容 V2**：`calibrate.js` 导入 `.json` 时支持 `schemaVersion === 2 && Array.isArray(parsed.roots)` 以及 V1 `parsed.calibration`。
2. **清除硬编码替换 ID**：移除原 `calibrate.js` 第 1027 行硬编码 `'jinri_watermark'`，改用当前模板 ID（或由用户在弹窗中确认目标 ID）。
3. **统一 `maxLocationChars` 来源**：主页字数限制统一由 `extractTemplateMeta(tplV2).maxLocationChars` 推导，消除 `vault.js`（默认 19）与 `templates.js`（默认 38）两处硬编码不一致。

---

## 七、V2.0 范围边界（本次不做什么）

为保证首期高质量落地、避免范围蔓延，以下能力**明确延后至 V2.1**：
1. 不做 `anchor.refTarget = 'node:<id>'` 及 `out-top/bottom/left/right` 相对兄弟悬浮锚点（V2.0 仅支持画布锚点 + 容器流式排布）。
2. 不做自定义 `.woff/.ttf` 字体文件上传（需配合 `IndexedDB`，避免撑爆 `localStorage`）。
3. 不做额外 3 种防伪底纹（`waveGrid`/`diagonalStripe`/`dotMatrix`）与额外 3 种矢量图标（V2.0 先保质保量做好 `guilloche` 和 `shield-check`）。
4. 不做四角独立圆角、`italicAngle` 斜切、任意角度旋转及 `custom:<字段>` 动态表单。
5. 不在相机主页 (`index.html`) 暴露底层结构树编辑，保持主页极简傻瓜化出图体验。

---

## 八、分步实施与本地验证门禁（交给 Hydrogen 执行）

> **部署铁律**：所有开发与验证**仅在本地完成**，未通过第 4 步全部本地回归用例前，**严禁执行任何 Cloudflare 部署或覆盖线上 `vault/*.enc`**。

### Step 1：搭建内核与预设（`engine_v2.js` + `presets_v2.js`）
- 实现 5 类元素工厂、`AssetCache`、三阶段布局引擎（含环检测、空内容折叠、基线测量、双遍描边、`guilloche` 保真绘制）。
- 实现 `buildClassicCheckinV2()`、`buildMinimalWorkV2()`、`migrateV1ToV2()`、`extractTemplateMeta()`。

### Step 2：编写本地像素回归测试页 (`test_v2.html`) 并跑通首轮验证
- 在本地启动静态服务（如 `npx wrangler pages dev .` 或本地 HTTP 服务），打开 `test_v2.html`，自动并行渲染 V1 与 V2，输出像素差与关键包围盒误差报告，**全部 6 组用例必须通过**：
  1. `classic_checkin` 默认单行地址（与 V1 关键元素位置误差 ≤ `1px`）
  2. `classic_checkin` 超长双行地址（验证自底向上推挤胶囊+Logo、黄竖条自动拉长、右边界不溢出）
  3. `classic_checkin` 时间 `08:30` vs `11:11` 与随机 14 位防伪码刷新（验证胶囊宽与「防伪」二字 0 像素抖动）
  4. `classic_checkin` 边界空态：清空 `tagText`（黄框折叠且间距归零）、`verifyText` 去掉 `|`（中间竖线自动隐藏）、隐藏角标第 2 层（第 1 层 Logo 使用兜底宽不消失）
  5. `classic_checkin` 上传自定义顶部 Logo & 角标 Logo（验证 `exclusiveNodeId` 互斥隐藏角标文字）
  6. `minimal_work` 含备注与无备注两种状态对比 V1

### Step 3：接入模板门面、主页与 PWA 缓存（`templates.js` + `app.js` + `sw.js`）
- `templates.js` 无缝支持 V1/V2 读取、`migrateV1ToV2` 自动升级、V2 保存与导出。
- `app.js` 根据 `extractTemplateMeta` 动态联动输入框、开关、字数限制与运行时滑块绑定。
- 更新 `sw.js` 的 `ASSETS`（加入 `engine_v2.js`、`presets_v2.js`）并递增 `CACHE_NAME`。

### Step 4：重构精校工作台（`calibrate.html` / `calibrate.css` / `calibrate.js`）并做本地全流程验收
- 实现两段式 Inspector、元素树增删改排序、画布 Z-order 拾取（含缩放平移逆变换）、虚实双线参考框、Undo/Redo 栈。
- **本地全流程实测清单**：
  - [ ] 精校台可同时编辑 `classic_checkin` 与 `minimal_work`
  - [ ] 在元素树新增一个文本/底框节点 → 调 `margin` 与 `nudge` 互不干扰 → `Ctrl+Z` 撤销正常
  - [ ] 保存为本地自定义模板 → 返回主页选用 → 拍照/演示底图出图正常、刷新页面持久化无报错
  - [ ] 导入旧版 V1 `.json` 与解锁旧版 `vault/*.enc` 均能无损迁移渲染
  - [ ] 导出 V2 `.json` 与加密 `.enc` 包并重新导入验证闭环
  - [ ] 浏览器控制台零报错、无 `localStorage` 溢出

### Step 5：本地全绿后，由用户确认再部署 Cloudflare
- 汇报本地回归测试数据与变更文件清单，经用户明确确认后，再执行 `git` 提交与 Cloudflare 部署。
