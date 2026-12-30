import { isTauri, invoke } from "@tauri-apps/api/core";
import JSZip from "jszip";

export async function save(bytes: Uint8Array, name: string) {
  if (isTauri()) {
    const saved = await invoke<string>("save_file", bytes, {
      headers: {
        "x-extension":
          name
            .split(".")
            .pop()
            ?.replace(/[^a-z0-9]/gi, "")
            .slice(0, 12) || "bin",
      },
    });
    return "已保存到下载目录 · " + saved;
  }
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "已开始下载";
}
export async function zip(files: Record<string, string>) {
  const archive = new JSZip();
  for (const [name, text] of Object.entries(files)) archive.file(name, text);
  const bytes = await archive.generateAsync({ type: "uint8array" });
  if (isTauri()) {
    const path = await invoke<string | null>("export_zip", {
      bytes: Array.from(bytes),
    });
    return path ? "已导出 · " + path : "已取消导出";
  }
  return save(bytes, "DevBox.zip");
}
