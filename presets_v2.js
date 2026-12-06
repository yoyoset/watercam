/**
 * WaterCam V2 内置预设模板与 V1 -> V2 无损迁移器
 */
import { createNode, deepClone } from './engine_v2.js';

export function buildClassicCheckinV2() {
  return {
    schemaVersion: 2,
    id: 'classic_checkin',
    name: '经典打卡风',
    badge: '通用',
    scope: 'public',
    owner: '通用标准模板',
    description: '黄标蓝字时间胶囊 + 黄色竖线地址日期，纯净无第三方 Logo，支持自由上传自有图标',
    globalScale: 1.0,
    updatedAt: '2026-12-06T00:00:00.000Z',
    assets: {},
    defaults: {
      tagText: '打卡',
      verifyText: '时间水印相机已记录 | 时间地点已同步',
      cornerTitle: '时间水印',
      cornerSub: '相机',
      cornerBadge: '真实记录',
      codePrefix: '防伪',
      logoPreset: '',
      cornerLogoPreset: '',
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
    roots: [
      // 1. 左下角主水印栈（自底向上）
      createNode('group', {
        id: 'left_main_stack',
        name: '左下主水印栈',
        layoutMode: 'anchor',
        anchor: { refTarget: 'canvas', point: 'bottom-left' },
        margin: { top: 0, right: 0, bottom: 25, left: 19.5 },
        direction: 'column-up',
        gap: 0,
        alignItems: 'left',
        children: [
          // 1.1 底部验证条
          createNode('group', {
            id: 'verify_row',
            name: '底部验证条',
            direction: 'row',
            gap: 0,
            alignItems: 'center',
            sizing: { heightMode: 'fixed', fixedHeight: 36 },
            margin: { top: 20, right: 0, bottom: 0, left: 0 },
            nudgeY: 2,
            runtimeBindings: {
              visible: { stateKey: 'showVerify', mode: 'override' },
              opacity: { stateKey: 'verifyOpacity', mode: 'override', min: 0.15, max: 1 },
            },
            exposeToggle: '显示底部防伪验证条',
            children: [
              createNode('image', {
                id: 'verify_shield_icon',
                name: '验证盾牌图标',
                sourceType: 'builtinIcon',
                builtinIconName: 'shield-check',
                maxW: 31,
                maxH: 31,
                scale: 1,
                tintColor: '#ffffff',
                tintAlpha: 1,
                margin: { top: 0, right: 7, bottom: 0, left: 0 },
                shadow: { enabled: true, color: '#000000', alpha: 0.35, blur: 5, offsetX: 0, offsetY: 1 },
              }),
              createNode('text', {
                id: 'verify_left_text',
                name: '验证左侧文案',
                bindField: 'verifyLeft',
                textValue: '时间水印相机已记录',
                fontFamily: 'misans',
                fontSize: 30.5,
                fontWeight: 400,
                scaleX: 0.95,
                tracking: 0,
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.35, blur: 5, offsetX: 0, offsetY: 1 },
              }),
              createNode('line', {
                id: 'verify_pipe_line',
                name: '验证分隔竖线',
                orientation: 'vertical',
                thickness: 2,
                sizing: { heightMode: 'fixed', fixedHeight: 24 },
                visibleOnlyWithBothSiblings: true,
                margin: { top: 0, right: 8, bottom: 0, left: 8 },
                fill: { type: 'solid', color: '#ffffff', alpha: 0.9 },
                shadow: { enabled: true, color: '#000000', alpha: 0.35, blur: 5, offsetX: 0, offsetY: 1 },
              }),
              createNode('text', {
                id: 'verify_right_text',
                name: '验证右侧文案',
                bindField: 'verifyRight',
                textValue: '时间地点已同步',
                fontFamily: 'misans',
                fontSize: 30.5,
                fontWeight: 400,
                scaleX: 0.95,
                tracking: 0,
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.35, blur: 5, offsetX: 0, offsetY: 1 },
              }),
            ],
          }),

          // 1.2 中间地址 + 日期星期 + 黄竖条
          createNode('group', {
            id: 'addr_block',
            name: '地址日期区块',
            direction: 'row',
            gap: 0,
            alignItems: 'stretch',
            runtimeBindings: {
              opacity: { stateKey: 'mainOpacity', mode: 'override', min: 0.3, max: 1 },
            },
            children: [
              createNode('line', {
                id: 'addr_yellow_bar',
                name: '左侧黄竖条',
                orientation: 'vertical',
                thickness: 7,
                startTrim: 0,
                endTrim: 0,
                sizing: { heightMode: 'stretch' },
                fill: { type: 'solid', color: '#ffce1a', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.35, blur: 4, offsetX: 0, offsetY: 0 },
              }),
              createNode('group', {
                id: 'addr_texts_col',
                name: '地址与日期列',
                direction: 'column-down',
                gap: 23.5,
                alignItems: 'left',
                margin: { top: 7.5, right: 0, bottom: 9, left: 24 },
                children: [
                  createNode('text', {
                    id: 'location_text',
                    name: '多行地址文本',
                    bindField: 'location',
                    textValue: '北京市朝阳区建国门外大街1号',
                    fontFamily: 'misans',
                    fontSize: 40.5,
                    fontWeight: 500,
                    scaleX: 0.95,
                    tracking: 0,
                    multiline: true,
                    maxVisualUnitsPerLine: 19,
                    maxLines: 2,
                    lineStep: 51,
                    canvasRightMargin: 60,
                    runtimeBindings: {
                      fontWeight: { stateKey: 'fontWeight', mode: 'override' },
                    },
                    fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                    shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 },
                  }),
                  createNode('group', {
                    id: 'date_weekday_row',
                    name: '日期与星期行',
                    direction: 'row',
                    gap: 10,
                    alignItems: 'baseline',
                    children: [
                      createNode('text', {
                        id: 'date_text',
                        name: '方点日期',
                        bindField: 'date',
                        specialFormat: 'dotDate',
                        dateDotStyle: 'square',
                        dotSizeRatio: 0.135,
                        fontFamily: 'inter',
                        fontSize: 40.5,
                        fontWeight: 500,
                        scaleX: 0.95,
                        tracking: 0,
                        runtimeBindings: {
                          fontWeight: { stateKey: 'fontWeight', mode: 'override' },
                        },
                        fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                        shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 },
                      }),
                      createNode('text', {
                        id: 'weekday_text',
                        name: '星期文本',
                        bindField: 'weekday',
                        fontFamily: 'inter',
                        fontSize: 40.5,
                        fontWeight: 500,
                        scaleX: 0.95,
                        tracking: 0,
                        runtimeBindings: {
                          fontWeight: { stateKey: 'fontWeight', mode: 'override' },
                        },
                        fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                        shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 8, offsetX: 0, offsetY: 2 },
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),

          // 1.3 顶部打卡时间胶囊
          createNode('box', {
            id: 'time_capsule',
            name: '打卡时间胶囊',
            direction: 'row',
            gap: 19,
            alignItems: 'center',
            sizing: { heightMode: 'fixed', fixedHeight: 79.5 },
            padding: { top: 0, right: 15, bottom: 0, left: 10 },
            margin: { top: 0, right: 0, bottom: 23.5, left: 0 },
            radius: 13,
            fill: {
              type: 'linearGradient',
              gradientAngle: 0,
              stops: [
                { pos: 0, color: '#ffffff', alpha: 0.64 },
                { pos: 0.45, color: '#e8e2ec', alpha: 0.36 },
                { pos: 0.78, color: '#e4f0fc', alpha: 0.50 },
                { pos: 1, color: '#f2f8ff', alpha: 0.72 },
              ],
            },
            border: { enabled: true, width: 2.4, color: '#ffffff', alpha: 0.62 },
            pattern: { type: 'guilloche', intensity: 0.72, density: 5.4, lineWidth: 0.9, topGlowAlpha: 0.38 },
            shadow: { enabled: true, color: '#000000', alpha: 0.24, blur: 10, offsetX: 0, offsetY: 2.5 },
            runtimeBindings: {
              'pattern.intensity': { stateKey: 'patternOpacity', mode: 'override' },
            },
            children: [
              createNode('box', {
                id: 'tag_box',
                name: '黄色打卡标签框',
                direction: 'row',
                gap: 0,
                alignItems: 'center',
                sizing: { heightMode: 'fixed', fixedHeight: 61.5 },
                padding: { top: 0, right: 7.5, bottom: 0, left: 7.5 },
                radius: 3.5,
                collapseWhenEmpty: true,
                fill: { type: 'solid', color: '#fdc336', alpha: 1 },
                border: { enabled: false },
                shadow: { enabled: false },
                children: [
                  createNode('text', {
                    id: 'tag_text',
                    name: '标签文字',
                    bindField: 'tagText',
                    textValue: '打卡',
                    fontFamily: 'tag_heavy',
                    fontSize: 40.5,
                    fontWeight: 900,
                    scaleX: 1,
                    tracking: 0,
                    opticalVerticalCenter: true,
                    fill: { type: 'solid', color: '#0f172a', alpha: 1 },
                  }),
                ],
              }),
              createNode('text', {
                id: 'time_text',
                name: '时间数字',
                bindField: 'time',
                textValue: '09:00',
                fontFamily: 'time_num',
                fontSize: 55.5,
                fontWeight: 600,
                scaleX: 0.96,
                tracking: 2.0,
                opticalVerticalCenter: true,
                sizing: { widthMode: 'refSample' },
                refSampleText: '00:00',
                slotAlign: 'center',
                stroke: { enabled: true, width: 6.8, color: '#ffffff', alpha: 1, join: 'round' },
                fill: {
                  type: 'linearGradient',
                  gradientAngle: 90,
                  stops: [
                    { pos: 0, color: '#1875f2', alpha: 1 },
                    { pos: 0.52, color: '#0a3a82', alpha: 1 },
                    { pos: 1, color: '#020a18', alpha: 1 },
                  ],
                },
              }),
            ],
          }),

          // 1.4 顶部品牌 Logo
          createNode('image', {
            id: 'brand_logo',
            name: '顶部品牌Logo',
            sourceType: 'upload',
            fitMode: 'fitBox',
            maxW: 385,
            maxH: 190,
            scale: 1,
            nudgeX: 2,
            nudgeY: 0,
            margin: { top: 0, right: 0, bottom: 31, left: 0 },
            shadow: { enabled: true, color: '#000000', alpha: 0.25, blur: 8, offsetX: 0, offsetY: 0 },
            runtimeBindings: {
              visible: { stateKey: 'showLogo', mode: 'override' },
              imageSource: { stateKey: 'logoImage', mode: 'override' },
              scale: { stateKey: 'logoScale', mode: 'multiply' },
            },
            exposeToggle: '显示顶部品牌 Logo',
          }),
        ],
      }),

      // 2. 右下角角标三层栈
      createNode('group', {
        id: 'corner_root',
        name: '右下角标三层栈',
        layoutMode: 'anchor',
        anchor: { refTarget: 'canvas', point: 'bottom-right' },
        margin: { top: 0, right: 15, bottom: 12.5, left: 0 },
        direction: 'column-up',
        gap: 0,
        alignItems: 'right',
        runtimeBindings: {
          visible: { stateKey: 'showCorner', mode: 'override' },
          opacity: { stateKey: 'cornerOpacity', mode: 'override', min: 0.2, max: 1 },
        },
        exposeToggle: '显示右下角角标',
        children: [
          // 第 3 层：防伪编号
          createNode('group', {
            id: 'corner_row3',
            name: '角标第3层·防伪码',
            direction: 'row',
            gap: 4,
            alignItems: 'baseline',
            margin: { top: 0, right: 2, bottom: 0, left: 0 },
            children: [
              createNode('text', {
                id: 'corner_code_prefix',
                name: '防伪前缀',
                bindField: 'codePrefix',
                textValue: '防伪',
                fontFamily: 'misans',
                fontSize: 13,
                fontWeight: 600,
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 6, offsetX: 0, offsetY: 1.5 },
              }),
              createNode('text', {
                id: 'corner_antifake_code',
                name: '防伪编码',
                bindField: 'antiFakeCode',
                textValue: '00000000000000',
                fontFamily: 'roboto_mono',
                fontSize: 13,
                fontWeight: 600,
                sizing: { widthMode: 'monospaceGrid' },
                monoCellRatio: 0.62,
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 6, offsetX: 0, offsetY: 1.5 },
              }),
            ],
          }),

          // 第 2 层：副标题 + 徽章
          createNode('group', {
            id: 'corner_row2',
            name: '角标第2层·相机与徽章',
            direction: 'row',
            gap: 5,
            alignItems: 'center',
            margin: { top: 0, right: 0, bottom: 7, left: 0 },
            children: [
              createNode('text', {
                id: 'corner_sub_text',
                name: '角标副标题',
                bindField: 'cornerSub',
                textValue: '相机',
                fontFamily: 'misans',
                fontSize: 23,
                fontWeight: 700,
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 6, offsetX: 0, offsetY: 1.5 },
              }),
              createNode('box', {
                id: 'corner_badge_box',
                name: '角标徽章框',
                direction: 'row',
                gap: 0,
                alignItems: 'center',
                sizing: { heightMode: 'fixed', fixedHeight: 26 },
                padding: { top: 0, right: 3.5, bottom: 0, left: 3.5 },
                radius: 2,
                collapseWhenEmpty: true,
                fill: { type: 'solid', color: '#ffffff', alpha: 0.92 },
                border: { enabled: false },
                shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 4, offsetX: 0, offsetY: 1.5 },
                children: [
                  createNode('text', {
                    id: 'corner_badge_text',
                    name: '角标徽章文字',
                    bindField: 'cornerBadge',
                    textValue: '真实记录',
                    fontFamily: 'system',
                    fontSize: 18.8,
                    fontWeight: 600,
                    scaleX: 0.84,
                    opticalVerticalCenter: true,
                    fill: { type: 'solid', color: '#1f2937', alpha: 1 },
                  }),
                ],
              }),
            ],
          }),

          // 第 1 层：主标题（Logo 图片或文字互斥）
          createNode('group', {
            id: 'corner_row1',
            name: '角标第1层·主标题',
            direction: 'column-up',
            gap: 0,
            alignItems: 'right',
            margin: { top: 0, right: 0, bottom: 7, left: 0 },
            children: [
              createNode('image', {
                id: 'corner_logo_img',
                name: '角标替换Logo',
                sourceType: 'upload',
                fitMode: 'matchTargetWidth',
                sizing: {
                  widthMode: 'matchTarget',
                  matchTargetId: 'corner_row2',
                  fallbackWidth: 138,
                  matchScale: 1.0,
                },
                scale: 1,
                nudgeX: 0,
                nudgeY: 4,
                exclusiveNodeId: 'corner_title_text',
                shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 6, offsetX: 0, offsetY: 1.5 },
                runtimeBindings: {
                  imageSource: { stateKey: 'cornerLogoImage', mode: 'override' },
                  scale: { stateKey: 'cornerLogoScale', mode: 'multiply' },
                },
              }),
              createNode('text', {
                id: 'corner_title_text',
                name: '角标主标题文字',
                bindField: 'cornerTitle',
                textValue: '时间水印',
                fontFamily: 'misans',
                fontSize: 27,
                fontWeight: 800,
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                shadow: { enabled: true, color: '#000000', alpha: 0.55, blur: 6, offsetX: 0, offsetY: 1.5 },
              }),
            ],
          }),
        ],
      }),
    ],
  };
}

export function buildMinimalWorkV2() {
  return {
    schemaVersion: 2,
    id: 'minimal_work',
    name: '极简外勤卡',
    badge: '通用',
    scope: 'public',
    owner: '通用标准模板',
    description: '深色磨砂信息卡，适合工程巡检、外勤记录与多行备注',
    globalScale: 1.0,
    updatedAt: '2026-12-06T00:00:00.000Z',
    assets: {},
    defaults: {
      tagText: '外勤',
      verifyText: '',
      cornerTitle: '时间水印',
      cornerSub: '相机',
      cornerBadge: '真实记录',
      codePrefix: '防伪',
      logoPreset: '',
      cornerLogoPreset: '',
      showLogo: false,
      fontWeight: 500,
      scale: 1,
      logoScale: 1,
      cornerLogoScale: 1,
      mainOpacity: 0.96,
      verifyOpacity: 0.52,
      cornerOpacity: 0.92,
      showPattern: true,
      patternOpacity: 0.72,
      showVerify: false,
      showCorner: true,
    },
    roots: [
      // 1. 左下主外勤卡栈
      createNode('group', {
        id: 'mw_left_stack',
        name: '左下外勤卡栈',
        layoutMode: 'anchor',
        anchor: { refTarget: 'canvas', point: 'bottom-left' },
        margin: { top: 0, right: 0, bottom: 28, left: 28 },
        direction: 'column-up',
        gap: 16,
        alignItems: 'left',
        children: [
          createNode('box', {
            id: 'mw_card_box',
            name: '深色磨砂信息卡',
            direction: 'column-down',
            gap: 10,
            alignItems: 'left',
            sizing: { widthMode: 'fixed', fixedWidth: 680 },
            clipChildren: true,
            padding: { top: 24, right: 24, bottom: 24, left: 24 },
            radius: 18,
            fill: { type: 'solid', color: '#0f172a', alpha: 0.68 },
            border: { enabled: true, width: 2, color: '#ffffff', alpha: 0.22 },
            shadow: { enabled: false },
            children: [
              // 顶部时间 + 竖线 + 标签日期
              createNode('group', {
                id: 'mw_header_row',
                name: '头部时间与日期行',
                direction: 'row',
                gap: 18,
                alignItems: 'center',
                sizing: { heightMode: 'fixed', fixedHeight: 72 },
                children: [
                  createNode('text', {
                    id: 'mw_time_text',
                    name: '时间数字',
                    bindField: 'time',
                    textValue: '09:00',
                    fontFamily: 'time_num',
                    fontSize: 62,
                    fontWeight: 800,
                    fill: { type: 'solid', color: '#ffffff', alpha: 1 },
                  }),
                  createNode('line', {
                    id: 'mw_v_divider',
                    name: '蓝色竖分割线',
                    orientation: 'vertical',
                    thickness: 5,
                    radius: 3,
                    startTrim: 6,
                    endTrim: 4,
                    sizing: { heightMode: 'stretch' },
                    fill: { type: 'solid', color: '#38bdf8', alpha: 1 },
                  }),
                  createNode('group', {
                    id: 'mw_meta_col',
                    name: '标签与日期列',
                    direction: 'column-down',
                    gap: 8,
                    alignItems: 'left',
                    children: [
                      createNode('box', {
                        id: 'mw_tag_box',
                        name: '蓝色外勤标签',
                        direction: 'row',
                        gap: 0,
                        alignItems: 'center',
                        sizing: { heightMode: 'fixed', fixedHeight: 30 },
                        padding: { top: 0, right: 9, bottom: 0, left: 9 },
                        radius: 6,
                        collapseWhenEmpty: true,
                        fill: { type: 'solid', color: '#38bdf8', alpha: 1 },
                        children: [
                          createNode('text', {
                            id: 'mw_tag_text',
                            name: '标签文字',
                            bindField: 'tagText',
                            textValue: '外勤',
                            fontFamily: 'misans',
                            fontSize: 22,
                            fontWeight: 700,
                            opticalVerticalCenter: true,
                            fill: { type: 'solid', color: '#0f172a', alpha: 1 },
                          }),
                        ],
                      }),
                      createNode('group', {
                        id: 'mw_date_row',
                        name: '日期与星期',
                        direction: 'row',
                        gap: 8,
                        alignItems: 'baseline',
                        children: [
                          createNode('text', {
                            id: 'mw_date_text',
                            name: '方点日期',
                            bindField: 'date',
                            specialFormat: 'dotDate',
                            dateDotStyle: 'square',
                            fontFamily: 'misans',
                            fontSize: 26,
                            fontWeight: 500,
                            fill: { type: 'solid', color: '#e2e8f0', alpha: 0.95 },
                          }),
                          createNode('text', {
                            id: 'mw_weekday_text',
                            name: '星期',
                            bindField: 'weekday',
                            fontFamily: 'misans',
                            fontSize: 26,
                            fontWeight: 500,
                            fill: { type: 'solid', color: '#e2e8f0', alpha: 0.95 },
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),

              // 横分割线
              createNode('line', {
                id: 'mw_h_divider',
                name: '横分割线',
                orientation: 'horizontal',
                thickness: 1.5,
                sizing: { widthMode: 'fill' },
                margin: { top: 2, right: 0, bottom: 4, left: 0 },
                fill: { type: 'solid', color: '#ffffff', alpha: 0.16 },
              }),

              // 多行地点
              createNode('text', {
                id: 'mw_location_text',
                name: '多行地点',
                bindField: 'location',
                textValue: '北京市朝阳区建国门外大街1号',
                fontFamily: 'misans',
                fontSize: 28,
                fontWeight: 500,
                multiline: true,
                maxVisualUnitsPerLine: 22,
                maxLines: 4,
                lineStep: 38,
                sizing: { widthMode: 'fill' },
                fill: { type: 'solid', color: '#ffffff', alpha: 1 },
              }),

              // 备注（无内容自动折叠）
              createNode('text', {
                id: 'mw_remark_text',
                name: '备注信息',
                bindField: 'remark',
                prefix: '备注：',
                textValue: '',
                fontFamily: 'misans',
                fontSize: 24,
                fontWeight: 400,
                multiline: true,
                maxVisualUnitsPerLine: 26,
                maxLines: 3,
                lineStep: 32,
                collapseWhenEmpty: true,
                sizing: { widthMode: 'fill' },
                margin: { top: 4, right: 0, bottom: 0, left: 0 },
                fill: { type: 'solid', color: '#cbd5e1', alpha: 0.92 },
              }),
            ],
          }),

          // 卡片上方品牌 Logo
          createNode('image', {
            id: 'mw_brand_logo',
            name: '卡片上方Logo',
            sourceType: 'upload',
            fitMode: 'fitBox',
            maxW: 300,
            maxH: 180,
            scale: 1,
            runtimeBindings: {
              visible: { stateKey: 'showLogo', mode: 'override' },
              imageSource: { stateKey: 'logoImage', mode: 'override' },
              scale: { stateKey: 'logoScale', mode: 'multiply' },
            },
            exposeToggle: '显示顶部品牌 Logo',
          }),
        ],
      }),

      // 2. 右下角 ID 编号
      createNode('group', {
        id: 'mw_corner_id_row',
        name: '右下角ID编号',
        layoutMode: 'anchor',
        anchor: { refTarget: 'canvas', point: 'bottom-right' },
        margin: { top: 0, right: 22, bottom: 16, left: 0 },
        direction: 'row',
        gap: 6,
        alignItems: 'baseline',
        runtimeBindings: {
          visible: { stateKey: 'showCorner', mode: 'override' },
        },
        exposeToggle: '显示右下角编号',
        children: [
          createNode('text', {
            id: 'mw_id_prefix',
            name: 'ID前缀',
            bindField: 'static',
            textValue: 'ID',
            fontFamily: 'time_num',
            fontSize: 15,
            fontWeight: 500,
            fill: { type: 'solid', color: '#ffffff', alpha: 0.72 },
          }),
          createNode('text', {
            id: 'mw_id_code',
            name: '随机编号',
            bindField: 'antiFakeCode',
            textValue: '00000000000000',
            fontFamily: 'roboto_mono',
            fontSize: 15,
            fontWeight: 500,
            sizing: { widthMode: 'monospaceGrid' },
            monoCellRatio: 0.62,
            fill: { type: 'solid', color: '#ffffff', alpha: 0.72 },
          }),
        ],
      }),
    ],
  };
}

/** 节点树查找辅助 */
export function findNodeInTree(roots, nodeId) {
  for (const r of roots || []) {
    if (r.id === nodeId) return r;
    if (Array.isArray(r.children)) {
      const found = findNodeInTree(r.children, nodeId);
      if (found) return found;
    }
  }
  return null;
}

/** V1 -> V2 无损迁移器 */
export function migrateV1ToV2(v1Tpl) {
  if (!v1Tpl || typeof v1Tpl !== 'object') return buildClassicCheckinV2();
  if (v1Tpl.schemaVersion === 2 && Array.isArray(v1Tpl.roots)) {
    return deepClone(v1Tpl);
  }

  const baseId = v1Tpl.baseTemplateId || v1Tpl.id || 'classic_checkin';
  const v2 = baseId === 'minimal_work' ? buildMinimalWorkV2() : buildClassicCheckinV2();

  v2.id = v1Tpl.id || v2.id;
  v2.name = v1Tpl.name || v2.name;
  v2.badge = v1Tpl.badge || v2.badge;
  v2.scope = v1Tpl.scope || v2.scope;
  v2.owner = v1Tpl.owner || v2.owner;
  v2.description = v1Tpl.description || v2.description;
  v2.updatedAt = v1Tpl.updatedAt || new Date().toISOString();
  if (v1Tpl.notice) v2.notice = v1Tpl.notice;
  if (v1Tpl.remembered !== undefined) v2.remembered = v1Tpl.remembered;

  const cal = v1Tpl.calibration || {};
  const defs = deepClone(v1Tpl.defaults || {});

  // 迁移自定义 Logo 到顶层 assets 资源池
  if (defs.customLogoDataUrl) {
    v2.assets.asset_brand_logo = defs.customLogoDataUrl;
    const logoNode = findNodeInTree(v2.roots, baseId === 'minimal_work' ? 'mw_brand_logo' : 'brand_logo');
    if (logoNode) logoNode.assetId = 'asset_brand_logo';
    delete defs.customLogoDataUrl;
  }
  if (defs.customCornerLogoDataUrl) {
    v2.assets.asset_corner_logo = defs.customCornerLogoDataUrl;
    const cornerLogoNode = findNodeInTree(v2.roots, 'corner_logo_img');
    if (cornerLogoNode) cornerLogoNode.assetId = 'asset_corner_logo';
    delete defs.customCornerLogoDataUrl;
  }

  v2.defaults = { ...v2.defaults, ...defs };

  // 若为 classic_checkin，映射 V1 calibration 参数到对应节点
  if (baseId !== 'minimal_work') {
    const n = (id) => findNodeInTree(v2.roots, id);

    const leftStack = n('left_main_stack');
    if (leftStack) {
      if (cal.padX !== undefined) leftStack.margin.left = cal.padX;
      if (cal.padBottom !== undefined) leftStack.margin.bottom = cal.padBottom;
    }

    const brandLogo = n('brand_logo');
    if (brandLogo) {
      if (cal.logoMaxW !== undefined) brandLogo.maxW = cal.logoMaxW;
      if (cal.logoMaxH !== undefined) brandLogo.maxH = cal.logoMaxH;
      if (cal.logoOffsetX !== undefined) brandLogo.nudgeX = cal.logoOffsetX;
      if (cal.logoOffsetY !== undefined) brandLogo.nudgeY = cal.logoOffsetY;
      if (cal.capsuleGap !== undefined) brandLogo.margin.bottom = cal.capsuleGap;
    }

    const cap = n('time_capsule');
    if (cap) {
      if (cal.capsuleOffsetX !== undefined) cap.nudgeX = cal.capsuleOffsetX;
      if (cal.capsuleOffsetY !== undefined) cap.nudgeY = cal.capsuleOffsetY;
      if (cal.capsuleH !== undefined) cap.sizing.fixedHeight = cal.capsuleH;
      if (cal.capsuleRadius !== undefined) cap.radius = cal.capsuleRadius;
      if (cal.capsulePadLeft !== undefined) cap.padding.left = cal.capsulePadLeft;
      if (cal.capsulePadRight !== undefined) cap.padding.right = cal.capsulePadRight;
      if (cal.capsuleBorderAlpha !== undefined) cap.border.alpha = cal.capsuleBorderAlpha;
      if (cal.gapTagTime !== undefined) cap.gap = cal.gapTagTime;
      if (cal.barGap !== undefined) cap.margin.bottom = cal.barGap;
    }

    const tagBox = n('tag_box');
    if (tagBox) {
      if (cal.tagBoxOffsetX !== undefined) tagBox.nudgeX = cal.tagBoxOffsetX;
      if (cal.tagBoxOffsetY !== undefined) tagBox.nudgeY = cal.tagBoxOffsetY;
      if (cal.tagPadX !== undefined) {
        tagBox.padding.left = cal.tagPadX;
        tagBox.padding.right = cal.tagPadX;
      }
      if (cal.tagBoxH !== undefined) tagBox.sizing.fixedHeight = cal.tagBoxH;
    }

    const tagText = n('tag_text');
    if (tagText) {
      if (cal.tagFontSize !== undefined) tagText.fontSize = cal.tagFontSize;
      if (cal.tagScaleX !== undefined) tagText.scaleX = cal.tagScaleX;
      if (cal.tagTracking !== undefined) tagText.tracking = cal.tagTracking;
      if (cal.tagTextOffsetX !== undefined) tagText.nudgeX = cal.tagTextOffsetX;
      if (cal.tagTextOffsetY !== undefined) tagText.nudgeY = cal.tagTextOffsetY;
    }

    const timeText = n('time_text');
    if (timeText) {
      if (cal.timeOffsetX !== undefined) timeText.nudgeX = cal.timeOffsetX;
      if (cal.timeOffsetY !== undefined) timeText.nudgeY = cal.timeOffsetY;
      if (cal.timeFontSize !== undefined) timeText.fontSize = cal.timeFontSize;
      if (cal.timeScaleX !== undefined) timeText.scaleX = cal.timeScaleX;
      if (cal.timeTracking !== undefined) timeText.tracking = cal.timeTracking;
    }

    const addrBlock = n('addr_block');
    if (addrBlock) {
      if (cal.addrOffsetX !== undefined) addrBlock.nudgeX = cal.addrOffsetX;
      if (cal.addrOffsetY !== undefined) addrBlock.nudgeY = cal.addrOffsetY;
    }

    const bar = n('addr_yellow_bar');
    if (bar) {
      if (cal.barWidth !== undefined) bar.thickness = cal.barWidth;
      if (cal.barOffsetY !== undefined) bar.nudgeY = cal.barOffsetY;
    }

    const addrCol = n('addr_texts_col');
    if (addrCol && (cal.textStartXOffset !== undefined || cal.barWidth !== undefined)) {
      const bw = cal.barWidth ?? 7;
      const offset = cal.textStartXOffset ?? 31;
      addrCol.margin.left = Math.max(0, offset - bw);
    }

    const locText = n('location_text');
    if (locText) {
      if (cal.locFontSize !== undefined) locText.fontSize = cal.locFontSize;
      if (cal.locScaleX !== undefined) locText.scaleX = cal.locScaleX;
      if (cal.locTracking !== undefined) locText.tracking = cal.locTracking;
      if (cal.locLineStep !== undefined) locText.lineStep = cal.locLineStep;
    }

    const dateText = n('date_text');
    if (dateText) {
      if (cal.dateFont !== undefined) dateText.fontFamily = cal.dateFont;
      if (cal.dateDotStyle !== undefined) dateText.dateDotStyle = cal.dateDotStyle;
      if (cal.dateFontSize !== undefined) dateText.fontSize = cal.dateFontSize;
      if (cal.dateScaleX !== undefined) dateText.scaleX = cal.dateScaleX;
      if (cal.dateTracking !== undefined) dateText.tracking = cal.dateTracking;
    }

    const weekdayRow = n('date_weekday_row');
    if (weekdayRow && cal.weekdayGap !== undefined) weekdayRow.gap = cal.weekdayGap;

    const weekdayText = n('weekday_text');
    if (weekdayText) {
      if (cal.dateFont !== undefined) weekdayText.fontFamily = cal.dateFont;
      if (cal.dateFontSize !== undefined) weekdayText.fontSize = cal.dateFontSize;
      if (cal.weekdayScaleX !== undefined || cal.dateScaleX !== undefined) {
        weekdayText.scaleX = cal.weekdayScaleX ?? cal.dateScaleX;
      }
      if (cal.weekdayTracking !== undefined || cal.dateTracking !== undefined) {
        weekdayText.tracking = cal.weekdayTracking ?? cal.dateTracking;
      }
    }

    const verifyRow = n('verify_row');
    if (verifyRow) {
      if (cal.verifyOffsetX !== undefined) verifyRow.nudgeX = cal.verifyOffsetX;
      if (cal.verifyOffsetY !== undefined) verifyRow.nudgeY = cal.verifyOffsetY;
      if (cal.verifyGap !== undefined) verifyRow.margin.top = Math.max(0, cal.verifyGap - 34);
    }

    const verifyIcon = n('verify_shield_icon');
    if (verifyIcon) {
      if (cal.verifyIconSize !== undefined) {
        verifyIcon.maxW = cal.verifyIconSize;
        verifyIcon.maxH = cal.verifyIconSize;
      }
      if (cal.verifyIconGap !== undefined) verifyIcon.margin.right = cal.verifyIconGap;
    }

    const verifyLeft = n('verify_left_text');
    if (verifyLeft) {
      if (cal.verifyFontSize !== undefined) verifyLeft.fontSize = cal.verifyFontSize;
      if (cal.verifyScaleX !== undefined) verifyLeft.scaleX = cal.verifyScaleX;
      if (cal.verifyTracking !== undefined) verifyLeft.tracking = cal.verifyTracking;
    }

    const verifyPipe = n('verify_pipe_line');
    if (verifyPipe) {
      if (cal.verifyPipeGapLeft !== undefined) verifyPipe.margin.left = cal.verifyPipeGapLeft;
      if (cal.verifyPipeGapRight !== undefined) verifyPipe.margin.right = cal.verifyPipeGapRight;
    }

    const verifyRight = n('verify_right_text');
    if (verifyRight) {
      if (cal.verifyFontSize !== undefined) verifyRight.fontSize = cal.verifyFontSize;
      if (cal.verifyRightScaleX !== undefined || cal.verifyScaleX !== undefined) {
        verifyRight.scaleX = cal.verifyRightScaleX ?? cal.verifyScaleX;
      }
      if (cal.verifyRightTracking !== undefined || cal.verifyTracking !== undefined) {
        verifyRight.tracking = cal.verifyRightTracking ?? cal.verifyTracking;
      }
      if (cal.verifyRightOffsetX !== undefined) verifyRight.nudgeX = cal.verifyRightOffsetX;
    }

    const cornerRoot = n('corner_root');
    if (cornerRoot) {
      if (cal.cornerRightPad !== undefined) cornerRoot.margin.right = cal.cornerRightPad;
      if (cal.cornerBottomPad !== undefined) cornerRoot.margin.bottom = cal.cornerBottomPad;
    }

    const cornerRow3 = n('corner_row3');
    if (cornerRow3 && cal.cornerRow3Opacity !== undefined) cornerRow3.opacity = cal.cornerRow3Opacity;

    const codePrefix = n('corner_code_prefix');
    const antiCode = n('corner_antifake_code');
    for (const node of [codePrefix, antiCode]) {
      if (!node) continue;
      if (cal.cornerCodeSize !== undefined) node.fontSize = cal.cornerCodeSize;
      if (cal.cornerCodeScaleX !== undefined) node.scaleX = cal.cornerCodeScaleX;
      if (cal.cornerCodeTracking !== undefined) node.tracking = cal.cornerCodeTracking;
    }

    const cornerRow2 = n('corner_row2');
    if (cornerRow2) {
      if (cal.cornerCodeGap !== undefined) cornerRow2.margin.bottom = cal.cornerCodeGap;
      if (cal.cornerSubBadgeGap !== undefined) cornerRow2.gap = cal.cornerSubBadgeGap;
      if (cal.cornerRow2Opacity !== undefined) cornerRow2.opacity = cal.cornerRow2Opacity;
    }

    const cornerSub = n('corner_sub_text');
    if (cornerSub) {
      if (cal.cornerSubSize !== undefined) cornerSub.fontSize = cal.cornerSubSize;
      if (cal.cornerSubScaleX !== undefined) cornerSub.scaleX = cal.cornerSubScaleX;
      if (cal.cornerSubTracking !== undefined) cornerSub.tracking = cal.cornerSubTracking;
      if (cal.cornerSubOffsetX !== undefined) cornerSub.nudgeX = cal.cornerSubOffsetX;
      if (cal.cornerSubOffsetY !== undefined) cornerSub.nudgeY = cal.cornerSubOffsetY;
    }

    const cornerBadgeBox = n('corner_badge_box');
    if (cornerBadgeBox) {
      if (cal.cornerBadgeH !== undefined) cornerBadgeBox.sizing.fixedHeight = cal.cornerBadgeH;
      if (cal.cornerBadgePadX !== undefined) {
        cornerBadgeBox.padding.left = cal.cornerBadgePadX;
        cornerBadgeBox.padding.right = cal.cornerBadgePadX;
      }
      if (cal.cornerBadgeRadius !== undefined) cornerBadgeBox.radius = cal.cornerBadgeRadius;
      if (cal.cornerBadgeOffsetX !== undefined) cornerBadgeBox.nudgeX = cal.cornerBadgeOffsetX;
      if (cal.cornerBadgeOffsetY !== undefined) cornerBadgeBox.nudgeY = cal.cornerBadgeOffsetY;
    }

    const cornerBadgeText = n('corner_badge_text');
    if (cornerBadgeText) {
      if (cal.cornerBadgeSize !== undefined) cornerBadgeText.fontSize = cal.cornerBadgeSize;
      if (cal.cornerBadgeScaleX !== undefined) cornerBadgeText.scaleX = cal.cornerBadgeScaleX;
      if (cal.cornerBadgeTracking !== undefined) cornerBadgeText.tracking = cal.cornerBadgeTracking;
    }

    const cornerRow1 = n('corner_row1');
    if (cornerRow1) {
      if (cal.cornerRow2Gap !== undefined) cornerRow1.margin.bottom = cal.cornerRow2Gap;
      if (cal.cornerRow1Opacity !== undefined) cornerRow1.opacity = cal.cornerRow1Opacity;
    }

    const cornerLogo = n('corner_logo_img');
    if (cornerLogo) {
      if (cal.cornerLogoOffsetX !== undefined) cornerLogo.nudgeX = cal.cornerLogoOffsetX;
      if (cal.cornerLogoOffsetY !== undefined) cornerLogo.nudgeY = cal.cornerLogoOffsetY;
    }

    const cornerTitle = n('corner_title_text');
    if (cornerTitle) {
      if (cal.cornerTitleSize !== undefined) cornerTitle.fontSize = cal.cornerTitleSize;
      if (cal.cornerTitleScaleX !== undefined) cornerTitle.scaleX = cal.cornerTitleScaleX;
      if (cal.cornerTitleTracking !== undefined) cornerTitle.tracking = cal.cornerTitleTracking;
    }
  } else {
    const dateNode = findNodeInTree(v2.roots, 'mw_date_text');
    if (dateNode && cal.dateDotStyle) dateNode.dateDotStyle = cal.dateDotStyle;
  }

  return v2;
}

/** 扫描 V2 节点树自动推导主页字段、快捷开关与 maxLocationChars */
export function extractTemplateMeta(templateV2) {
  const fields = new Set();
  const toggles = [];
  let maxLocationChars = null;
  let hasCorner = false;

  function walk(node) {
    if (!node) return;
    if (node.type === 'text' && node.bindField && node.bindField !== 'static') {
      if (node.bindField === 'verifyLeft' || node.bindField === 'verifyRight') {
        fields.add('verifyText');
      } else {
        fields.add(node.bindField);
      }
      if (node.bindField === 'location' && node.multiline) {
        const perLine = node.maxVisualUnitsPerLine || 19;
        const lines = node.maxLines || 2;
        maxLocationChars = perLine * lines;
      }
      if (['cornerTitle', 'cornerSub', 'cornerBadge', 'codePrefix', 'antiFakeCode'].includes(node.bindField)) {
        hasCorner = true;
      }
    }
    if (node.exposeToggle) {
      toggles.push({
        nodeId: node.id,
        label: node.exposeToggle,
        stateKey: node.runtimeBindings?.visible?.stateKey || '',
      });
    }
    if (Array.isArray(node.children)) {
      for (const ch of node.children) walk(ch);
    }
  }

  for (const r of templateV2?.roots || []) {
    walk(r);
  }
  if (hasCorner) fields.add('corner');

  return {
    fields: Array.from(fields),
    toggles,
    maxLocationChars: maxLocationChars ?? 38,
  };
}
