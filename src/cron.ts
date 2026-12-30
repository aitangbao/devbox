// 复用 cf-tools 的 5/6/7 字段及日期匹配规则，按时间单位推进。
type CronField =
  | { kind: "any" }
  | { kind: "unspecified" }
  | { kind: "lastDay" }
  | { kind: "values"; values: number[] };

interface ParsedCronExpression {
  seconds: CronField;
  minutes: CronField;
  hours: CronField;
  daysOfMonth: CronField;
  months: CronField;
  daysOfWeek: CronField;
  years?: CronField;
}

interface ParseFieldOptions {
  allowQuestionMark?: boolean;
  allowLastDay?: boolean;
  normalizeValue?: (value: number) => number;
}

function parseCronField(
  field: string,
  min: number,
  max: number,
  options: ParseFieldOptions = {},
): CronField {
  const normalizedField = field.trim();

  if (normalizedField === "*") {
    return { kind: "any" };
  }

  if (options.allowQuestionMark && normalizedField === "?") {
    return { kind: "unspecified" };
  }

  if (options.allowLastDay && normalizedField === "L") {
    return { kind: "lastDay" };
  }

  const normalizeValue = options.normalizeValue ?? ((value: number) => value);
  if (
    !/^(?:\d+|\*|\d+-\d+)(?:\/\d+)?(?:,(?:\d+|\*|\d+-\d+)(?:\/\d+)?)*$/.test(
      normalizedField,
    )
  )
    throw new Error("无效字段：" + field);
  for (const part of normalizedField.split(",")) {
    const range = part.split("/")[0];
    const bounds = range === "*" ? [] : range.split("-").map(Number);
    if (
      bounds.some((v) => v < min || v > max) ||
      (bounds.length === 2 && bounds[0] > bounds[1])
    )
      throw new Error("字段超出允许范围：" + field);
  }
  const values = new Set<number>();
  const parts = normalizedField.split(",");

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) throw new Error("表达式包含空列表项");

    if (part.includes("/")) {
      const [base, stepStr] = part.split("/");
      const step = parseInt(stepStr, 10);
      if (!step || Number.isNaN(step) || step <= 0) {
        throw new Error(`无效的步长字段：${part}`);
      }

      let start = min;
      let end = max;

      if (base && base !== "*") {
        if (base.includes("-")) {
          const [rangeStart, rangeEnd] = base.split("-").map(Number);
          start = rangeStart;
          end = rangeEnd;
        } else {
          start = parseInt(base, 10);
        }
      }

      if (Number.isNaN(start) || Number.isNaN(end)) {
        throw new Error(`无效的范围字段：${part}`);
      }

      for (let i = start; i <= end; i += step) {
        if (i >= min && i <= max) {
          values.add(normalizeValue(i));
        }
      }
      continue;
    }

    if (part.includes("-")) {
      const [start, end] = part.split("-").map(Number);
      if (Number.isNaN(start) || Number.isNaN(end)) {
        throw new Error(`无效的范围字段：${part}`);
      }
      for (let i = start; i <= end; i++) {
        if (i >= min && i <= max) {
          values.add(normalizeValue(i));
        }
      }
      continue;
    }

    const value = parseInt(part, 10);
    if (Number.isNaN(value)) {
      throw new Error(`无效的字段：${part}`);
    }
    if (value >= min && value <= max) {
      values.add(normalizeValue(value));
    }
  }

  if (values.size === 0) {
    throw new Error(`字段超出允许范围：${field}`);
  }

  return { kind: "values", values: Array.from(values).sort((a, b) => a - b) };
}

function parseCronExpression(expression: string): ParsedCronExpression {
  const fields = expression.trim().split(/\s+/);

  if (fields.length === 5) {
    const [minutes, hours, daysOfMonth, months, daysOfWeek] = fields;
    return {
      seconds: { kind: "values", values: [0] },
      minutes: parseCronField(minutes, 0, 59),
      hours: parseCronField(hours, 0, 23),
      daysOfMonth: parseCronField(daysOfMonth, 1, 31, {
        allowLastDay: true,
        allowQuestionMark: true,
      }),
      months: parseCronField(months, 1, 12),
      daysOfWeek: parseCronField(daysOfWeek, 0, 7, {
        allowQuestionMark: true,
        normalizeValue: (value) => (value === 7 ? 0 : value),
      }),
    };
  }

  if (fields.length === 6 || fields.length === 7) {
    const [seconds, minutes, hours, daysOfMonth, months, daysOfWeek, years] =
      fields;
    return {
      seconds: parseCronField(seconds, 0, 59),
      minutes: parseCronField(minutes, 0, 59),
      hours: parseCronField(hours, 0, 23),
      daysOfMonth: parseCronField(daysOfMonth, 1, 31, {
        allowLastDay: true,
        allowQuestionMark: true,
      }),
      months: parseCronField(months, 1, 12),
      daysOfWeek: parseCronField(daysOfWeek, 0, 7, {
        allowQuestionMark: true,
        normalizeValue: (value) => (value === 7 ? 0 : value),
      }),
      years: years ? parseCronField(years, 1970, 2099) : undefined,
    };
  }

  throw new Error("Cron 表达式必须是 5 个字段，或 Quartz 风格的 6/7 个字段");
}

function isDayFieldRestricted(field: CronField): boolean {
  return field.kind === "values" || field.kind === "lastDay";
}

function matchesField(field: CronField, value: number, date: Date): boolean {
  if (field.kind === "any" || field.kind === "unspecified") {
    return true;
  }

  if (field.kind === "lastDay") {
    return (
      value === new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
    );
  }

  return field.values.includes(value);
}

export function getNextExecutions(expression: string, count: number): Date[] {
  const parsed = parseCronExpression(expression);
  const results: Date[] = [];
  const now = new Date();
  const cursor = new Date(now.getTime() + 1000);
  cursor.setMilliseconds(0);

  const maxSearch = new Date(2100, 0, 1);

  while (results.length < count && cursor <= maxSearch) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth() + 1;
    const dayOfMonth = cursor.getDate();
    const dayOfWeek = cursor.getDay();
    const hour = cursor.getHours();
    const minute = cursor.getMinutes();
    const second = cursor.getSeconds();

    if (parsed.years && !matchesField(parsed.years, year, cursor)) {
      cursor.setFullYear(year + 1, 0, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!matchesField(parsed.months, month, cursor)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    const dayOfMonthMatches = matchesField(
      parsed.daysOfMonth,
      dayOfMonth,
      cursor,
    );
    const dayOfWeekMatches = matchesField(parsed.daysOfWeek, dayOfWeek, cursor);
    const dayOfMonthRestricted = isDayFieldRestricted(parsed.daysOfMonth);
    const dayOfWeekRestricted = isDayFieldRestricted(parsed.daysOfWeek);

    let dayMatches = true;
    if (dayOfMonthRestricted && dayOfWeekRestricted) {
      dayMatches = dayOfMonthMatches || dayOfWeekMatches;
    } else if (dayOfMonthRestricted) {
      dayMatches = dayOfMonthMatches;
    } else if (dayOfWeekRestricted) {
      dayMatches = dayOfWeekMatches;
    }

    if (!dayMatches) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!matchesField(parsed.hours, hour, cursor)) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }

    if (!matchesField(parsed.minutes, minute, cursor)) {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      continue;
    }

    if (!matchesField(parsed.seconds, second, cursor)) {
      cursor.setSeconds(cursor.getSeconds() + 1, 0);
      continue;
    }

    results.push(new Date(cursor.getTime()));
    cursor.setSeconds(cursor.getSeconds() + 1, 0);
  }

  return results;
}
