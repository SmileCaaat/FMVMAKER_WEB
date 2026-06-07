# FmvMaker Web 项目文档

纯网页端互动影视（FMV）编排与预览工具的技术与使用说明。

概念灵感源自 [FireDragonGameStudio/FmvMaker](https://github.com/FireDragonGameStudio/FmvMaker)（Unity 版）；Web 版为独立实现。

## 文档目录

| 文档 | 内容 |
|------|------|
| [项目概述](./项目概述.md) | 定位、目标、技术栈、与 Unity 版关系、能力清单 |
| [使用指南](./使用指南.md) | 安装、项目工作流、画布、**资源面板**、快捷键、Inspector、预览 |
| [节点参考](./节点参考.md) | 逻辑节点、End/Failed、变量、转场、连线规则 |
| [JSON 规范](./JSON规范.md) | `project.fmvmaker.json` 结构、variables、转场、导入校验 |
| [播放器逻辑](./播放器逻辑.md) | 视频播放、转场、变量、分支与终态页 |
| [技术架构](./技术架构.md) | 源码目录、模块职责、数据流 |
| [LINUX 快速开始](./LINUX快速开始.md) | **ARM64 Linux 一键启动**（`linux` 分支、`./启动.sh`） |
| [ARM64 Linux 部署说明](./ARM64-Linux部署说明.md) | ARM64 Linux 环境、浏览器、部署与注意事项 |
| [项目打包](./项目打包.md) | 导出独立 ZIP 播放器，无需 Node.js 运行 |
| [观众页部署](./观众页部署.md) | CloudBase 静态托管、公网观众链接 |
| [个人仓库与多机同步](./个人仓库与多机同步.md) | 私有库克隆、`.env.local`、多机 pull/push |

## 快速链接

- 项目根目录：[../README.md](../README.md)
- 示例项目：[../sample-project/project.fmvmaker.json](../sample-project/project.fmvmaker.json)
- 源码入口：[../src/main.tsx](../src/main.tsx)

## 环境要求

- **浏览器**：Chrome / Edge 桌面版（完整功能需 File System Access API）
- **Node.js**：20.x 推荐（仅开发 / 构建时需要；打包后的 ZIP 播放器不需要）
- **不支持**：Safari、Firefox（暂无 `showDirectoryPicker`）、移动端浏览器

## 功能速查

| 类别 | 能力 |
|------|------|
| 项目 | 新建 / 打开 / 保存 / **导入 JSON** / 导出 JSON / 打包 ZIP |
| 画布 | 框选、多选、拖线连接菜单、Comment 注释、顶部对齐 |
| 编辑 | 撤销重做、剪贴板、右键菜单、快捷键 · **资源面板**（导入/预览/剪切复制粘贴） |
| Inspector | ImageBlock / TextBlock / VideoBlock / **HotspotBlock** 画面预览、热区形状与样式、按钮样式预设 |
| 播放 | 微动循环、选项分支、**热区点击**、**非跳转叠层**、全屏图片页、**Ken Burns**、**镜头转场**、**End/Failed 终态**、**变量结算**、AudioBlock、按钮点击音效 · **从当前预览** · **Context 节点转换** · **预览布局编辑** |
| 现场 | 投票角标（可 per-选项关闭参与投票）、弹幕、LiveAnalytics |
| 打包 | ZIP 播放器、**资源引用检查**、仅打包已引用资源 |

详细说明见 [使用指南](./使用指南.md)。
