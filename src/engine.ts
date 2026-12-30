import { getNextExecutions } from "./cron";
import { aes, config, password, network } from "./more";
import JSONBig from "json-bigint";
import YAML from "yaml";
import { format } from "sql-formatter";

import { diffLines } from "diff";

import MarkdownIt from "markdown-it";
import QRCode from "qrcode";
import { colord } from "colord";
import { bean, templates, restore, names } from "./java";
import type { Tool } from "./catalog";

const json = JSONBig({ useNativeBigInt: true, strict: true });
const markdown = new MarkdownIt({ html: false }).disable([
  "image",
  "link",
  "autolink",
]);
function decode(s: string) {
  const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
function date(d: Date) {
  if (!Number.isFinite(d.getTime())) throw Error("日期或时间戳无效");
  return (
    d.toLocaleString("sv-SE", { hour12: false }) +
    "." +
    String(d.getMilliseconds()).padStart(3, "0")
  );
}
function timestamp(s: string) {
  const d = /^-?\d+$/.test(s)
    ? new Date(Number(s) * (s.replace("-", "").length <= 10 ? 1000 : 1))
    : new Date(s.replace(/^(\d{4}-\d\d-\d\d) /, "$1T"));
  return (
    "本地时间   " +
    date(d) +
    "\nUTC        " +
    d.toISOString() +
    "\n秒         " +
    Math.floor(d.getTime() / 1000) +
    "\n毫秒       " +
    d.getTime()
  );
}
export type Job = {
  id: Tool["id"];
  input: string;
  extra: string;
  mode: number;
  source?: string;
  target?: string;
  indent?: number;
};
// 在独立线程里处理输入，慢查询或正则回溯可由主窗口中止。
export async function run({
  id,
  input,
  extra,
  mode,
  source = "JSON",
  target = "YAML",
  indent = 2,
}: Job): Promise<string> {
  const s = input.trim();
  if (!s) throw Error("请先输入内容");
  switch (id) {
    case "json":
      return json.stringify(json.parse(s), null, mode ? 0 : 2);
    case "bean":
      return bean(json.parse(s), extra.trim());
    case "entity":
      return JSON.stringify(templates(s, extra));
    case "config":
      return config(s, source, target, indent);
    case "aes":
      return aes(input, extra, !!mode);
    case "password":
      return password(s, extra);
    case "ip":
      return network(s);
    case "file":
    case "transfer":
      throw Error("请在文件面板中操作");
    case "log":
      return restore(input);
    case "time":
      return timestamp(s);
    case "yaml":
      return mode
        ? json.stringify(YAML.parse(s, { intAsBigInt: true }), null, 2)
        : YAML.stringify(json.parse(s));
    case "sql":
      return format(s, { language: "mysql", keywordCase: "upper" });
    case "jwt": {
      const parts = s.replace(/^Bearer\s+/i, "").split(".");
      if (parts.length !== 3) throw Error("JWT 应由三段组成");
      const read = (i: number) =>
        json.parse(decode(parts[i].replaceAll("-", "+").replaceAll("_", "/")));
      return json.stringify({ header: read(0), payload: read(1) }, null, 2);
    }
    case "cron":
      return JSON.stringify(getNextExecutions(s, 10).map((d) => d.getTime()));
    case "props":
      return config(
        input,
        mode ? "YAML" : "Properties",
        mode ? "Properties" : "YAML",
      );
    case "diff":
      return diffLines(input, extra)
        .map((p) =>
          p.value
            .replace(/\n$/, "")
            .split("\n")
            .map((line) => (p.added ? "+ " : p.removed ? "- " : "  ") + line)
            .join("\n"),
        )
        .join("\n");
    case "case":
      return names(s).join("\n");
    case "base":
      return mode
        ? decode(s)
        : btoa(
            Array.from(new TextEncoder().encode(input), (b) =>
              String.fromCharCode(b),
            ).join(""),
          );
    case "url":
      return mode ? decodeURIComponent(s) : encodeURIComponent(input);
    case "regex": {
      if (!extra) throw Error("请填写正则表达式");
      const result = [];
      for (const m of input.matchAll(new RegExp(extra, "gu"))) {
        result.push("位置 " + m.index + "  " + JSON.stringify([...m]));
        if (result.length === 1000) {
          result.push("只显示前 1000 项");
          break;
        }
      }
      return result.join("\n") || "没有匹配结果";
    }
    case "uuid": {
      if (!/^\d+$/.test(s) || +s < 1 || +s > 1000)
        throw Error("数量请输入 1 至 1000 的整数");
      return Array.from({ length: +s }, () => {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        return Array.from(
          bytes,
          (b, i) =>
            ([4, 6, 8, 10].includes(i) ? "-" : "") +
            b.toString(16).padStart(2, "0"),
        ).join("");
      }).join("\n");
    }
    case "snow": {
      if (
        !/^\d{1,19}$/.test(s) ||
        BigInt(s) >= 1n << 63n ||
        !/^\d+$/.test(extra)
      )
        throw Error("请检查 ID 和起始时间戳");
      const value = BigInt(s);
      return (
        timestamp(String((value >> 22n) + BigInt(extra)).padStart(13, "0")) +
        "\n节点 ID    " +
        ((value >> 12n) & 1023n) +
        "\n序列号     " +
        (value & 4095n)
      );
    }
    case "color": {
      const color = colord(s);
      if (!color.isValid()) throw Error("请输入有效 HEX、RGB 或 HSL 颜色");
      return [color.toHex(), color.toRgbString(), color.toHslString()].join(
        "\n",
      );
    }
    case "md":
      return markdown.render(input);
    case "qr":
      return QRCode.toString(input, { type: "svg", margin: 4 });
  }
}
