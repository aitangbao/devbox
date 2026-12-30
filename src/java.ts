// 统一处理下划线、连续大写缩写和驼峰边界。
export function names(value: string) {
  const words = value
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!words.length) throw Error("请输入包含英文字母或数字的名称");
  const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  return [
    pascal[0].toLowerCase() + pascal.slice(1),
    pascal,
    words.join("_"),
    words.join("_").toUpperCase(),
    words.join("-"),
  ];
}
const keywords =
  "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null".split(
    " ",
  );
function ident(value: string) {
  const name = names(value)[0];
  return /^\d/.test(name) || keywords.includes(name) ? "_" + name : name;
}
type Field = {
  key: string;
  type: string;
  comment?: string;
  id?: boolean;
  auto?: boolean;
};
function render(name: string, fields: Field[], table?: string) {
  if (!/^[A-Za-z_$][\w$]*$/.test(name) || keywords.includes(name))
    throw Error("请填写有效 Java 类名");
  const imports = new Set(["lombok.Data"]);
  const seen = new Set<string>();
  if (table) imports.add("com.baomidou.mybatisplus.annotation.TableName");
  const lines = fields.map((f) => {
    const prop = ident(f.key);
    if (seen.has(prop)) throw Error("存在同名字段：" + prop);
    seen.add(prop);
    const annotations: string[] = [];
    if (f.type === "BigDecimal") imports.add("java.math.BigDecimal");
    if (f.type.startsWith("Local")) imports.add("java.time." + f.type);
    if (table) {
      const annotation = f.id ? "TableId" : "TableField";
      imports.add("com.baomidou.mybatisplus.annotation." + annotation);
      if (f.auto) imports.add("com.baomidou.mybatisplus.annotation.IdType");
      annotations.push(
        "@" +
          annotation +
          '(value = "' +
          f.key +
          '"' +
          (f.auto ? ", type = IdType.AUTO" : "") +
          ")",
      );
    } else if (prop !== f.key) {
      imports.add("com.fasterxml.jackson.annotation.JsonProperty");
      annotations.push("@JsonProperty(" + JSON.stringify(f.key) + ")");
    }
    const comment = (f.comment || "原始字段 " + f.key)
      .replaceAll("*/", "* /")
      .replaceAll("\\", "／")
      .replace(/[\r\n]/g, " ");
    return [
      "/** " + comment + " */",
      ...annotations,
      "private " + f.type + " " + prop + ";",
    ]
      .map((s) => "    " + s)
      .join("\n");
  });
  return [
    ...Array.from(imports)
      .sort()
      .map((i) => "import " + i + ";"),
    "",
    "/** " +
      (table
        ? "对应数据表 " + table + " 的持久化实体，依赖 MyBatis-Plus。"
        : "用于映射 JSON 数据的 " + name + " 对象，依赖 Lombok。") +
      " */",
    "@Data",
    ...(table ? ['@TableName("' + table + '")'] : []),
    "public class " + name + " {",
    "",
    lines.join("\n\n"),
    "}",
  ].join("\n");
}
export function bean(obj: unknown, name: string) {
  if (
    !obj ||
    typeof obj !== "object" ||
    Array.isArray(obj) ||
    !Object.keys(obj).length
  )
    throw Error("需要非空 JSON 对象");
  const nested: string[] = [];
  const imports = new Set<string>();
  function generate(record: Record<string, unknown>, className: string) {
    function infer(v: unknown, key: string): string {
      if (Array.isArray(v)) {
        imports.add("import java.util.List;");
        return (
          "List<" +
          infer(
            v.find((x) => x != null),
            key,
          ) +
          ">"
        );
      }
      if (v && typeof v === "object") {
        const child = className + names(key)[1];
        nested.push(
          generate(v as Record<string, unknown>, child).replace(
            "public class",
            "public static class",
          ),
        );
        return child;
      }
      if (typeof v === "number" && !Number.isInteger(v)) {
        imports.add("import java.math.BigDecimal;");
        return "BigDecimal";
      }
      if (typeof v === "bigint" || typeof v === "number") return "Long";
      if (typeof v === "string") return "String";
      if (typeof v === "boolean") return "Boolean";
      return "Object";
    }
    return render(
      className,
      Object.entries(record).map(([key, v]) => ({ key, type: infer(v, key) })),
    )
      .replace(/^import .+;$/gm, (line) => {
        imports.add(line);
        return "";
      })
      .trim();
  }
  const body = generate(obj as Record<string, unknown>, name);
  return [
    ...Array.from(imports).sort(),
    "",
    body.slice(0, -1),
    ...nested.map((n) =>
      n
        .split("\n")
        .map((line) => "    " + line)
        .join("\n"),
    ),
    "}",
  ].join("\n");
}
// 限定为单表常用 MySQL DDL，保留精度参数、引号内逗号和独立主键声明。
function parseTable(sql: string) {
  const match = sql.match(
    /^create\s+table\s+(?:if not exists\s+)?`?(\w+)`?\s*\(([\s\S]+)\)\s*(?:(?:engine|comment|default|charset|collate|auto_increment)\b[^;]*)?;?$/i,
  );
  if (!match) throw Error("请输入单条 CREATE TABLE 语句");
  const [, table, body] = match;
  const parts =
    body
      .match(/(?:'(?:''|\\.|[^'])*'|\([^()]*\)|[^,'()])+/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? [];
  const pk = parts.find((p) => /^primary\s+key/i.test(p));
  if (pk?.includes(",")) throw Error("暂不支持联合主键");
  const primary = pk?.match(/\(\s*`?(\w+)/)?.[1];
  const fields = parts
    .filter(
      (p) =>
        !/^(primary|unique|key|index|constraint|foreign|check|fulltext)\s/i.test(
          p,
        ),
    )
    .map((p) => {
      const m = p.match(/^`?(\w+)`?\s+(\w+)/);
      if (!m) throw Error("无法解析列：" + p);
      const [, key, raw] = m;
      const type = raw.toLowerCase();
      const map: Record<string, string> = {
        bigint: "Long",
        int: "Integer",
        integer: "Integer",
        tinyint: "Integer",
        mediumint: "Integer",
        smallint: "Integer",
        decimal: "BigDecimal",
        numeric: "BigDecimal",
        datetime: "LocalDateTime",
        timestamp: "LocalDateTime",
        date: "LocalDate",
        time: "LocalTime",
        double: "Double",
        float: "Float",
        boolean: "Boolean",
        blob: "byte[]",
        bit: "Boolean",
      };
      const spec = p.split(/\s+comment\s+/i)[0];
      return {
        key,
        type: map[type] || "String",
        id: primary === key || /primary\s+key/i.test(spec),
        auto: /auto_increment/i.test(spec),
        comment: p.match(/comment\s+'([^']+)'/i)?.[1],
      };
    });
  if (!fields.length) throw Error("未找到字段");
  return { table, fields, name: names(table)[1] };
}
// 仅替换字符串、注释之外的占位符，参数数量不一致时停止。
export function restore(log: string) {
  const sql = log.match(/Preparing:\s*([^\n]+)/)?.[1];
  const line = log.match(/Parameters:[ \t]*([^\n]*)/)?.[1]?.trim();
  if (!sql || line === undefined || log.split("Preparing:").length !== 2)
    throw Error("请粘贴一组 Preparing 和 Parameters 日志");
  const args = line
    ? line.split(/(?<=\)|\bnull),\s+/).map((a) => {
        if (a === "null") return "NULL";
        const m = a.match(/^([\s\S]*)\((\w+)\)$/);
        if (!m) throw Error("参数缺少类型标识");
        if (
          /^(Integer|Long|Double|BigDecimal|Float|Short|Byte|Boolean)$/.test(
            m[2],
          )
        )
          return m[1];
        return "'" + m[1].replaceAll("\\", "\\\\").replaceAll("'", "''") + "'";
      })
    : [];
  let index = 0;
  const result = sql.replace(
    /'(?:''|\\.|[^'])*'|"(?:\\.|[^"])*"|`[^`]*`|\/\*.*?\*\/|-- .*|#.*|\?/g,
    (s) => (s === "?" ? args[index++] : s),
  );
  if (index !== args.length) throw Error("占位符和参数数量不一致");
  return result;
}

function generateMapper(
  table: { className: string; comment: string },
  pkg: string,
): string {
  return `package ${pkg}.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import ${pkg}.entity.${table.className};
import org.apache.ibatis.annotations.Mapper;

/**
 * ${table.comment || table.className} 表的数据访问接口，继承 MyBatis-Plus 基础操作。
 */
@Mapper
public interface ${table.className}Mapper extends BaseMapper<${table.className}> {
}`;
}

function generateService(
  table: { className: string; comment: string },
  pkg: string,
): string {
  return `package ${pkg}.service;

import com.baomidou.mybatisplus.extension.service.IService;
import ${pkg}.entity.${table.className};

/**
 * ${table.comment || table.className} 业务服务，提供 MyBatis-Plus 基础操作。
 */
public interface ${table.className}Service extends IService<${table.className}> {
}`;
}

function generateServiceImpl(
  table: { className: string; comment: string },
  pkg: string,
): string {
  return `package ${pkg}.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import ${pkg}.entity.${table.className};
import ${pkg}.mapper.${table.className}Mapper;
import ${pkg}.service.${table.className}Service;
import org.springframework.stereotype.Service;

/**
 * ${table.comment || table.className} 服务实现，依赖对应的 Mapper。
 */
@Service
public class ${table.className}ServiceImpl extends ServiceImpl<${table.className}Mapper, ${table.className}> implements ${table.className}Service {
}`;
}

// 每张表生成独立文件，重复类名会造成 ZIP 覆盖，因此在生成前拒绝。
export function templates(sql: string, pkg: string) {
  if (
    !pkg
      .split(".")
      .every((p) => /^[a-zA-Z_][\w]*$/.test(p) && !keywords.includes(p))
  )
    throw Error("请填写有效 Java 包名");
  const files: Record<string, string> = {};
  const folder = "src/main/java/" + pkg.replaceAll(".", "/") + "/";
  const statements = sql.split(/;\s*(?=create\s+table\b)/i);
  for (const statement of statements) {
    const { name, fields, table } = parseTable(statement.trim());
    const meta = { className: name, comment: table };
    const entityFile = folder + "entity/" + name + ".java";
    if (files[entityFile]) throw Error("重复实体类名：" + name);
    files[entityFile] =
      "package " + pkg + ".entity;\n\n" + render(name, fields, table);
    files[folder + "mapper/" + name + "Mapper.java"] = generateMapper(
      meta,
      pkg,
    );
    files[folder + "service/" + name + "Service.java"] = generateService(
      meta,
      pkg,
    );
    files[folder + "service/impl/" + name + "ServiceImpl.java"] =
      generateServiceImpl(meta, pkg);
    files[folder + "controller/" + name + "Controller.java"] =
      `package ${pkg}.controller;

import ${pkg}.entity.${name};
import ${pkg}.service.${name}Service;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import javax.validation.Valid;
import javax.validation.constraints.Min;
import javax.validation.constraints.Max;
import org.springframework.validation.annotation.Validated;

/** ${table} 分页和保存入口，依赖业务服务及 MyBatis-Plus 分页插件。 */
@RestController
@Validated
@RequiredArgsConstructor
@RequestMapping("/${ident(table)}")
public class ${name}Controller {

    /** 执行分页查询和主键保存操作的业务服务。 */
    private final ${name}Service service;

    /** 按页码和每页条数查询，返回分页结果，页码从 1 开始，每页最多 100 条。 */
    @GetMapping("/page")
    public ResponseEntity<Page<${name}>> page(
            @RequestParam(defaultValue = "1") @Min(1) int current,
            @RequestParam(defaultValue = "10") @Min(1) @Max(100) int size) {
        return ResponseEntity.ok(service.page(new Page<${name}>(current, size)));
    }

    /** 校验请求实体，由服务按主键决定新增或更新，返回写入结果。 */
    @PostMapping("/save")
    public ResponseEntity<Boolean> save(@Valid @RequestBody ${name} entity) {
        return ResponseEntity.ok(service.saveOrUpdate(entity));
    }
}`;
    files["src/main/resources/mapper/" + name + "Mapper.xml"] =
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE mapper PUBLIC "-//mybatis.org//DTD Mapper 3.0//EN" "http://mybatis.org/dtd/mybatis-3-mapper.dtd">
<mapper namespace="${pkg}.mapper.${name}Mapper">
    <resultMap id="BaseResultMap" type="${pkg}.entity.${name}">
${[...fields]
  .sort((a, b) => Number(b.id) - Number(a.id))
  .map(
    (f) =>
      "        <" +
      (f.id ? "id" : "result") +
      ' column="' +
      f.key +
      '" property="' +
      ident(f.key) +
      '" />',
  )
  .join("\n")}
    </resultMap>
    <sql id="Base_Column_List">${fields.map((f) => f.key).join(", ")}</sql>
</mapper>`;
  }
  return files;
}
