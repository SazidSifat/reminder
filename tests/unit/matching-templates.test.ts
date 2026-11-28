import { describe, expect, it } from "vitest";
import { ConflictPolicy, ContentSelectionMode, ContentStatus, ContentType } from "@prisma/client";
import {
  MatchableContent,
  MatchableEvent,
  resolveEventConflicts,
  selectBestContentForEvent,
} from "@/modules/matching/service";
import {
  escapeTelegramHtml,
  renderTemplateMessage,
  validateTemplatePlaceholders,
} from "@/modules/templates/service";

function makeContent(overrides: Partial<MatchableContent> & { tagSlugs?: string[] } = {}): MatchableContent {
  const { tagSlugs = [], ...rest } = overrides;
  return {
    id: "c-1",
    title: "Test Content",
    contentType: ContentType.QURAN_AYAT,
    arabicText: "الْحَمْدُ لِلَّهِ",
    translationBn: "সকল প্রশংসা আল্লাহর",
    translationEn: "All praise is due to Allah",
    reflection: "Gratitude brings barakah.",
    sourceReference: "Surah Al-Fatihah (1:2)",
    sourceUrl: null,
    surahNumber: 1,
    ayatRange: "2",
    hadithCollection: null,
    hadithReference: null,
    audioUrl: null,
    audioTitle: null,
    audioPerformer: null,
    status: ContentStatus.APPROVED,
    lastDeliveredAt: null,
    deliveryCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    tags: tagSlugs.map((slug) => ({ tag: { slug, name: slug } })),
    ...rest,
  };
}

describe("Content matching engine & templates", () => {
  it("enforces APPROVED status and excludes DRAFT/ARCHIVED items", () => {
    const draft = makeContent({ id: "c-draft", status: ContentStatus.DRAFT, tagSlugs: ["gratitude"] });
    const archived = makeContent({
      id: "c-arch",
      status: ContentStatus.ARCHIVED,
      tagSlugs: ["gratitude"],
    });

    const event: MatchableEvent = {
      id: "ev-1",
      name: "Gratitude Day",
      priority: 50,
      topicTags: ["gratitude"],
      contentSelectionMode: ContentSelectionMode.TOPIC_MATCH,
      assignedContents: [],
    };

    const result = selectBestContentForEvent(event, [draft, archived]);
    expect(result.content).toBeNull();
    expect(result.reason).toContain("No APPROVED content");
  });

  it("prefers higher topic overlap and avoids recently delivered content", () => {
    const recent = makeContent({
      id: "c-recent",
      tagSlugs: ["ramadan", "fasting"],
      lastDeliveredAt: new Date(Date.now() - 2 * 86400000), // 2 days ago
      deliveryCount: 1,
    });
    const fresh = makeContent({
      id: "c-fresh",
      tagSlugs: ["ramadan"],
      lastDeliveredAt: null,
      deliveryCount: 0,
    });

    const event: MatchableEvent = {
      id: "ev-ramadan",
      name: "Ramadan",
      priority: 100,
      topicTags: ["ramadan", "fasting"],
      contentSelectionMode: ContentSelectionMode.TOPIC_MATCH,
      assignedContents: [],
    };

    const result = selectBestContentForEvent(event, [recent, fresh], { duplicateAvoidanceDays: 14 });
    expect(result.content?.id).toBe("c-fresh");
  });

  it("applies conflict policies deterministically", () => {
    const events = [
      { id: "1", priority: 40, name: "Low" },
      { id: "2", priority: 95, name: "High" },
      { id: "3", priority: 70, name: "Medium" },
    ];
    expect(resolveEventConflicts(events, ConflictPolicy.HIGHEST_PRIORITY).map((e) => e.id)).toEqual([
      "2",
    ]);
    expect(resolveEventConflicts(events, ConflictPolicy.SEND_ALL).map((e) => e.id)).toEqual([
      "2",
      "3",
      "1",
    ]);
  });

  it("removes empty sections, escapes HTML, and validates placeholders", () => {
    const tpl = `🌙 {{event_name}}

{{arabic_text}}

{{translation_bn}}

📖 Reference:
{{reference}}

💡 Reflection:
{{reflection}}

— Daily Noor`;

    const rendered = renderTemplateMessage(
      tpl,
      {
        event_name: "Jumu'ah <Special>",
        arabic_text: "",
        translation_bn: "জুমার মোবারক",
        reference: "",
        reflection: "Send salawat.",
      },
      { language: "bn", escapeHtml: true }
    );

    expect(rendered).toContain("Jumu'ah &lt;Special&gt;");
    expect(rendered).not.toContain("Reference:");
    expect(rendered).toContain("💡 Reflection:\nSend salawat.");
    expect(escapeTelegramHtml("A & B <C>")).toBe("A &amp; B &lt;C&gt;");

    expect(validateTemplatePlaceholders("{{event_name}} {{unknown_var}}").unsupported).toEqual([
      "unknown_var",
    ]);
  });
});
