# 优美特智能实验室 · NEWMAT SmartLab

智能实验室中英文展示网站的完整源码与在用素材归档。包含实验闭环六环节轮盘、三维场景、实验室实拍、材料应用影片、DataCore 介绍，以及中英文切换。

本归档对应原站提交 `50a6dbd2513765495a8cfa8b917182f873d6f392`，保留最新薄膜画面铺满修正与英文排版。原网站没有因本次打包发生重新发布。

## 下载与运行

下载本仓库 ZIP 或 [Releases 完整包](https://github.com/ftu62738-creator/newmat-smartlab-website/releases)。两者均含全部 32 项在用素材，无需 Git LFS 或额外下载素材。

1. 安装 Node.js 20 或更新版本。
2. 解压后进入项目目录，运行：

```sh
node scripts/verify.mjs
node scripts/serve.mjs
```

3. 打开 http://127.0.0.1:8794/?lang=zh 或 http://127.0.0.1:8794/?lang=en 。Windows 也可以双击 `start.cmd` 启动服务。

独立预览无需 `npm install`。通过 HTTP 打开，避免 `file://` 对 ES modules、视频和字体的限制。服务器支持视频 Range 请求，六环节轮盘可按时间跳转。页面媒体和字体均从本地读取；公司官网和联系链接仍指向外部网站。

## 文件结构

| 目录 | 用途 |
| --- | --- |
| `site/` | 可直接部署到静态托管的完整网站 |
| `site/assets/` | 32 项视频、图片与字体，合计 69,137,724 字节 |
| `site/src/lib/` | 轮盘、三维、影片、语言和布局代码 |
| `site/vendor/` | 本地 Three.js 运行库 |
| `source/miaoda/` | 原妙搭版本的 Git 跟踪源码快照，保留构建配置与锁文件 |
| `scripts/` | 本地预览、素材校验与便携版本生成 |
| `manifests/` | 素材来源、大小、SHA-256 及源码版本信息 |
| `licenses/` | 第三方字体与库的许可说明 |

## 维护与部署

原始平台代码在 `source/miaoda/`。这里保留平台依赖、应用元数据和原构建说明，便于追溯；它不是独立预览所需的运行环境。原 Git 历史、未跟踪试验稿、`node_modules`、部署凭据和内部研究文件未纳入归档。

`site/` 是派生的独立静态版本：仅改写平台素材路径、改为相对入口路径，并移除仅供平台运行的 React 启动脚本。视觉、文案、动画逻辑和媒体内容沿用该提交。修改原始 HTML/JS/CSS 后可运行：

```sh
node scripts/sync-portable.mjs
```

新增或更换素材时，同时维护 `site/assets/` 与 `manifests/assets.json`。修改文件后需重新生成 `manifests/files.sha256`；旧校验值代表本次归档版本，不能当成修改后的验收结果。

对外静态发布时，上传 `site/` 的内容，并确保视频服务器正确支持 MIME 和 Range。这里的本地服务仅监听 `127.0.0.1`，用于本机预览。GitHub 仓库本身是源码备份，不等于已启用公开网站托管。

## 权利与来源

本仓库按私有备份方式保存。优美特品牌、网站内容与媒体不因入库而被授予开源许可；第三方库与字体适用各自许可证。原始页面内的 Three.js MIT 和字体 OFL 声明完整保留。

素材逐项对应来源地址、大小和 SHA-256，见 `manifests/assets.json`。本包包含当前网页实际引用的素材，不包含所有拍摄原片、历史生成素材或未采用的设计稿。
