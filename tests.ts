import assert from "node:assert/strict";
import { tools } from "./src/catalog";
import { run } from "./src/engine";
const values = new Map();
for (const tool of tools) {
  if (tool.id === "file" || tool.id === "transfer") continue;
  const result = await run({
    id: tool.id,
    input: tool.sample,
    extra: tool.second,
    mode: 0,
  });
  assert.ok(result?.length, tool.id);
  values.set(tool.id, result);
}
assert.equal(values.size, 24);
assert.match(values.get("json"), /1934567890123456789/);
assert.match(values.get("bean"), /Long userId/);
assert.match(values.get("entity"), /BigDecimal balance/);
assert.match(values.get("log"), /42 AND name = '小林'/);
assert.match(values.get("props"), /port:/);
assert.match(values.get("jwt"), /123/);
assert.equal(values.get("uuid").split("\n").length, 5);
for (const id of ["base", "url", "yaml"] as const) {
  const original = tools.find((t) => t.id === id)!;
  const result = await run({ id, input: values.get(id), mode: 1, extra: "" });
  assert.equal(result, id === "yaml" ? values.get("json") : original.sample);
}
await assert.rejects(
  run({
    id: "log",
    input: "Preparing: ? ?\nParameters: 2(Long)",
    extra: "",
    mode: 0,
  }),
);
await assert.rejects(
  run({
    id: "entity",
    input: "create table t (a int,b int, primary key(a,b));",
    extra: "",
    mode: 0,
  }),
);
console.log("24 个示例、双向转换、长整型精度与错误分支验证通过");

import { templates } from "./src/java";
import { formats } from "./src/formats";
import { config, network } from "./src/more";
assert.equal(
  Object.keys(
    templates("create table t1(id bigint);CREATE TABLE t2(a int);", "demo"),
  ).length,
  12,
);
assert.match(network("2001:db8::1/64"), /18446744073709551616/);
assert.match(values.get("ip"), /192.168.1.254/);
assert.equal(
  await run({
    id: "aes",
    input: values.get("aes"),
    extra: "example-key-1234",
    mode: 1,
  }),
  "你好，DevBox",
);
for (const format of formats) {
  const converted = config('{"name":"devbox"}', "JSON", format);
  assert.match(config(converted, format, "JSON"), /devbox/);
}
const props = await run({
  id: "props",
  input: "server.port=8080\napp.name=demo",
  extra: "",
  mode: 0,
});
const flat = await run({ id: "props", input: props, extra: "", mode: 1 });
assert.match(flat, /server.port\s*=\s*8080/);
const { getNextExecutions } = await import("./src/cron");
assert.equal(getNextExecutions("0 0 L * *", 10).length, 10);
assert.equal(getNextExecutions("0 0 2 1/5 * ?", 10).length, 10);
assert.equal(getNextExecutions("5 * * * * *", 10)[0].getSeconds(), 5);
assert.throws(() => getNextExecutions("60 * * * *", 10));
assert.equal(
  JSON.parse(await run({ id: "cron", input: "0 0 * * *", extra: "", mode: 0 }))
    .length,
  10,
);
console.log("Properties 双向转换、Cron 5/6/7 字段和秒值验证通过");

const futureYear = new Date().getFullYear() + 1;
assert.equal(
  getNextExecutions("0 0 0 1 1 ? " + futureYear, 1)[0].getFullYear(),
  futureYear,
);

const { normalizeOrder, moveVisible } = await import("./src/order");
assert.deepEqual(normalizeOrder(["b", "b", "old"], ["a", "b", "c"]), [
  "b",
  "a",
  "c",
]);
assert.deepEqual(
  moveVisible(["a", "hidden", "b", "c"], ["a", "b", "c"], "a", "c"),
  ["b", "hidden", "c", "a"],
);
assert.deepEqual(moveVisible(["a", "b"], ["a", "b"], "missing", "b"), [
  "a",
  "b",
]);
console.log("排序兼容旧设置、新增工具及隐藏槽位验证通过");
