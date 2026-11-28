"use client";

import * as React from "react";
import { Clock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface ScheduleItem {
  id: string;
  name: string;
  description: string | null;
  recurrenceType: string;
  timeOfDay: string;
  timezone: string;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  topicTags: string[];
  contentId: string | null;
  templateType: string;
  enabled: boolean;
  lastRunAt: string | null;
  content: { id: string; title: string; status: string } | null;
}

const DEFAULT_FORM = {
  name: "",
  description: "",
  recurrenceType: "DAILY",
  timeOfDay: "06:30",
  timezone: "Asia/Dhaka",
  dayOfWeek: 5,
  dayOfMonth: 1,
  topicTagsText: "morning, gratitude",
  contentId: "",
  templateType: "DAILY_REMINDER",
  enabled: true,
};

export default function SchedulesPage() {
  const [items, setItems] = React.useState<ScheduleItem[]>([]);
  const [contents, setContents] = React.useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ScheduleItem | null>(null);
  const [form, setForm] = React.useState(DEFAULT_FORM);
  const [saving, setSaving] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<ScheduleItem | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes] = await Promise.all([
        fetch("/api/schedules"),
        fetch("/api/content?status=APPROVED&pageSize=100"),
      ]);
      const sJson = await sRes.json();
      const cJson = await cRes.json();
      if (sJson.ok) setItems(sJson.data);
      if (cJson.ok) setContents(cJson.data.items);
    } catch {
      toast.error("Failed to load schedules");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  }

  function openEdit(item: ScheduleItem) {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? "",
      recurrenceType: item.recurrenceType,
      timeOfDay: item.timeOfDay,
      timezone: item.timezone,
      dayOfWeek: item.dayOfWeek ?? 5,
      dayOfMonth: item.dayOfMonth ?? 1,
      topicTagsText: item.topicTags.join(", "),
      contentId: item.contentId ?? "",
      templateType: item.templateType,
      enabled: item.enabled,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        recurrenceType: form.recurrenceType,
        timeOfDay: form.timeOfDay,
        timezone: form.timezone,
        dayOfWeek: form.recurrenceType === "WEEKLY" ? Number(form.dayOfWeek) : null,
        dayOfMonth: form.recurrenceType === "MONTHLY_GREGORIAN" ? Number(form.dayOfMonth) : null,
        topicTags: form.topicTagsText
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        contentId: form.contentId || null,
        templateType: form.templateType,
        enabled: form.enabled,
      };

      const res = await fetch(editing ? `/api/schedules/${editing.id}` : "/api/schedules", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to save schedule");
      toast.success(editing ? "Schedule updated" : "Schedule created");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save schedule");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item: ScheduleItem) {
    try {
      const res = await fetch(`/api/schedules/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !item.enabled }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success(`Schedule ${item.enabled ? "paused" : "enabled"}`);
      await loadData();
    } catch {
      toast.error("Failed to update schedule");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/schedules/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success("Schedule deleted");
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error("Failed to delete schedule");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Message Schedules</h2>
          <p className="text-sm text-muted-foreground">
            Configure daily, weekly, and monthly recurring automated Telegram reminders.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Create Schedule
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-56 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No recurring schedules configured"
          description="Create a daily morning or evening reminder schedule."
          action={<Button onClick={openCreate}>Create Schedule</Button>}
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Schedule</th>
                    <th className="py-2 pr-4 font-medium">Cadence</th>
                    <th className="py-2 pr-4 font-medium">Content / Topics</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-foreground">{item.name}</div>
                        {item.description && (
                          <div className="text-xs text-muted-foreground">{item.description}</div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        <div>{item.recurrenceType} at {item.timeOfDay}</div>
                        <div>{item.timezone}</div>
                      </td>
                      <td className="py-3 pr-4">
                        {item.content ? (
                          <Badge variant="default">{item.content.title}</Badge>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {item.topicTags.map((t) => (
                              <Badge key={t} variant="outline">{t}</Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <button type="button" onClick={() => handleToggle(item)} className="cursor-pointer">
                          <Badge variant={item.enabled ? "success" : "secondary"}>
                            {item.enabled ? "Enabled" : "Paused"}
                          </Badge>
                        </button>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(item)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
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

      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Edit Schedule: ${editing.name}` : "Create Message Schedule"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="s-name">Schedule Name</Label>
            <Input
              id="s-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-desc">Description</Label>
            <Textarea
              id="s-desc"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="s-rec">Recurrence</Label>
              <Select
                id="s-rec"
                value={form.recurrenceType}
                onChange={(e) => setForm({ ...form, recurrenceType: e.target.value })}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY_GREGORIAN">Monthly Gregorian</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-time">Time of Day</Label>
              <Input
                id="s-time"
                type="time"
                value={form.timeOfDay}
                onChange={(e) => setForm({ ...form, timeOfDay: e.target.value })}
              />
            </div>
          </div>

          {form.recurrenceType === "WEEKLY" && (
            <div className="space-y-1.5">
              <Label htmlFor="s-dow">Weekday</Label>
              <Select
                id="s-dow"
                value={form.dayOfWeek}
                onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}
              >
                <option value={0}>Sunday</option>
                <option value={1}>Monday</option>
                <option value={2}>Tuesday</option>
                <option value={3}>Wednesday</option>
                <option value={4}>Thursday</option>
                <option value={5}>Friday</option>
                <option value={6}>Saturday</option>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="s-tags">Topic Tags (comma-separated)</Label>
            <Input
              id="s-tags"
              value={form.topicTagsText}
              onChange={(e) => setForm({ ...form, topicTagsText: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-content">Fixed Approved Content (optional)</Label>
            <Select
              id="s-content"
              value={form.contentId}
              onChange={(e) => setForm({ ...form, contentId: e.target.value })}
            >
              <option value="">Dynamic Topic Match</option>
              {contents.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
            Schedule Enabled
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Schedule"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Schedule"
        description={`Delete schedule "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
