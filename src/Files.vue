<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { NButton } from "naive-ui";
import { save } from "./files";
const data = ref(""),
  name = ref("DevBox.bin"),
  preview = ref(""),
  message = ref("");
const bytes = shallowRef<Uint8Array>();
const online = ref(false);
defineProps<{ transfer: boolean }>();
function clear() {
  bytes.value = undefined;
  preview.value = message.value = "";
}
function decode() {
  clear();
  try {
    const match = data.value.trim().match(/^data:([^;,]+);base64,/i);
    const mime = match?.[1] || "";
    const raw = data.value
      .trim()
      .slice(match?.[0].length || 0)
      .replace(/\s/g, "");
    if (!raw || raw.length > 28000000)
      throw Error("请输入 20 MB 以内的 Base64");
    const buffer = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    if (buffer.length > 20 * 1024 * 1024) throw Error("文件过大");
    bytes.value = buffer;
    const type = [
      ["iVBOR", "png"],
      ["/9j/", "jpeg"],
      ["R0lG", "gif"],
      ["UklGR", "webp"],
      ["JVBER", "pdf"],
    ].find(([prefix]) => raw.startsWith(prefix))?.[1];
    if (type && type !== "pdf")
      preview.value = "data:image/" + type + ";base64," + raw;
    if (name.value === "DevBox.bin" && type) name.value = "DevBox." + type;
    message.value = (mime || name.value) + " · " + buffer.length + " 字节";
  } catch {
    message.value = "请检查 Base64 格式及大小（最多 20 MB）";
  }
}
async function load(e: Event) {
  const field = e.target as HTMLInputElement;
  const file = field.files?.[0];
  if (!file) return;
  field.value = "";
  clear();
  data.value = "";
  if (file.size > 20 * 1024 * 1024 || !file.size) {
    message.value = "请选取非空且不超过 20 MB 的文件";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    name.value = file.name;
    data.value = String(reader.result);
    decode();
  };
  reader.onerror = () => (message.value = "文件读取失败");
  reader.readAsDataURL(file);
}
async function download() {
  if (!bytes.value) return;
  try {
    message.value = await save(bytes.value, name.value);
  } catch (e) {
    message.value = String(e);
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(data.value.split(",").pop()!);
    message.value = "已复制纯 Base64";
  } catch {
    message.value = "请选择文本后按 ⌘ C 复制";
  }
}
</script>
<template>
  <template v-if="transfer">
    <div class="actions">
      文件传输使用原项目的在线服务 f.219921.xyz。
      <n-button type="primary" @click="online = !online">{{
        online ? "断开连接" : "连接 F2F"
      }}</n-button>
    </div>
    <iframe
      v-if="online"
      src="https://f.219921.xyz/"
      title="F2F 文件直传"
      allow="clipboard-read; clipboard-write"
      sandbox="allow-scripts allow-forms allow-same-origin allow-downloads"
      style="
        width: 100%;
        height: 65vh;
        border: none;
        border-radius: 14px;
        background: white;
      "
    ></iframe>
  </template>
  <template v-else>
    <div class="actions">
      <input type="file" @change="load" />
      <n-button @click="decode">解析 Base64</n-button>
      <n-button :disabled="!data" @click="copy">复制纯 Base64</n-button>
      <n-button :disabled="!bytes" type="primary" @click="download"
        >保存文件</n-button
      >
      <n-button
        @click="
          data = '';
          name = 'DevBox.bin';
          clear();
        "
        >清空</n-button
      >
    </div>
    <div class="panes">
      <section>
        <div class="bar">Base64 / Data URL</div>
        <textarea
          v-model="data"
          @input="
            clear();
            name = 'DevBox.bin';
          "
          placeholder="选择文件自动编码，或粘贴 Base64 后点击解析"
          spellcheck="false"
        />
      </section>
      <section>
        <div class="bar">文件预览</div>
        <div style="padding: 18px; overflow: auto">
          <p>{{ message || "支持 PNG、JPEG、GIF、WebP 图片预览" }}</p>
          <input
            v-model="name"
            aria-label="文件名"
            style="width: 100%; padding: 9px; background: var(--bg)"
          />
          <img
            v-if="preview"
            :src="preview"
            style="max-width: 100%; margin-top: 20px"
          />
        </div>
      </section>
    </div>
  </template>
</template>
