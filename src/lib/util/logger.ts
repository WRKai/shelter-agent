type Level = "info" | "warn" | "error" | "debug";

function emit(level: Level, msg: string, meta?: Record<string, unknown>) {
  const line = meta ? `${msg} ${JSON.stringify(meta)}` : msg;
  if (level === "error") console.error(`[${level}] ${line}`);
  else if (level === "warn") console.warn(`[${level}] ${line}`);
  else console.log(`[${level}] ${line}`);
}

export const log = {
  info: (m: string, meta?: Record<string, unknown>) => emit("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => emit("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => emit("error", m, meta),
  debug: (m: string, meta?: Record<string, unknown>) => emit("debug", m, meta),
};
