export const examples = [
  { expr: "0 0 L * *", desc: "每月最后一天的 00:00 执行" },
  { expr: "* * * * *", desc: "每 1 分钟执行一次" },
  { expr: "*/10 * * * *", desc: "每隔 10 分钟执行一次" },
  { expr: "0 */1 * * *", desc: "每隔 1 小时执行一次" },
  { expr: "30 21 * * *", desc: "每天 21:30 执行" },
  { expr: "3,15 * * * *", desc: "每小时的第 3 和第 15 分钟执行" },
  { expr: "3,15 8-11 * * *", desc: "上午 8 点到 11 点的第 3 和第 15 分钟执行" },
  {
    expr: "0 0 2 1/5 * ?",
    desc: "Quartz：每月从 1 号开始每隔 5 天的 02:00:00 执行",
  },
];

export const serviceCommands = [
  { cmd: "service crond start", desc: "启动服务" },
  { cmd: "service crond stop", desc: "关闭服务" },
  { cmd: "service crond restart", desc: "重启服务" },
  { cmd: "service crond reload", desc: "重新载入配置" },
  { cmd: "service crond status", desc: "查看服务状态" },
];

export const crontabCommands = [
  { cmd: "crontab -l", desc: "查看crontab" },
  { cmd: "crontab -e", desc: "编辑crontab" },
  { cmd: "crontab -r", desc: "删除crontab" },
];
