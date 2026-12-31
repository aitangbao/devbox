# 项目协作约定

- 用户已授权此项目后续修改在验证通过后自动提交并推送到 origin（aitangbao/devbox）的 main 分支。
- 日常 GitHub 同步仅上传代码。仅当用户明确要求发布时，才创建发布标签、手动触发发布工作流或上传安装包至 GitHub Releases。
- 用户已授权后续修改完成验证后，重新打包并自动更新本机 /Applications/DevBox.app。
- 替换前检查新包签名及 bundle identifier，关闭正在运行的 DevBox，并暂存旧包以便失败时恢复。安装后验证新包和启动状态，保留用户本机设置。
- 每次仅提交当前任务相关文件，推送前检查 diff、敏感信息和工作区状态。
- 按改动执行 npm test、npm run build，桌面功能涉及打包时执行 npm run tauri -- build --bundles app。
- 推送失败时诊断并重试可恢复问题，不使用强制推送覆盖远端历史。
- 完成后说明修改、验证结果和推送的提交。
