/**
 * 模板精校工作台 V2 - Inspector 属性契约、默认样式与枚举配置层
 *
 * 单一职责：零 DOM 依赖，集中管理下拉枚举、默认值、数值范围与分组元信息，
 * 消除散落在渲染代码中的硬编码常量。
 */

export const TYPE_LABEL_ZH = Object.freeze({
  group: '容器',
  box: '底框',
  text: '文字',
  line: '线条',
  image: '图片',
});

export const DEFAULT_SECTION_OPEN = Object.freeze({
  basic: true,
  layout: true,
  content: true,
  appearance: true,
  expose: false,
});

export const CONTENT_SECTION_META = Object.freeze({
  group: { title: '容器排布', hint: '方向 / 间距 / 对齐' },
  box: { title: '容器排布与盒模型', hint: '间距 / 内边距 / 圆角' },
  text: { title: '内容与排版', hint: '绑定 / 字体 / 字号 / 字距' },
  line: { title: '线条几何', hint: '方向 / 粗细 / 修剪' },
  image: { title: '图片资源与适配', hint: '来源 / 缩放 / 互斥' },
  fallback: { title: '专属属性', hint: '' },
});

export const BOX4_SIDES = Object.freeze([
  ['top', '上'],
  ['right', '右'],
  ['bottom', '下'],
  ['left', '左'],
]);

export const SELECT_OPTIONS = Object.freeze({
  anchorPoint: [
    ['bottom-left', '左下角'],
    ['bottom-right', '右下角'],
    ['bottom-center', '底居中'],
    ['top-left', '左上角'],
    ['top-right', '右上角'],
    ['top-center', '顶居中'],
    ['center', '正居中'],
  ],
  widthMode: [
    ['auto', '自适应 (auto)'],
    ['fixed', '固定宽 (fixed)'],
    ['stretch', '交叉轴拉伸 (stretch)'],
    ['fill', '铺满容器宽 (fill)'],
    ['matchTarget', '对齐目标节点 (matchTarget)'],
    ['refSample', '按样本锁最小宽 (refSample)'],
    ['monospaceGrid', '等宽码栅格 (monospaceGrid)'],
  ],
  heightMode: [
    ['auto', '自适应 (auto)'],
    ['fixed', '固定高 (fixed)'],
    ['stretch', '交叉轴拉伸 (stretch)'],
    ['matchTarget', '对齐目标节点 (matchTarget)'],
  ],
  slotAlign: [
    ['left', '左'],
    ['center', '居中'],
    ['right', '右'],
  ],
  direction: [
    ['column-up', '自底向上 (column-up)'],
    ['column-down', '自顶向下 (column-down)'],
    ['row', '从左到右 (row)'],
    ['row-reverse', '从右到左 (row-reverse)'],
  ],
  alignItems: [
    ['left', '左 (left)'],
    ['center', '居中 (center)'],
    ['right', '右 (right)'],
    ['top', '顶 (top)'],
    ['bottom', '底 (bottom)'],
    ['baseline', '基线 (baseline)'],
    ['stretch', '拉伸 (stretch)'],
  ],
  bindField: [
    ['static', '静态文案 (static)'],
    ['time', '时间 (time)'],
    ['date', '日期 (date)'],
    ['weekday', '星期 (weekday)'],
    ['tagText', '标签词 (tagText)'],
    ['location', '地点 (location)'],
    ['remark', '备注 (remark)'],
    ['verifyText', '完整验证条'],
    ['verifyLeft', '验证条前半段'],
    ['verifyRight', '验证条后半段'],
    ['cornerTitle', '角标主标题'],
    ['cornerSub', '角标副标题'],
    ['cornerBadge', '角标徽章'],
    ['codePrefix', '编号前缀'],
    ['antiFakeCode', '14位防伪码'],
  ],
  dateDotStyle: [
    ['square', '方点 (square)'],
    ['round', '圆点 (round)'],
    ['hyphen', '短横 (-)'],
    ['slash', '斜杠 (/)'],
    ['cn', '中文年月日'],
  ],
  fontFamily: [
    ['misans', 'MiSans'],
    ['tag_heavy', '标签粗黑体'],
    ['time_num', '时间窄高数字体'],
    ['inter', 'Inter'],
    ['noto', 'Noto Sans'],
    ['roboto', 'Roboto'],
    ['roboto_mono', 'Roboto Mono'],
    ['system', '系统黑体'],
  ],
  lineOrientation: [
    ['vertical', '竖线'],
    ['horizontal', '横线'],
  ],
  imageSource: [
    ['upload', '上传图片'],
    ['builtinIcon', '内置矢量图标'],
  ],
  imageFitMode: [
    ['fitBox', '适应边框 (fitBox)'],
    ['fixedHeight', '固定高度 (fixedHeight)'],
    ['matchTargetWidth', '对齐目标宽 (matchTargetWidth)'],
  ],
  fillModeAll: [
    ['none', '无填充'],
    ['solid', '纯色'],
    ['linearGradient', '线性渐变'],
  ],
  fillModeSolidGrad: [
    ['solid', '纯色'],
    ['linearGradient', '线性渐变'],
  ],
  patternType: [
    ['none', '无'],
    ['guilloche', '钞票扭索纹 (guilloche)'],
  ],
});

export const NUM_RANGES = Object.freeze({
  nudge: { step: 0.5, min: -300, max: 300 },
  box4: { step: 0.5, min: -200, max: 200 },
  fixedSize: { step: 1, min: 0, max: 1200 },
  fallbackWidth: { step: 1, min: 0, max: 1000 },
  monoCellRatio: { step: 0.02, min: 0.45, max: 0.9 },
  gap: { step: 0.5, min: 0, max: 120 },
  radius: { step: 0.5, min: 0, max: 120 },
  fontSize: { step: 0.5, min: 8, max: 160 },
  fontWeight: { step: 100, min: 300, max: 900 },
  scaleX: { step: 0.01, min: 0.55, max: 1.4 },
  tracking: { step: 0.2, min: -8, max: 30 },
  maxVisualUnits: { step: 1, min: 4, max: 50 },
  lineStep: { step: 0.5, min: 12, max: 140 },
  lineThickness: { step: 0.5, min: 0.5, max: 30 },
  lineTrim: { step: 0.5, min: -80, max: 80 },
  imageMaxSize: { step: 2, min: 10, max: 600 },
  imageScale: { step: 0.02, min: 0.2, max: 2.5 },
  opacity: { step: 0.02, min: 0, max: 1 },
  brightness: { step: 0.05, min: 0.2, max: 2.0 },
  alpha: { step: 0.05, min: 0, max: 1 },
  borderWidth: { step: 0.2, min: 0.5, max: 20 },
  patternIntensity: { step: 0.05, min: 0, max: 1.5 },
  patternDensity: { step: 0.2, min: 2.5, max: 15 },
  strokeWidth: { step: 0.2, min: 0.5, max: 25 },
  shadowBlur: { step: 0.5, min: 0, max: 60 },
  shadowOffset: { step: 0.5, min: -50, max: 50 },
  gradientAngle: { step: 5, min: 0, max: 360 },
  gradientPos: { step: 0.05, min: 0, max: 1 },
});

export function getOptionLabel(optionList, value, fallback = '') {
  const hit = optionList?.find(([v]) => v === value);
  if (!hit) return fallback || String(value ?? '');
  return String(hit[1]).replace(/\s*\([^)]*\)\s*$/, '').trim();
}

export function createDefaultBox4() {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

export function createDefaultSizing() {
  return { widthMode: 'auto', heightMode: 'auto' };
}

export function createDefaultFill(nodeType) {
  if (nodeType === 'box') return { type: 'solid', color: '#0f172a', alpha: 0.68 };
  if (nodeType === 'line') return { type: 'solid', color: '#ffce1a', alpha: 1 };
  return { type: 'solid', color: '#ffffff', alpha: 1 };
}

export function createDefaultGradientStops(fillObj) {
  return [
    { pos: 0, color: fillObj.color || '#ffffff', alpha: fillObj.alpha ?? 1 },
    { pos: 1, color: '#0f172a', alpha: fillObj.alpha ?? 1 },
  ];
}

export function createDefaultBorder() {
  return { enabled: false, width: 2, color: '#ffffff', alpha: 0.62 };
}

export function createDefaultPattern() {
  return { type: 'none', intensity: 0.72, density: 5.4, lineWidth: 0.9, topGlowAlpha: 0.38 };
}

export function createDefaultStroke() {
  return { enabled: false, width: 6.8, color: '#ffffff', alpha: 1, join: 'round' };
}

export function createDefaultShadow(nodeType) {
  if (nodeType === 'box') {
    return { enabled: false, color: '#000000', alpha: 0.24, blur: 10, offsetX: 0, offsetY: 2.5 };
  }
  return { enabled: false, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 };
}
