const SECRET_KEYS = [
  "token",
  "password",
  "secret",
  "authorization",
  "cookie",
  "database_url",
  "telegram_bot_token",
  "auth_secret",
  "api_key",
  "access_key",
  "r2_secret",
];

function redactString(input: string): string {
  // Redact Telegram bot token patterns (digits:alphanumeric_dash_underscore)
  let output = input.replace(/\b\d{6,12}:[A-Za-z0-9_-]{20,}\b/g, "[REDACTED_TOKEN]");
  // Redact postgres connection strings with passwords
  output = output.replace(/(postgresql:\/\/[^:]+:)([^@]+)(@)/gi, "$1[REDACTED]$3");
  return output;
}

export function redactSecrets(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[MaxDepth]";
  if (typeof value === "string") return redactString(value);
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      if (SECRET_KEYS.some((sk) => lower.includes(sk))) {
        result[key] = "[REDACTED]";
      } else {
        result[key] = redactSecrets(val, depth + 1);
      }
    }
    return result;
  }
  return value;
}

function log(level: "info" | "warn" | "error", message: string, meta?: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: redactString(message),
    ...(meta ? { meta: redactSecrets(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (msg: string, meta?: Record<string, unknown>) => log("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => log("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => log("error", msg, meta),
};
