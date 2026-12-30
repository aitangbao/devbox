<script setup lang="ts">
import { computed, ref, shallowRef, watch, onMounted, onUnmounted } from "vue";
import { NButton, NConfigProvider, NInput, darkTheme } from "naive-ui";
import {
  Search,
  GripVertical,
  Settings2,
  X,
  Star,
  History,
  LayoutGrid,
  Terminal,
  Moon,
  Sun,
  ArrowLeft,
  Copy,
  Play,
  Trash2,
  Check,
  ShieldCheck,
  FileInput,
  Download,
} from "lucide-vue-next";
import { normalizeOrder, moveVisible } from "./order";
import { tools, type Tool } from "./catalog";
import { invoke, isTauri } from "@tauri-apps/api/core";
import ToolWorker from "./worker?worker&inline";
import "./style.css";
import { examples, serviceCommands, crontabCommands } from "./cronHelp";
import Files from "./Files.vue";
import { formats, detect } from "./formats";
import { zip } from "./files";
const source = ref("JSON"),
  target = ref("YAML"),
  indent = ref(2);
const files = ref<Record<string, string>>({});
const selected = ref("");
const cronTimes = computed<number[]>(() =>
  active.value?.id === "cron" && output.value ? JSON.parse(output.value) : [],
);
const notice = ref("");
async function exportZip() {
  try {
    notice.value = await zip(files.value);
  } catch (err) {
    notice.value = String(err);
  }
}

const active = shallowRef<Tool>();
const managing = ref(false);
const manageQuery = ref("");
// 兼容首次启动和存储数据损坏，工具标识按现有目录校验。
function readHidden(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem("hiddenTools") || "[]");
    return Array.isArray(value)
      ? value.filter(
          (id): id is string =>
            typeof id === "string" && tools.some((t) => t.id === id),
        )
      : [];
  } catch {
    return [];
  }
}
const hidden = ref<string[]>(readHidden());
const toolIds = tools.map((t) => t.id);
function readOrder(): string[] {
  try {
    return normalizeOrder(
      JSON.parse(localStorage.getItem("toolOrder") || "null"),
      toolIds,
    );
  } catch {
    return [...toolIds];
  }
}
const order = ref(readOrder());
const orderedTools = computed(() =>
  order.value.flatMap((id) => tools.filter((t) => t.id === id)),
);
const dragged = ref<string>();
const dropTarget = ref<string>();
function finishDrag() {
  dragged.value = undefined;
  dropTarget.value = undefined;
}
function startDrag(event: DragEvent, id: string) {
  if (group.value === "最近使用") {
    event.preventDefault();
    return;
  }
  dragged.value = id;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  }
}
function dropTool(id: string) {
  if (dragged.value && group.value !== "最近使用") {
    order.value = moveVisible(
      order.value,
      rows.value.map((t) => t.id),
      dragged.value,
      id,
    );
  }
  finishDrag();
}
watch(order, (value) =>
  localStorage.setItem("toolOrder", JSON.stringify(value)),
);

const managedTools = computed(() =>
  orderedTools.value.filter((t) =>
    [t.title, t.id, t.group]
      .join(" ")
      .toLowerCase()
      .includes(manageQuery.value.trim().toLowerCase()),
  ),
);
function setVisible(id: string, visible: boolean) {
  if (!visible && active.value?.id === id) home("全部工具");
  hidden.value = visible
    ? hidden.value.filter((value) => value !== id)
    : [...new Set([...hidden.value, id])];
}
watch(hidden, (value) =>
  localStorage.setItem("hiddenTools", JSON.stringify(value)),
);
function manageTools() {
  manageQuery.value = "";
  managing.value = true;
}

const query = ref(""),
  group = ref("全部工具");
const favorites = ref<string[]>(JSON.parse(localStorage.favorites || "[]"));
const recent = ref<string[]>(JSON.parse(localStorage.recent || "[]"));
const dark = ref(localStorage.dark === "true");
const search = ref<HTMLInputElement>();
const input = ref(""),
  extra = ref(""),
  mode = ref(0),
  output = ref(""),
  error = ref("");
const busy = ref(false),
  copied = ref(false);
const colors = ["purple", "blue", "orange", "green", "pink"];
const nav = [
  ["全部工具", LayoutGrid],
  ["我的收藏", Star],
  ["最近使用", History],
] as const;
const groups = ["全部工具", ...new Set(tools.map((t) => t.group))];
const rows = computed(() => {
  const list =
    group.value === "最近使用"
      ? recent.value.flatMap((id) => tools.filter((t) => t.id === id))
      : orderedTools.value;
  return list.filter(
    (t) =>
      !hidden.value.includes(t.id) &&
      (["全部工具", "最近使用", t.group].includes(group.value) ||
        (group.value === "我的收藏" && favorites.value.includes(t.id))) &&
      [t.id, t.title, t.desc, t.group]
        .join(" ")
        .toLowerCase()
        .includes(query.value.trim().toLowerCase()),
  );
});
function favorite(id: string) {
  favorites.value = favorites.value.includes(id)
    ? favorites.value.filter((x) => x !== id)
    : [id, ...favorites.value];
  localStorage.favorites = JSON.stringify(favorites.value);
}
let worker: Worker | undefined;
let timer: number;
function reset() {
  clearTimeout(timer);
  files.value = {};
  notice.value = "";
  worker?.terminate();
  busy.value = false;
  output.value = error.value = "";
  copied.value = false;
}
watch([input, extra, mode, source, target, indent], reset, { flush: "sync" });
let debounce: number;
watch(input, () => {
  clearTimeout(debounce);
  if (["md", "case"].includes(active.value?.id || "") && input.value)
    debounce = window.setTimeout(() => {
      if (["md", "case"].includes(active.value?.id || "")) execute();
    }, 250);
});
watch(dark, (v) => (localStorage.dark = String(v)));
function home(g: string) {
  reset();
  active.value = undefined;
  group.value = g;
  query.value = "";
}
function openTool(t: Tool) {
  if (hidden.value.includes(t.id)) return;
  reset();
  active.value = t;
  input.value =
    t.id === "uuid" ? "1" : t.id === "time" ? String(Date.now()) : "";
  extra.value = ["aes", "diff"].includes(t.id) ? "" : t.second;
  mode.value = 0;
  recent.value = [t.id, ...recent.value.filter((i) => i !== t.id)];
  localStorage.recent = JSON.stringify(recent.value);
  if (input.value) execute();
}
function example() {
  const t = active.value!;
  if (t.id !== "props") mode.value = 0;
  if (t.id === "config") {
    source.value = "JSON";
    target.value = "YAML";
  }
  input.value =
    t.id === "aes"
      ? String(Date.now())
      : t.id === "props" && mode.value === 1
        ? "server:\n  port: 8080"
        : t.sample;
  extra.value = t.second;
  execute();
}
function execute() {
  if (!active.value || ["transfer", "file"].includes(active.value.id)) return;
  reset();
  busy.value = true;
  worker = new ToolWorker();
  worker.onmessage = ({ data }) => {
    reset();
    if (data.error) error.value = data.error;
    else if (active.value?.id === "entity") {
      files.value = JSON.parse(data.value);
      selected.value = Object.keys(files.value)[0];
      output.value = files.value[selected.value];
    } else output.value = data.value;
  };
  worker.onerror = () => {
    reset();
    error.value = "工具加载失败，请重试";
  };
  timer = window.setTimeout(() => {
    reset();
    error.value = "处理超时，请缩短输入或简化表达式";
  }, 8000);
  worker.postMessage({
    input: input.value,
    extra: extra.value,
    mode: mode.value,
    source: source.value,
    target: target.value,
    indent: indent.value,
    id: active.value.id,
  });
}
async function copy(text = output.value) {
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(text);
    else {
      const field = document.createElement("textarea");
      field.value = text;
      document.body.append(field);
      field.select();
      const success = document.execCommand("copy");
      field.remove();
      if (!success) throw Error("复制失败");
    }
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 1500);
  } catch {
    error.value = "请选中结果后按 ⌘ C 复制";
  }
}
const qr = ref<HTMLCanvasElement>();
watch(
  output,
  (v) => {
    if (!v || active.value?.id !== "qr") return;
    const img = new Image();
    img.onload = () =>
      qr.value?.getContext("2d")?.drawImage(img, 0, 0, 512, 512);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(v);
  },
  { flush: "post" },
);
async function download() {
  if (isTauri()) {
    try {
      const png = qr.value!.toDataURL().split(",")[1];
      const bytes = Array.from(atob(png), (c) => c.charCodeAt(0));
      const name = await invoke<string>("save_qr", { bytes });
      window.alert("已保存到下载目录：" + name);
    } catch (err) {
      window.alert(String(err));
    }
    return;
  }
  const a = document.createElement("a");
  a.download = "DevBox.png";
  a.href = qr.value!.toDataURL();
  a.click();
}
// 首页只响应用户主动粘贴，输入框内保留原生编辑行为。
function paste(e: ClipboardEvent) {
  if (managing.value || active.value || e.target instanceof HTMLInputElement)
    return;
  const value = e.clipboardData?.getData("text/plain").trim();
  if (!value) return;
  const patterns: [RegExp, Tool["id"]][] = [
    [/^[\[{]/, "json"],
    [/^(Bearer )?eyJ[\w-]+\.[\w-]+\.[\w-]*$/i, "jwt"],
    [/^(\d{10}|\d{13})$/, "time"],
    [/Preparing:.*\n.*Parameters:/, "log"],
    [/^create\s+table\b/i, "entity"],
    [/^(select|update|delete|insert)\s/i, "sql"],
    [/^#[0-9a-f]{6}$/i, "color"],
  ];
  const id = patterns.find(([pattern]) => pattern.test(value))?.[1];
  const tool = tools.find((t) => t.id === id);
  if (tool) {
    e.preventDefault();
    openTool(tool);
    input.value = value;
    execute();
  }
}
function key(e: KeyboardEvent) {
  if (managing.value) {
    if (e.key === "Tab") {
      const elements = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".manage-panel button:not([disabled]),.manage-panel input:not([disabled])",
        ),
      );
      const first = elements[0],
        last = elements[elements.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      }
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      managing.value = false;
    }
    return;
  }

  if (e.isComposing) return;
  if (e.metaKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    search.value?.focus();
    search.value?.select();
  }
  if (e.key === "Escape") {
    if (query.value) query.value = "";
    else home(group.value);
  }
  if (e.metaKey && e.key === "Enter") execute();
}
onMounted(() => {
  window.addEventListener("keydown", key);
  window.addEventListener("paste", paste);
});
onUnmounted(() => {
  reset();
  window.removeEventListener("paste", paste);
  window.removeEventListener("keydown", key);
});
const hint = computed(
  () =>
    (
      ({
        time: "输入秒、毫秒或 YYYY-MM-DD HH:mm:ss",
        password: "输入密码长度（4–512）",
        ip: "请输入 IPv4 或 IPv6 CIDR，如 192.168.1.25/24",
        uuid: "输入数量（1–1000）",
        cron: "支持 5/6/7 段，6/7 段以秒开头，星期 0/7 为周日",
        entity: "粘贴一条或多条 CREATE TABLE 语句，表之间用分号分隔",
        log: "粘贴一组 Preparing 和 Parameters 日志",
        diff: "原始文本",
      }) as Record<string, string>
    )[active.value?.id || ""] || "粘贴内容，或点击「载入示例」",
);
</script>

<template>
  <n-config-provider
    :theme="dark ? darkTheme : null"
    :theme-overrides="{
      common: {
        primaryColor: '#6756e8',
        primaryColorHover: '#796bf0',
        primaryColorPressed: '#5143ce',
        borderRadius: '9px',
      },
    }"
  >
    <div class="shell" :class="{ dark }">
      <header>
        <button class="brand" @click="home('全部工具')">
          <span><Terminal :size="23" stroke-width="2.8" /></span>DevBox
        </button>
        <div class="search">
          <Search :size="17" /><input
            ref="search"
            placeholder="搜索工具或关键词"
            v-model="query"
            @input="
              active = undefined;
              group = '全部工具';
              reset();
            "
            @keydown.enter="rows.length && openTool(rows[0])"
          /><kbd>⌘ K</kbd>
        </div>
        <button
          v-for="[label, icon] in nav.slice(1)"
          :key="label"
          class="nav"
          :class="{ chosen: group === label && !active }"
          @click="home(label)"
        >
          <component :is="icon" :size="17" />{{ label }}
        </button>
        <button
          class="theme"
          :title="dark ? '浅色模式' : '深色模式'"
          @click="dark = !dark"
        >
          <Sun v-if="dark" /><Moon v-else />
        </button>
        <button class="nav" @click="manageTools" title="工具管理">
          <Settings2 :size="17" />工具管理
        </button>
      </header>
      <div
        v-if="managing"
        class="manage-overlay"
        @click.self="managing = false"
      >
        <section
          class="manage-panel"
          role="dialog"
          aria-modal="true"
          aria-label="工具管理"
          @keydown.tab.stop
        >
          <div class="manage-heading">
            <h2>工具管理</h2>
            <button aria-label="关闭工具管理" @click="managing = false">
              <X :size="20" />
            </button>
          </div>
          <div class="manage-toolbar">
            <n-input
              v-model:value="manageQuery"
              placeholder="搜索要管理的工具"
              autofocus
            /><n-button :disabled="hidden.length === 0" @click="hidden = []"
              >恢复全部</n-button
            >
          </div>
          <p class="manage-summary">
            已显示 {{ tools.length - hidden.length }} /
            {{ tools.length }} 个工具
          </p>
          <div class="manage-list">
            <label v-for="t in managedTools" :key="t.id" class="manage-row">
              <component :is="t.icon" :size="21" />
              <span
                ><strong>{{ t.title }}</strong
                ><small>{{ t.group }}</small></span
              >
              <input
                type="checkbox"
                :checked="!hidden.includes(t.id)"
                :aria-label="'显示' + t.title"
                @change="
                  setVisible(t.id, ($event.target as HTMLInputElement).checked)
                "
              />
            </label>
            <p v-if="!managedTools.length">没有匹配的工具</p>
          </div>
          <div class="manage-footer">
            <n-button type="primary" @click="managing = false">完成</n-button>
          </div>
        </section>
      </div>
      <main v-if="!active">
        <div class="headline">
          <h1>{{ query ? "搜索结果" : group }}</h1>
          <span class="count">{{ rows.length }}</span><small
            >⌘ V 粘贴识别　<ShieldCheck :size="15" />本地处理</small
          >
        </div>
        <div class="tabs">
          <button
            v-for="g in groups"
            :key="g"
            :class="{ selected: group === g }"
            @click="home(g)"
          >
            {{ g }}
          </button>
        </div>
        <div class="grid">
          <article
            v-for="t in rows"
            :key="t.id"
            :class="[
              colors[tools.indexOf(t) % 5],
              {
                dragging: dragged === t.id,
                'drop-target': dropTarget === t.id,
              },
            ]"
            :data-tool-id="t.id"
            @dragover="
              (event) => {
                if (dragged && group !== '最近使用') {
                  event.preventDefault();
                  dropTarget = t.id;
                }
              }
            "
            @dragleave="
              (event) => {
                if (
                  !(event.currentTarget as HTMLElement).contains(
                    event.relatedTarget as Node,
                  )
                )
                  dropTarget = undefined;
              }
            "
            @drop.prevent="dropTool(t.id)"
          >
            <button
              v-if="group !== '最近使用'"
              class="drag-handle"
              draggable="true"
              :aria-label="'拖动排序' + t.title"
              title="拖动排序"
              @dragstart="startDrag($event, t.id)"
              @dragend="finishDrag"
            >
              <GripVertical :size="16" />
            </button>
            <button class="card" @click="openTool(t)">
              <span class="badge"><component :is="t.icon" :size="23" /></span
              ><strong>{{ t.title }}</strong
              ><span class="desc">{{ t.desc }}</span>
            </button>
            <button
              class="star"
              :class="{ saved: favorites.includes(t.id) }"
              :title="favorites.includes(t.id) ? '取消收藏' : '收藏'"
              @click="favorite(t.id)"
            >
              <Star
                :size="17"
                :fill="favorites.includes(t.id) ? 'currentColor' : 'none'"
              />
            </button>
          </article>
        </div>
        <div v-if="!rows.length" class="empty">
          {{
            query
              ? "没有匹配的工具"
              : group === "我的收藏"
                ? "点击卡片上的星标收藏工具"
                : group === "最近使用"
                  ? "打开的工具会显示在这里"
                  : "当前分类暂无可见工具，可在工具管理中恢复"
          }}<n-button @click="home('全部工具')">查看全部工具</n-button
          ><n-button @click="manageTools">工具管理</n-button>
        </div>
      </main>
      <main v-else>
        <button
          class="back"
          @click="
            active = undefined;
            reset();
          "
        >
          <ArrowLeft :size="16" />返回工具箱
        </button>
        <div class="headline">
          <h1>{{ active.title }}</h1>
          <button
            class="inlineStar"
            :class="{ saved: favorites.includes(active.id) }"
            @click="favorite(active.id)"
          >
            <Star
              :size="19"
              :fill="favorites.includes(active.id) ? 'currentColor' : 'none'"
            /></button
          ><small>{{ active.desc }}</small>
        </div>
        <Files
          v-if="active.id === 'file' || active.id === 'transfer'"
          :key="active.id"
          :transfer="active.id === 'transfer'"
        />
        <template v-else>
          <div class="actions">
            <template v-if="active.id === 'config'">
              <select v-model="source" aria-label="输入格式">
                <option v-for="f in formats" :key="f">{{ f }}</option></select
              >→
              <select v-model="target" aria-label="输出格式">
                <option v-for="f in formats" :key="f">{{ f }}</option>
              </select>
              <n-button @click="source = detect(input)">自动检测</n-button>
              <select v-model="indent" aria-label="缩进">
                <option :value="2">2 空格</option>
                <option :value="4">4 空格</option>
              </select>
            </template>
            <input
              v-if="active.id === 'color'"
              type="color"
              aria-label="取色"
              :value="input || '#6658e8'"
              @input="
                input = ($event.target as HTMLInputElement).value;
                execute();
              "
            />

            <button
              v-for="(m, i) in active.modes"
              :key="m"
              :class="{ selected: mode === i }"
              @click="mode = i"
            >
              {{ m }}
            </button>
            <n-button secondary @click="example"
              ><FileInput :size="16" />载入示例</n-button
            >
            <n-button
              v-if="active.id === 'time'"
              secondary
              @click="
                input = String(Date.now());
                execute();
              "
              >现在</n-button
            >
            <n-button
              secondary
              @click="
                input = '';
                extra = ['diff', 'aes'].includes(active.id) ? '' : extra;
                reset();
              "
              ><Trash2 :size="16" />清空</n-button
            >
            <n-button
              type="primary"
              style="margin-left: auto"
              :loading="busy"
              @click="execute"
              ><Play :size="15" />运行　⌘ ↵</n-button
            >
          </div>
          <div v-if="active.extra && active.id !== 'diff'" class="param">
            {{ active.extra
            }}<n-input
              :type="active.id === 'aes' ? 'password' : 'text'"
              show-password-on="click"
              v-model:value="extra"
              style="width: min(48%, 420px)"
            />
          </div>
          <div v-if="active.id === 'entity' && output" class="actions">
            <select
              style="max-width: 58%"
              aria-label="选择文件"
              v-model="selected"
              @change="output = files[selected]"
            >
              <option v-for="f in Object.keys(files)" :key="f" :value="f">
                {{ f.split("/").pop() }}
              </option>
            </select>
            <n-button @click="exportZip"
              >导出 ZIP（{{ Object.keys(files).length }} 个文件）</n-button
            >{{ notice }}
          </div>
          <div class="panes">
            <section>
              <div class="bar">输入</div>
              <textarea
                v-model="input"
                :placeholder="hint"
                spellcheck="false"
                autocapitalize="off"
                autocomplete="off"
              ></textarea>
              <template v-if="active.id === 'diff'"
                ><div class="bar">{{ active.extra }}</div>
                <textarea
                  v-model="extra"
                  placeholder="修改后的文本"
                  spellcheck="false"
                ></textarea>
              </template>
            </section>
            <section>
              <div class="bar">
                结果
                <button v-if="output && active.id === 'qr'" @click="download">
                  <Download :size="15" />保存 PNG
                </button>
                <button v-else-if="output" @click="copy()">
                  <Check v-if="copied" :size="15" /><Copy v-else :size="15" />{{
                    copied
                      ? "已复制"
                      : active.id === "md"
                        ? "复制 HTML"
                        : "复制结果"
                  }}
                </button>
              </div>
              <div v-if="error" class="error">{{ error }}</div>
              <div v-if="!output && !error" class="waiting">
                {{ busy ? "正在处理…" : "运行后在此查看结果" }}
              </div>
              <canvas
                v-else-if="active.id === 'qr' && output"
                ref="qr"
                width="512"
                height="512"
              ></canvas>
              <div
                v-else-if="active.id === 'md'"
                class="markdown"
                v-html="output"
              ></div>
              <pre
                v-else-if="active.id === 'diff'"
                class="diff"
              ><span v-for="(line,i) in output.split('\n')" :key="i" :class="{add:line.startsWith('+'),del:line.startsWith('-')}">{{line}}</span></pre>
              <template v-else
                ><div
                  v-if="active.id === 'color' && output"
                  class="swatch"
                  :style="{ background: output.split('\n')[0] }"
                ></div>
                <div v-if="active.id === 'case' && output" class="name-results">
                  <div
                    v-for="(label, i) in [
                      '驼峰命名法 (camelCase)',
                      '大驼峰命名法 (PascalCase)',
                      '下划线小写 (snake_case)',
                      '下划线大写 (SNAKE_CASE)',
                      '短横线小写 (kebab-case)',
                    ]"
                    :key="label"
                  >
                    <b>{{ label }}</b>
                    <div>
                      <code>{{ output.split("\n")[i] }}</code><n-button
                        @click="copy(output.split('\n')[i])"
                        >复制</n-button
                      >
                    </div>
                  </div>
                </div>
                <table
                  v-else-if="active.id === 'cron' && output"
                  class="cron-table"
                >
                  <thead>
                    <tr>
                      <th>序号</th>
                      <th>预计执行时间</th>
                      <th>距今</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(time, i) in cronTimes" :key="time">
                      <td>{{ i + 1 }}</td>
                      <td>{{ new Date(time).toLocaleString("sv-SE") }}</td>
                      <td>
                        {{
                          Math.max(0, Math.floor((time - Date.now()) / 60000))
                        }}
                        分钟
                      </td>
                    </tr>
                  </tbody>
                </table>
                <pre v-else>{{ output }}</pre>
              </template>
            </section>
          </div>
          <div v-if="active.id === 'cron'" class="cron-help">
            <article>
              <h3>常用示例</h3>
              <button
                v-for="ex in examples"
                :key="ex.expr"
                @click="
                  input = ex.expr;
                  execute();
                "
              >
                <code>{{ ex.expr }}</code> {{ ex.desc }}
              </button>
            </article>
            <article>
              <h3>Cron 表达式说明</h3>
              <p>5 段 · 分 时 日 月 周</p>
              <p>6/7 段 · 秒 分 时 日 月 周 [年]</p>
              <p>* 任意值　, 列表　- 范围　/ 步长</p>
              <p>L 月末　? 不指定日或星期　年 1970–2099</p>
              <p>星期 0/7 为周日。日与星期均指定时，任一匹配即执行。</p>
              <h3>Linux cron 命令参考</h3>
              <pre>{{
                [...serviceCommands, ...crontabCommands]
                  .map((c) => c.cmd + "  # " + c.desc)
                  .join("\n")
              }}</pre>
            </article>
          </div>
        </template>
      </main>
    </div>
  </n-config-provider>
</template>
