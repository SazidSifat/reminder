import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default("postgresql://daily_noor:daily_noor_dev@localhost:5433/daily_noor?schema=public"),
  AUTH_SECRET: z.string().min(16).default("dev-daily-noor-secret-key-32-chars-minimum-123456"),
  ADMIN_EMAIL: z.string().email().default("admin@dailynoor.local"),
  ADMIN_PASSWORD: z.string().min(8).default("DailyNoorAdmin123!"),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(""),
  TELEGRAM_ADMIN_CHAT_ID: z.string().optional().default(""),
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_TIMEZONE: z.string().default("Asia/Dhaka"),
  TELEGRAM_MODE: z.enum(["mock", "live"]).default("mock"),
  AUTOMATION_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  R2_ACCOUNT_ID: z.string().optional().default(""),
  R2_ACCESS_KEY_ID: z.string().optional().default(""),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(""),
  R2_BUCKET_NAME: z.string().optional().default(""),
  R2_PUBLIC_URL: z.string().optional().default(""),
  DUA_AUDIO_API_URL: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().optional().default("gemini-2.5-flash"),
  AI_PROVIDER: z.enum(["auto", "gemini", "openai"]).optional().default("auto"),
  AI_API_KEY: z.string().optional().default(""),
  AI_BASE_URL: z.string().optional().default("https://api.openai.com/v1"),
  AI_MODEL: z.string().optional().default("gpt-4o-mini"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type AppEnv = z.infer<typeof envSchema>;

export function getEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment variables: ${parsed.error.message}`);
  }
  return parsed.data;
}

export function isTelegramLiveEnabled(): boolean {
  const env = getEnv();
  return env.TELEGRAM_MODE === "live" && env.TELEGRAM_BOT_TOKEN.trim().length > 0 && env.NODE_ENV !== "test";
}

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim()
  );
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.AI_API_KEY?.trim());
}

export function getActiveAiProvider(): {
  provider: "gemini" | "openai" | "none";
  model: string;
} {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const aiKey = process.env.AI_API_KEY?.trim();
  const explicit = process.env.AI_PROVIDER?.trim();
  if (
    geminiKey ||
    explicit === "gemini" ||
    (aiKey && (aiKey.startsWith("AIza") || aiKey.startsWith("AQ.")))
  ) {
    if (geminiKey || aiKey) {
      return {
        provider: "gemini",
        model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
      };
    }
  }
  if (aiKey) {
    return {
      provider: "openai",
      model: process.env.AI_MODEL?.trim() || "gpt-4o-mini",
    };
  }
  return { provider: "none", model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash" };
}
