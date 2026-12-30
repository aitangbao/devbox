# 项目协作约定

- 用户已授权此项目后续修改在验证通过后自动提交并推送到 origin（aitangbao/devbox）的 main 分支。
- 每次仅提交当前任务相关文件，推送前检查 diff、敏感信息和工作区状态。
- 按改动执行 npm test、npm run build，桌面功能涉及打包时执行 npm run tauri -- build --bundles app。
- 推送失败时诊断并重试可恢复问题，不使用强制推送覆盖远端历史。
- 完成后说明修改、验证结果和推送的提交。
