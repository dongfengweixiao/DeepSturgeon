export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatMinutes(totalSeconds: number): string {
  const mins = Math.round(Math.max(0, totalSeconds) / 60);
  if (mins <= 0) return "";
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
  }
  return `${mins} 分钟`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "未知";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
}

export function formatBitrate(bps: number): string {
  if (!bps || bps <= 0) return "";
  if (bps >= 1_000_000) {
    return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  }
  return `${Math.round(bps / 1000)} Kbps`;
}

export function formatLanguage(code?: string): string {
  if (!code) return "未知语言";
  const lower = code.toLowerCase();
  const map: Record<string, string> = {
    zh: "中文",
    chi: "中文",
    zho: "中文",
    "zh-cn": "简体中文",
    "zh-tw": "繁体中文",
    en: "英语",
    eng: "英语",
    ja: "日语",
    jpn: "日语",
    ko: "韩语",
    kor: "韩语",
    fr: "法语",
    fre: "法语",
    de: "德语",
    ger: "德语",
    es: "西班牙语",
    ru: "俄语",
    und: "默认",
  };
  return map[lower] ?? code.toUpperCase();
}
