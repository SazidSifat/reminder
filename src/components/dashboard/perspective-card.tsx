"use client";

import * as React from "react";
import { Music, Send, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface PerspectivePayload {
  perspective: {
    gregorianDate: string;
    hijriDateLabel: string;
    weekday: string;
    theme: string;
    philosophy: string;
    wishesMessage: string;
    recommendedTags: string[];
  };
  recommendedAyat: { id: string; title: string; sourceReference: string | null } | null;
  recommendedSurah: { id: string; title: string; sourceReference: string | null } | null;
  recommendedAudio: {
    id: string;
    title: string;
    performer: string | null;
    storageProvider: string;
    audioUrl: string;
  } | null;
  audioUrl: string | null;
  renderedMessage: string;
  usedAi: boolean;
  aiRationale: string | null;
}

export function PerspectiveRecommendationCard() {
  const [data, setData] = React.useState<PerspectivePayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);

  const loadRecommendation = React.useCallback(async (forceAi?: boolean) => {
    setLoading(true);
    try {
      const qs = forceAi !== undefined ? `?useAi=${forceAi}` : "";
      const res = await fetch(`/api/perspective${qs}`);
      const json = await res.json();
      if (json.ok) setData(json.data);
    } catch {
      // ignore initial dashboard silent fallback
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRecommendation();
  }, [loadRecommendation]);

  async function sendToAdminTest() {
    if (!data) return;
    setSending(true);
    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: data.perspective.theme,
          contentId: data.recommendedAyat?.id || data.recommendedSurah?.id || null,
          messageBody: data.perspective.wishesMessage,
          audioUrl: data.audioUrl || null,
          audioTitle: data.recommendedAudio?.title || data.perspective.theme,
          audioPerformer: data.recommendedAudio?.performer || null,
          targetMode: "ADMIN_TEST",
          action: "TEST_ADMIN",
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to send test package");
      toast.success("Daily perspective package queued for Admin Test Chat");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Configure Admin Test Chat ID in Settings");
    } finally {
      setSending(false);
    }
  }

  if (loading && !data) {
    return null;
  }
  if (!data) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" /> Daily Perspective & Smart Recommendation
            </CardTitle>
            <Badge variant={data.usedAi ? "default" : "outline"}>
              {data.usedAi ? "AI Matched + Wishes" : "Calendar Tag Engine"}
            </Badge>
          </div>
          <CardDescription className="mt-1">
            {data.perspective.theme} — {data.perspective.philosophy}
          </CardDescription>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void loadRecommendation(true)}>
            <Wand2 className="h-3.5 w-3.5" /> Match with AI / Refresh
          </Button>
          <Button size="sm" onClick={sendToAdminTest} disabled={sending}>
            <Send className="h-3.5 w-3.5" /> {sending ? "Sending..." : "Test Today's Package"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 text-sm">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Day&apos;s Wishes Message
            </div>
            <p className="mt-1 whitespace-pre-wrap text-foreground">{data.perspective.wishesMessage}</p>
          </div>

          <div className="flex flex-wrap gap-1">
            {data.perspective.recommendedTags.map((t) => (
              <Badge key={t} variant="outline">
                #{t}
              </Badge>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-border p-2.5">
              <div className="font-semibold text-muted-foreground">Recommended Ayat</div>
              <div className="mt-0.5 font-medium text-foreground">
                {data.recommendedAyat?.title || "No approved Ayat tagged"}
              </div>
              {data.recommendedAyat?.sourceReference && (
                <div className="text-muted-foreground">{data.recommendedAyat.sourceReference}</div>
              )}
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <div className="font-semibold text-muted-foreground">Recommended Surah / Dua</div>
              <div className="mt-0.5 font-medium text-foreground">
                {data.recommendedSurah?.title || "No approved Surah/Dua tagged"}
              </div>
              {data.recommendedSurah?.sourceReference && (
                <div className="text-muted-foreground">{data.recommendedSurah.sourceReference}</div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {data.recommendedAudio ? (
            <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-primary">
                  <Music className="h-3.5 w-3.5" /> Matched Audio: {data.recommendedAudio.title}
                </span>
                <Badge variant="outline">{data.recommendedAudio.storageProvider}</Badge>
              </div>
              {data.recommendedAudio.performer && (
                <div className="text-xs text-muted-foreground">
                  Reciter: {data.recommendedAudio.performer}
                </div>
              )}
              <audio controls preload="none" src={data.recommendedAudio.audioUrl} className="h-8 w-full" />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
              Upload tagged Surah / Tilawat / Dua audio in Content Library to automatically pair audio with each day&apos;s theme.
            </div>
          )}

          {data.aiRationale && (
            <div className="rounded-lg border border-border p-2.5 text-xs text-muted-foreground">
              <strong>AI Match Note:</strong> {data.aiRationale}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
