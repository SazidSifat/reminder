"use client";

import * as React from "react";
import { Eye, Music, Plus, RefreshCw, Send, Wand2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AudioAttachmentField } from "@/components/forms/audio-attachment-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface BroadcastItem {
  id: string;
  title: string;
  messageBody: string;
  status: string;
  targetMode: string;
  scheduledFor: string | null;
  estimatedRecipients: number;
  sentCount: number;
  failedCount: number;
  readCount: number;
  createdAt: string;
}

interface BroadcastDetail extends BroadcastItem {
  deliveryLogs: Array<{
    id: string;
    telegramChatId: string;
    status: string;
    errorMessage: string | null;
    deliveredAt: string;
    subscriber: { username: string | null; firstName: string | null } | null;
  }>;
  acknowledgments: Array<{
    id: string;
    telegramChatId: string;
    createdAt: string;
    subscriber: { username: string | null; firstName: string | null } | null;
  }>;
}

export default function BroadcastsPage() {
  const [items, setItems] = React.useState<BroadcastItem[]>([]);
  const [activeSubscribers, setActiveSubscribers] = React.useState(0);
  const [approvedContents, setApprovedContents] = React.useState<
    Array<{ id: string; title: string; audioUrl: string | null; audioTitle: string | null; audioPerformer: string | null }>
  >([]);
  const [loading, setLoading] = React.useState(true);

  const [composerOpen, setComposerOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [messageBody, setMessageBody] = React.useState("");
  const [contentId, setContentId] = React.useState("");
  const [audioUrl, setAudioUrl] = React.useState("");
  const [audioTitle, setAudioTitle] = React.useState("");
  const [audioPerformer, setAudioPerformer] = React.useState("");
  const [audioTags, setAudioTags] = React.useState<string[]>([]);
  const [generatingFromAudio, setGeneratingFromAudio] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");
  const [scheduledFor, setScheduledFor] = React.useState("");
  const [previewText, setPreviewText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [confirmLiveAction, setConfirmLiveAction] = React.useState<"SEND_NOW" | "SCHEDULE" | null>(null);
  const [detail, setDetail] = React.useState<BroadcastDetail | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, cRes] = await Promise.all([
        fetch("/api/broadcasts"),
        fetch("/api/content?status=APPROVED&pageSize=100"),
      ]);
      const bJson = await bRes.json();
      const cJson = await cRes.json();
      if (bJson.ok) {
        setItems(bJson.data.items);
        setActiveSubscribers(bJson.data.activeSubscriberCount);
      }
      if (cJson.ok) {
        setApprovedContents(cJson.data.items);
      }
    } catch {
      toast.error("Failed to load broadcasts");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  React.useEffect(() => {
    if (!composerOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/broadcasts/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title || "Broadcast Announcement",
            messageBody,
            contentId: contentId || null,
          }),
        });
        const json = await res.json();
        if (json.ok) {
          setPreviewText(json.data.preview);
          setActiveSubscribers(json.data.estimatedRecipients);
        }
      } catch {
        // ignore transient preview error
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [composerOpen, title, messageBody, contentId]);

  async function submitBroadcast(
    action: "DRAFT" | "SEND_NOW" | "SCHEDULE" | "TEST_ADMIN",
    confirmLiveBroadcast = false
  ) {
    setSubmitting(true);
    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          messageBody,
          contentId: contentId || null,
          audioUrl: audioUrl || null,
          audioTitle: audioTitle || null,
          audioPerformer: audioPerformer || null,
          linkUrl: linkUrl || null,
          targetMode: action === "TEST_ADMIN" ? "ADMIN_TEST" : "ALL_ACTIVE",
          action,
          scheduledFor:
            action === "SCHEDULE" && scheduledFor ? new Date(scheduledFor).toISOString() : null,
          confirmLiveBroadcast,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to process broadcast");

      toast.success(
        action === "DRAFT"
          ? "Saved as draft"
          : action === "TEST_ADMIN"
            ? "Queued test broadcast to admin chat"
            : action === "SCHEDULE"
              ? "Broadcast scheduled"
              : "Broadcast queued for delivery"
      );
      setConfirmLiveAction(null);
      setComposerOpen(false);
      setTitle("");
      setMessageBody("");
      setContentId("");
      setAudioUrl("");
      setAudioTitle("");
      setAudioPerformer("");
      setAudioTags([]);
      setLinkUrl("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Broadcast failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGenerateFromAudio() {
    if (!audioUrl && !audioTitle) {
      toast.error("Select or upload an audio file first.");
      return;
    }
    setGeneratingFromAudio(true);
    try {
      const res = await fetch("/api/broadcasts/generate-from-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioUrl: audioUrl || null,
          audioTitle: audioTitle || null,
          audioPerformer: audioPerformer || null,
          tags: audioTags,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to generate message");
      setTitle(json.data.title);
      setMessageBody(json.data.messageBody);
      if (json.data.contentId) setContentId(json.data.contentId);
      if (json.data.tags) setAudioTags(json.data.tags);
      toast.success(
        json.data.usedAi
          ? "Generated broadcast message with AI from audio tags"
          : "Generated broadcast message from audio tags"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate message");
    } finally {
      setGeneratingFromAudio(false);
    }
  }

  async function openDetails(id: string) {
    try {
      const res = await fetch(`/api/broadcasts/${id}`);
      const json = await res.json();
      if (json.ok) setDetail(json.data);
    } catch {
      toast.error("Failed to load broadcast details");
    }
  }

  async function handleCancel(id: string) {
    try {
      const res = await fetch(`/api/broadcasts/${id}`, { method: "PATCH" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success("Broadcast cancelled");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel broadcast");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Broadcasts</h2>
          <p className="text-sm text-muted-foreground">
            Send announcements or curated reminders to all {activeSubscribers} active subscribers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button onClick={() => setComposerOpen(true)}>
            <Plus className="h-4 w-4" /> New Broadcast
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Send}
          title="No broadcasts yet"
          description="Compose a broadcast announcement with live Telegram preview before publishing."
          action={<Button onClick={() => setComposerOpen(true)}>Create Broadcast</Button>}
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Title</th>
                    <th className="py-2 pr-4 font-medium">Target</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Progress</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {items.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium">{b.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(b.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">{b.targetMode}</td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            b.status === "COMPLETED"
                              ? "success"
                              : b.status === "FAILED" || b.status === "PARTIALLY_FAILED"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {b.sentCount} sent · {b.readCount} Ameen/Read · {b.failedCount} failed (est.{" "}
                        {b.estimatedRecipients})
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openDetails(b.id)}>
                            <Eye className="h-3.5 w-3.5" /> Details
                          </Button>
                          {(b.status === "SCHEDULED" || b.status === "PROCESSING") && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => handleCancel(b.id)}
                            >
                              <XCircle className="h-3.5 w-3.5" /> Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Composer Dialog */}
      <Dialog
        open={composerOpen}
        onOpenChange={setComposerOpen}
        title="Compose Broadcast"
        description={`Estimated live recipients: ${activeSubscribers} active subscribers`}
        maxWidth="max-w-3xl"
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-title">Broadcast Title</Label>
              <Input
                id="b-title"
                required
                placeholder="e.g., Ramadan Mubarak Announcement"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="b-content">Attach Approved Content (optional)</Label>
              <Select
                id="b-content"
                value={contentId}
                onChange={(e) => {
                  const selectedId = e.target.value;
                  setContentId(selectedId);
                  const found = approvedContents.find((c) => c.id === selectedId);
                  if (found?.audioUrl) {
                    setAudioUrl(found.audioUrl);
                    setAudioTitle(found.audioTitle || found.title);
                    setAudioPerformer(found.audioPerformer || "");
                  }
                }}
              >
                <option value="">Custom message only</option>
                {approvedContents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {c.audioUrl ? "(Audio)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="b-body">Message / Caption Body (optional if audio attached)</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generatingFromAudio || (!audioUrl && !audioTitle)}
                  onClick={handleGenerateFromAudio}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {generatingFromAudio ? "Generating..." : "Generate from Audio Tags"}
                </Button>
              </div>
              <Textarea
                id="b-body"
                rows={4}
                placeholder="Write your announcement, reflection, or audio caption..."
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="b-link">Optional Link URL</Label>
              <Input
                id="b-link"
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
            </div>

            <AudioAttachmentField
              idPrefix="b-audio"
              audioUrl={audioUrl}
              audioTitle={audioTitle}
              audioPerformer={audioPerformer}
              onChange={(next) => {
                setAudioUrl(next.audioUrl);
                setAudioTitle(next.audioTitle);
                setAudioPerformer(next.audioPerformer);
                setAudioTags(next.tags ?? []);
              }}
            />

            <div className="space-y-1.5">
              <Label htmlFor="b-sched">Schedule For Later (optional)</Label>
              <Input
                id="b-sched"
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
              />
            </div>
          </div>

          <Card className="bg-muted/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Telegram Live Preview</CardTitle>
              <CardDescription>Empty sections are automatically removed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {audioUrl && (
                <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                    <Music className="h-3.5 w-3.5" />
                    <span>{audioTitle || title || "Audio Attachment"}</span>
                    {audioPerformer && <span className="text-muted-foreground">· {audioPerformer}</span>}
                  </div>
                  <audio controls preload="none" src={audioUrl} className="w-full h-9" />
                </div>
              )}
              <div className="min-h-[200px] whitespace-pre-wrap rounded-xl border border-border bg-card p-4 text-sm leading-relaxed">
                {previewText || "Type a title and message or attach audio to preview..."}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting || !title || (!messageBody && !audioUrl && !contentId)}
            onClick={() => void submitBroadcast("DRAFT")}
          >
            Save Draft
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting || !title || (!messageBody && !audioUrl && !contentId)}
            onClick={() => void submitBroadcast("TEST_ADMIN")}
          >
            Send to Admin Test Chat
          </Button>
          {scheduledFor && (
            <Button
              type="button"
              variant="secondary"
              disabled={submitting || !title || (!messageBody && !audioUrl && !contentId)}
              onClick={() => setConfirmLiveAction("SCHEDULE")}
            >
              Schedule Broadcast
            </Button>
          )}
          <Button
            type="button"
            disabled={submitting || !title || (!messageBody && !audioUrl && !contentId)}
            onClick={() => setConfirmLiveAction("SEND_NOW")}
          >
            <Send className="h-4 w-4" /> Send Now ({activeSubscribers})
          </Button>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmLiveAction)}
        onOpenChange={(open) => !open && setConfirmLiveAction(null)}
        title="Confirm Live Broadcast"
        description={`You are about to ${
          confirmLiveAction === "SCHEDULE" ? "schedule" : "immediately send"
        } "${title}" to ${activeSubscribers} active Telegram subscriber(s). Please confirm.`}
        confirmLabel={confirmLiveAction === "SCHEDULE" ? "Confirm Schedule" : "Confirm & Send"}
        loading={submitting}
        onConfirm={() => submitBroadcast(confirmLiveAction ?? "SEND_NOW", true)}
      />

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => !open && setDetail(null)}
        title={detail?.title ?? "Broadcast Details"}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-xs">
              {detail.messageBody}
            </div>
            <div className="text-xs text-muted-foreground">
              Status: <strong>{detail.status}</strong> · Sent: {detail.sentCount} · Ameen/Read:{" "}
              <strong>{detail.readCount}</strong> · Failed: {detail.failedCount}
            </div>
            {detail.acknowledgments && detail.acknowledgments.length > 0 && (
              <div className="rounded-lg border border-border p-3 space-y-1.5">
                <div className="text-xs font-semibold text-primary">
                  Ameen / Read Acknowledgments ({detail.acknowledgments.length})
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1 text-xs">
                  {detail.acknowledgments.map((ack) => (
                    <div key={ack.id} className="flex justify-between text-muted-foreground">
                      <span>
                        {ack.subscriber?.firstName || ack.subscriber?.username || ack.telegramChatId}
                      </span>
                      <span>{new Date(ack.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {detail.deliveryLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No individual delivery records yet.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto border-t border-border pt-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="py-1.5">Chat ID / User</th>
                      <th className="py-1.5">Status</th>
                      <th className="py-1.5">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {detail.deliveryLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-1.5">
                          {log.subscriber?.firstName || log.subscriber?.username || log.telegramChatId}
                        </td>
                        <td className="py-1.5">{log.status}</td>
                        <td className="py-1.5 text-muted-foreground">
                          {new Date(log.deliveredAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
