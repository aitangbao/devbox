export const formats = ["JSON", "YAML", "XML", "TOML", "CSV", "Properties"];
export function detect(text: string) {
  const s = text.trim();
  if (s.startsWith("<")) return "XML";
  if (/^\[.+\]\s*\n\w+\s*=/.test(s)) return "TOML";
  if (/^[\[{]/.test(s)) return "JSON";
  if (/^[^\n,]+,/.test(s) && s.includes("\n")) return "CSV";
  if (/^[\w.-]+\s*=/.test(s)) return "Properties";
  return "YAML";
}
