import { ConflictPolicy, Content, ContentSelectionMode, ContentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface MatchableContent extends Content {
  tags: Array<{ tag: { slug: string; name: string } }>;
}

export interface MatchableEvent {
  id: string;
  name: string;
  priority: number;
  topicTags: string[];
  contentSelectionMode: ContentSelectionMode;
  assignedContents: Array<{
    sortOrder: number;
    content: MatchableContent;
  }>;
}

export function selectBestContentForEvent(
  event: MatchableEvent,
  approvedContents: MatchableContent[],
  options: { duplicateAvoidanceDays?: number; now?: Date } = {}
): { content: MatchableContent | null; reason?: string } {
  const now = options.now ?? new Date();
  const avoidanceDays = options.duplicateAvoidanceDays ?? 14;
  const avoidanceCutoff = new Date(now.getTime() - avoidanceDays * 86400000);

  // Filter strictly to APPROVED content
  const assignedApproved = event.assignedContents
    .map((ac) => ac.content)
    .filter((c) => c.status === ContentStatus.APPROVED);

  if (event.contentSelectionMode === ContentSelectionMode.MANUAL) {
    if (assignedApproved.length === 0) {
      return {
        content: null,
        reason: `Event "${event.name}" is in MANUAL mode but has no APPROVED assigned content.`,
      };
    }
    const fresh = assignedApproved.find((c) => !c.lastDeliveredAt || c.lastDeliveredAt < avoidanceCutoff);
    return { content: fresh ?? assignedApproved[0]! };
  }

  if (event.contentSelectionMode === ContentSelectionMode.HYBRID && assignedApproved.length > 0) {
    const fresh = assignedApproved.find((c) => !c.lastDeliveredAt || c.lastDeliveredAt < avoidanceCutoff);
    if (fresh) return { content: fresh };
  }

  // TOPIC_MATCH (or HYBRID fallback when no fresh assigned content)
  const eventTags = new Set(event.topicTags.map((t) => t.toLowerCase()));
  const eligible = approvedContents.filter((c) => c.status === ContentStatus.APPROVED);

  const scored = eligible
    .map((content) => {
      const contentTagSlugs = content.tags.map((t) => t.tag.slug.toLowerCase());
      const contentTagNames = content.tags.map((t) => t.tag.name.toLowerCase());
      const allContentTags = new Set([...contentTagSlugs, ...contentTagNames]);

      let overlap = 0;
      for (const et of eventTags) {
        if (allContentTags.has(et)) overlap += 1;
      }

      const isRecentlyDelivered = Boolean(
        content.lastDeliveredAt && content.lastDeliveredAt >= avoidanceCutoff
      );

      return {
        content,
        overlap,
        isRecentlyDelivered,
        lastDeliveredTs: content.lastDeliveredAt ? content.lastDeliveredAt.getTime() : 0,
      };
    })
    .filter((item) => (eventTags.size > 0 ? item.overlap > 0 : true));

  if (scored.length === 0) {
    return {
      content: null,
      reason: `No APPROVED content matches topic tags [${event.topicTags.join(", ")}] for event "${event.name}".`,
    };
  }

  // Deterministic ranking:
  // 1. Not recently delivered first
  // 2. Higher tag overlap score
  // 3. Lower deliveryCount
  // 4. Oldest (or null) lastDeliveredAt
  // 5. Stable ID tie-breaker
  scored.sort((a, b) => {
    if (a.isRecentlyDelivered !== b.isRecentlyDelivered) {
      return a.isRecentlyDelivered ? 1 : -1;
    }
    if (a.overlap !== b.overlap) {
      return b.overlap - a.overlap;
    }
    if (a.content.deliveryCount !== b.content.deliveryCount) {
      return a.content.deliveryCount - b.content.deliveryCount;
    }
    if (a.lastDeliveredTs !== b.lastDeliveredTs) {
      return a.lastDeliveredTs - b.lastDeliveredTs;
    }
    return a.content.id.localeCompare(b.content.id);
  });

  return { content: scored[0]!.content };
}

export function resolveEventConflicts<T extends { id: string; priority: number; name: string }>(
  events: T[],
  policy: ConflictPolicy
): T[] {
  if (events.length <= 1) return events;

  const sorted = [...events].sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));

  switch (policy) {
    case ConflictPolicy.HIGHEST_PRIORITY:
      return sorted.slice(0, 1);
    case ConflictPolicy.SEND_ALL:
    case ConflictPolicy.COMBINE:
      return sorted;
    default:
      return sorted.slice(0, 1);
  }
}

export async function getAllApprovedContents(): Promise<MatchableContent[]> {
  return prisma.content.findMany({
    where: { status: ContentStatus.APPROVED },
    include: { tags: { include: { tag: true } } },
  });
}
