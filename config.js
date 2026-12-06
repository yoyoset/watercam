/**
 * 全局配置层：集中管理应用信息、默认文案与外部接口配置
 */
export const APP_CONFIG = {
  appName: '印记相机 WaterCam',
  // 统一版本控制（每次发版须与 sw.js CACHE_NAME、CHANGELOG.md 及架构文档头保持一致）
  version: '2.1.0',
  engineSchemaVersion: 2,
  swCacheVersion: 'watercam-v61',
  docVersion: '2.1.0',

  // 定制模板需求提交接口（可对接 Cloudflare Workers / Formspree / 飞书 Webhook）
  // 留空时进入本地演示模式，提示用户复制内容或通过邮箱发送，不会假装提交成功
  requestEndpoint: '',
  // 精校工作台「替换到服务器」接口（可对接 Cloudflare Worker / GitHub API 自动覆盖 vault/*.enc）
  // 留空时直接生成并下载加密替换包 <hash>.enc，由用户部署覆盖
  publishVaultEndpoint: '',
  contactEmail: 'support@example.com',

  // 默认合规中性文案（所有字段均可在界面中自由修改）
  defaults: {
    tagText: '打卡',
    location: '北京市朝阳区建国门外大街1号',
    verifyText: '时间水印相机已记录 | 时间地点已同步',
    cornerTitle: '时间水印',
    cornerSub: '相机',
    cornerBadge: '真实记录',
    codePrefix: '防伪',
    remark: '现场巡检记录',
  },

  // 常用地点初始预设
  defaultPresets: [
    '北京市朝阳区建国门外大街1号',
    '上海市浦东新区陆家嘴环路1000号',
    '广东省深圳市南山区深南大道9988号',
  ],

  // 导出与统一标准画布设置（所有设备原图先统一居中裁剪到标准分辨率，再叠加水印）
  exportQuality: 0.92,
  standardShortSide: 768,
  standardLongSide: 1024,
  standardMaxLongSide: 1600,
  defaultAspectMode: 'standard_auto',
};
