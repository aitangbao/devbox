import { ecb } from "@noble/ciphers/aes";
import { XMLParser, XMLBuilder, XMLValidator } from "fast-xml-parser";
import * as TOML from "smol-toml";
import * as Properties from "@js.properties/properties";
import Papa from "papaparse";
import JSONBig from "json-bigint";
import YAML from "yaml";
import ipaddr from "ipaddr.js";

const json = JSONBig({ useNativeBigInt: true, strict: true });
function read(s: string, source: string) {
  switch (source) {
    case "JSON":
      return json.parse(s);
    case "XML": {
      const valid = XMLValidator.validate(s);
      if (valid !== true) throw Error(valid.err.msg);
      return new XMLParser({
        ignoreAttributes: false,
        parseTagValue: false,
        processEntities: false,
        ignoreDeclaration: true,
      }).parse(s);
    }
    case "CSV": {
      const result = Papa.parse(s, {
        header: true,
        skipEmptyLines: true,
        delimiter: ",",
      });
      if (result.errors.length) throw Error(result.errors[0].message);
      return result.data;
    }
    case "TOML":
      return TOML.parse(s, { integersAsBigInt: "asNeeded" });
    case "Properties":
      return Properties.parse(s, { namespace: true });
    case "YAML":
      return YAML.parse(s, { intAsBigInt: true });
    default:
      throw Error("请选择输入格式");
  }
}
export function config(s: string, source: string, target: string, indent = 2) {
  const data = read(s, source);
  switch (target) {
    case "JSON":
      return json.stringify(data, null, indent);
    case "YAML":
      return YAML.stringify(data, { indent });
    case "XML": {
      const root =
        data &&
        typeof data === "object" &&
        !Array.isArray(data) &&
        Object.keys(data).length === 1
          ? data
          : { root: Array.isArray(data) ? { item: data } : data };
      const xml = new XMLBuilder({
        format: true,
        ignoreAttributes: false,
        indentBy: " ".repeat(indent),
      }).build(root);
      if (XMLValidator.validate(xml) !== true)
        throw Error("无法生成有效 XML，请检查键名及根节点");
      return xml;
    }
    case "TOML":
      return TOML.stringify(data);
    case "Properties": {
      const entries: Record<string, string> = Object.create(null);
      function visit(v: unknown, path: string) {
        if (v && typeof v === "object") {
          for (const [k, val] of Object.entries(v))
            visit(val, path ? path + "." + k : k);
        } else entries[path] = String(v ?? "");
      }
      visit(data, "");
      return Properties.stringify(entries);
    }
    case "CSV":
      return Papa.unparse(Array.isArray(data) ? data : [data], {
        escapeFormulae: true,
      });
    default:
      throw Error("请选择输出格式");
  }
}

// 沿用 cf-tools 与 Java 旧接口联调的 UTF-8 密钥补零约定。
export function aes(text: string, key: string, decrypt: boolean) {
  const utf8 = new TextEncoder();
  const raw = utf8.encode(key);
  if (!key.trim() || raw.length > 32)
    throw Error("密钥长度应为 1 至 32 个 UTF-8 字节");
  const padded = new Uint8Array(
    raw.length <= 16 ? 16 : raw.length <= 24 ? 24 : 32,
  );
  padded.set(raw);
  const cipher = ecb(padded);
  if (decrypt) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(
        cipher.decrypt(Uint8Array.from(atob(text), (c) => c.charCodeAt(0))),
      );
    } catch {
      throw Error("解密失败，请检查密钥与 Base64 密文");
    }
  }
  return btoa(
    Array.from(cipher.encrypt(utf8.encode(text)), (n) =>
      String.fromCharCode(n),
    ).join(""),
  );
}

export function password(text: string, chars: string) {
  const n = Number(text);
  const alphabet = Array.from(new Set(chars));
  if (
    !Number.isInteger(n) ||
    n < 4 ||
    n > 512 ||
    alphabet.length < 2 ||
    alphabet.length > 256
  )
    throw Error("长度 4–512，字符集需包含 2–256 种不同字符");
  const out: string[] = [];
  const limit = 256 - (256 % alphabet.length);
  while (out.length < n) {
    for (const byte of crypto.getRandomValues(new Uint8Array(128))) {
      if (byte < limit) out.push(alphabet[byte % alphabet.length]);
      if (out.length === n) break;
    }
  }
  return out.join("");
}

// IPv4 与 IPv6 使用大整数计算，避免 32 位运算截断地址。
export function network(text: string) {
  const [ip, prefix] = ipaddr.parseCIDR(text);
  const bytes = ip.toByteArray();
  const width = bytes.length * 8;
  const size = 1n << BigInt(width - prefix);
  const full = (1n << BigInt(width)) - 1n;
  const mask = full ^ (size - 1n);
  const value = BigInt(
    "0x" + bytes.map((b) => b.toString(16).padStart(2, "0")).join(""),
  );
  const first = value & mask;
  const last = first + size - 1n;
  const show = (v: bigint) =>
    ipaddr
      .fromByteArray(
        bytes.map((_, i) => Number((v >> BigInt(width - 8 - i * 8)) & 255n)),
      )
      .toString();
  const offset = width === 32 && prefix < 31 ? 1n : 0n;
  return [
    "网络地址  " + show(first) + "/" + prefix,
    "掩码      " + show(mask),
    "反掩码    " + show(full ^ mask),
    "起始地址  " + show(first + offset),
    "结束地址  " + show(last - offset),
    ...(width === 32 && prefix < 31 ? ["广播地址  " + show(last)] : []),
    "可用数量  " + (size - offset * 2n),
    "十进制    " + value,
    "十六进制  " + value.toString(16),
    "二进制    " + value.toString(2).padStart(width, "0"),
  ].join("\n");
}
