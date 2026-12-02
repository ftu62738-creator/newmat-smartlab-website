# 优美特智能实验室：公开展示站迁移

应用：`app_17h4cx30bjc`

本项目迁移已验收的智能实验室展示网页，不重写设计或交互。正文与样式保留在根 `index.html`；场景及视频逻辑按原顺序移至 `src/lib/showcase-runtime.js`，原 Three.js 库单独保留在 `vendor/three-classic.js`，避免库注释中的双大括号被平台当成 Handlebars 表达式。`src/index.tsx` 和妙搭 Vite preset 保留平台运行时能力；首页 React 组件不重复渲染内容。

媒体资源使用本应用文件存储返回的 URL；图片、视频和字体不进入 Git。源站共有 21 个媒体文件，迁移时按原发布清单逐项核对 SHA-256 和字节数。页面不依赖原 `chatgpt.site` 地址。

原发布 HTML SHA-256：`4a59d3fbb8e1810059e57e948691b0baf041587e5a06aa7e88b096c30ea84c99`

客户展示页按 `@lark-apaas/client-toolkit-lite/README.md` 的独立 `QueryProvider` 接入方式使用平台能力，不挂载 `AppContainer` 附带的品牌浮层。保留路由、错误边界、查询上下文、模块级运行时初始化，并在首页保留 `useAppInfo` 元信息同步。入口文件仅为这一正式接入方式替换容器，未修改 SDK 源码或使用 CSS 遮挡标识。

部署使用 `sprint/default` 分支及原有平台构建脚本。发布完成后需配置公开、免登录访问，并分别检查无登录首页请求、媒体请求以及浏览器中的播放和交互。构建成功或创建者能够打开页面，均不能单独证明外部客户可访问。
