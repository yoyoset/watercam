# 印记相机 WaterCam (PWA)

零构建依赖的纯前端 PWA 水印工具：所有照片在本地浏览器完成高清合成，不上传服务器，支持手机「添加到主屏幕」离线使用，可直接部署到 Cloudflare Pages / GitHub Pages 或任意静态托管平台。

## 主要功能

- **声明式模板引擎** (`templates.js`)
  - **经典打卡风**：时间胶囊、竖线与地址日期星期、底部验证条、双行角标与 14 位等宽防伪编码（全大写字母+数字、强制包含 `1`/`I`/`J`、固定单元格等宽渲染）、支持自定义顶部品牌 Logo 与角标 Logo。
  - **极简外勤卡**：深色磨砂信息卡，支持多行备注与多模板切换。
- **可视化模板精校工作台** (`calibrate.html` / `calibrate.js`)
  - 支持上传参考样张叠图对照，精细调节字体大小、字距、位置偏移、边距、透明度等参数。
  - 支持将校准结果保存为本地自定义模板，或导出/导入 `.json` 模板配置文件。
- **自定义与效率** (`app.js`)
  - 相册选图 / 手机拍照 / 演示底图一键预览。
  - 日期自动联动星期、常用地点一键保存与切换、水印与 Logo 缩放滑块。
  - 高级面板开放全部文案（验证条、角标主副标题、徽章词、编号）自由编辑与独立开关。
- **EXIF 拍摄时间同步** (`exif.js`)
  - 零第三方库依赖：默认导出即自动清除原图 EXIF；开启同步后自动将自定义日期时间写入 JPEG 标准 `APP1 Exif` (`DateTime` / `DateTimeOriginal` / `DateTimeDigitized`)。
- **离线字体与 PWA 支持** (`sw.js` / `manifest.webmanifest` / `assets/fonts/`)
  - 内置离线数字与标签字体，支持离线缓存与安装到主屏幕。
- **产品化预留** (`config.js` / `index.html`)
  - 首次免责声明弹窗 + 页脚常驻入口。
  - 「申请新模板」弹窗：在 `config.js` 填入 `requestEndpoint`（如 Cloudflare Worker / Formspree / 飞书 Webhook）即可接收真实提交；留空时自动使用本地演示模式。

## 目录结构

```text
watercam/
├── index.html            # 主应用页面
├── calibrate.html        # 模板精校工作台
├── app.js                # 主应用逻辑与 Canvas 合成控制
├── calibrate.js          # 精校工作台逻辑
├── templates.js          # 声明式模板引擎与渲染器
├── config.js             # 全局配置、默认文案与地点预设
├── exif.js               # JPEG EXIF 写入与清理模块
├── style.css             # 主应用样式
├── calibrate.css         # 精校工作台样式
├── sw.js                 # Service Worker 离线缓存
├── manifest.webmanifest  # PWA 清单
├── icon.svg              # 应用图标
├── CHANGELOG.md          # 版本更新日志
└── assets/
    └── fonts/            # 内置离线字体
```

## 本地运行与部署

- **本地预览**：
  ```bash
  python -m http.server 8765 --bind 127.0.0.1
  ```
  浏览器打开 `http://127.0.0.1:8765/`。
- **线上部署**：将整个目录直接部署至 Cloudflare Pages / GitHub Pages / 任意 HTTPS 静态托管即可启用完整 PWA 离线安装能力。
