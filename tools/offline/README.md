# Windows 启动离线包

双击根目录的“启动.bat”即可启动。运行“启动.bat -CheckOnly”会检查和修复环境，不启动服务器。日志在 logs/startup.log。

本目录保存 npm 官方原始压缩包，包含 three 和 @types/three 0.187.0，以及后者的六个依赖。版本、下载地址和 SHA-512 以根目录 package-lock.json 为准，许可文件随原包保留。分发项目时保留整个 tools/offline 目录，无需手动解压。

- 已有环境仅缺这些包时，启动脚本用 Windows tar.exe 离线补齐。
- 首次安装或需要重建时，脚本在临时目录用 npm ci 安装，优先读取这些本地包。其他依赖需要 npm 缓存或网络。
- Windows x64 和 ARM64 优先使用系统 Node.js 和 npm，再尝试 tools/node。两者都不可用时联网下载对应架构的 Node.js 22.22.0 并校验。手动离线分发时可将对应架构的完整 Node 发行版解压到 tools/node，使该目录直接包含 node.exe 和 npm.cmd。
- LFS 素材单独管理。仓库副本需要 Git LFS 和远端访问权限才能补拉，普通文件夹需自带真实素材。
- 更新依赖版本时同步替换对应压缩包，文件名为包名（斜线改成短横线）加短横线、版本号及 .tgz。脚本只匹配锁文件中的版本。
