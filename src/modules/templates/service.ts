import { TemplateType } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const SUPPORTED_PLACEHOLDERS = [
  "event_name",
  "hijri_date",
  "gregorian_date",
  "title",
  "arabic_text",
  "translation_bn",
  "translation_en",
  "reflection",
  "reference",
] as const;

export type TemplatePlaceholder = (typeof SUPPORTED_PLACEHOLDERS)[number];

export interface TemplateContext {
  event_name?: string | null;
  hijri_date?: string | null;
  gregorian_date?: string | null;
  title?: string | null;
  arabic_text?: string | null;
  translation_bn?: string | null;
  translation_en?: string | null;
  reflection?: string | null;
  reference?: string | null;
}

export function escapeTelegramHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function extractPlaceholders(templateBody: string): string[] {
  const matches = templateBody.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g);
  return Array.from(new Set(Array.from(matches, (m) => m[1] ?? "")));
}

export function validateTemplatePlaceholders(templateBody: string): {
  valid: boolean;
  unsupported: string[];
} {
  const used = extractPlaceholders(templateBody);
  const supported = new Set<string>(SUPPORTED_PLACEHOLDERS);
  const unsupported = used.filter((p) => !supported.has(p));
  return { valid: unsupported.length === 0, unsupported };
}

/**
 * Renders a message template safely, removing sections whose placeholder value is empty,
 * collapsing excessive blank lines, and honoring language preference when requested.
 */
export function renderTemplateMessage(
  templateBody: string,
  context: TemplateContext,
  options: { language?: string; escapeHtml?: boolean } = {}
): string {
  const lang = options.language ?? "both";
  const shouldEscape = options.escapeHtml ?? false;

  const clean = (val?: string | null) => {
    const trimmed = val?.trim() ?? "";
    if (!trimmed) return "";
    return shouldEscape ? escapeTelegramHtml(trimmed) : trimmed;
  };

  const values: Record<string, string> = {
    event_name: clean(context.event_name),
    hijri_date: clean(context.hijri_date),
    gregorian_date: clean(context.gregorian_date),
    title: clean(context.title),
    arabic_text: clean(context.arabic_text),
    translation_bn: lang === "en" ? "" : clean(context.translation_bn),
    translation_en: lang === "bn" ? "" : clean(context.translation_en),
    reflection: clean(context.reflection),
    reference: clean(context.reference),
  };

  // Fallback: if chosen language translation is empty, use whichever translation exists
  if (!values.translation_bn && !values.translation_en) {
    values.translation_bn = clean(context.translation_bn);
    values.translation_en = clean(context.translation_en);
  }

  // Split into paragraph blocks separated by blank lines so labeled blocks like
  // "📖 Reference:\n{{reference}}" are removed cleanly when {{reference}} is empty.
  const blocks = templateBody.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const renderedBlocks: string[] = [];

  for (const block of blocks) {
    const blockPlaceholders = extractPlaceholders(block);
    let updatedBlock = block;
    let hasNonEmptyReplacement = false;

    for (const ph of blockPlaceholders) {
      const val = values[ph] ?? "";
      if (val.length > 0) {
        hasNonEmptyReplacement = true;
      }
      updatedBlock = updatedBlock.replace(new RegExp(`\\{\\{\\s*${ph}\\s*\\}\\}`, "g"), val);
    }

    // If this block contained placeholders and ALL of them resolved to empty, drop the entire block
    if (blockPlaceholders.length > 0 && !hasNonEmptyReplacement) {
      continue;
    }

    // Strip lines within a multi-line block that had placeholders and became empty
    const filteredLines = updatedBlock
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l, idx, arr) => {
        if (l.trim() !== "") return true;
        // keep single internal blank line only if surrounded by non-empty lines
        return idx > 0 && idx < arr.length - 1;
      });

    const joined = filteredLines.join("\n").trim();
    if (joined) {
      renderedBlocks.push(joined);
    }
  }

  return renderedBlocks.join("\n\n").trim();
}

export async function getTemplateByType(type: TemplateType): Promise<string> {
  const tpl = await prisma.messageTemplate.findFirst({
    where: { type },
    orderBy: { isDefault: "desc" },
  });
  if (tpl) return tpl.body;

  return `🌙 {{event_name}}

{{hijri_date}}

{{title}}

{{arabic_text}}

{{translation_bn}}

{{translation_en}}

📖 Reference:
{{reference}}

💡 Reflection:
{{reflection}}

— Daily Noor`;
}

export function splitTelegramMessage(text: string, maxLength = 4096): string[] {
  if (text.length <= maxLength) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    let splitIdx = remaining.lastIndexOf("\n\n", maxLength);
    if (splitIdx < maxLength * 0.4) {
      splitIdx = remaining.lastIndexOf("\n", maxLength);
    }
    if (splitIdx < maxLength * 0.4) {
      splitIdx = maxLength;
    }
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }
  return chunks;
}
