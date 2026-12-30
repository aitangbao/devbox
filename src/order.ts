// 过滤失效及重复标识，并将新增工具追加到已有顺序末尾。
export function normalizeOrder(
  saved: unknown,
  ids: readonly string[],
): string[] {
  const values = Array.isArray(saved) ? saved : [];
  return [
    ...new Set([
      ...values.filter(
        (id): id is string => typeof id === "string" && ids.includes(id),
      ),
      ...ids,
    ]),
  ];
}

// 只重排当前可见工具所占的槽位，隐藏和其他分类的工具保留原位置。
export function moveVisible(
  order: readonly string[],
  visible: readonly string[],
  from: string,
  to: string,
): string[] {
  const start = visible.indexOf(from);
  const end = visible.indexOf(to);
  if (start < 0 || end < 0 || start === end) return [...order];
  const moved = [...visible];
  moved.splice(end, 0, moved.splice(start, 1)[0]);
  const slots = new Set(visible);
  let index = 0;
  return order.map((id) => (slots.has(id) ? moved[index++] : id));
}
