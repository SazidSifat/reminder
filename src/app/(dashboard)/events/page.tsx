"use client";

import * as React from "react";
import { Copy, Eye, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface EventItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  eventType: "BUILTIN_ISLAMIC" | "CUSTOM";
  calendarType: "GREGORIAN" | "HIJRI";
  startDate: string | null;
  endDate: string | null;
  hijriMonth: number | null;
  hijriDay: number | null;
  hijriEndMonth: number | null;
  hijriEndDay: number | null;
  observedDayOffset: number;
  recurrenceType: string;
  recurrenceDayOfWeek: number | null;
  offsetDays: number;
  topicTags: string[];
  priority: number;
  deliveryTime: string;
  contentSelectionMode: "TOPIC_MATCH" | "MANUAL" | "HYBRID";
  templateType: "DAILY_REMINDER" | "ISLAMIC_EVENT" | "CUSTOM_EVENT" | "BROADCAST";
  isBuiltin: boolean;
  enabled: boolean;
  assignedContents: Array<{ content: { id: string; title: string; status: string } }>;
}

interface ContentOption {
  id: string;
  title: string;
  status: string;
}

const DEFAULT_FORM = {
  name: "",
  description: "",
  eventType: "CUSTOM" as "BUILTIN_ISLAMIC" | "CUSTOM",
  calendarType: "GREGORIAN" as "GREGORIAN" | "HIJRI",
  recurrenceType: "ONE_TIME_GREGORIAN",
  startDate: "",
  endDate: "",
  hijriMonth: 9,
  hijriDay: 1,
  hijriEndMonth: 9,
  hijriEndDay: 10,
  observedDayOffset: 0,
  recurrenceDayOfWeek: 5,
  offsetDays: 0,
  topicTagsText: "gratitude, patience",
  priority: 60,
  deliveryTime: "07:00",
  contentSelectionMode: "TOPIC_MATCH" as "TOPIC_MATCH" | "MANUAL" | "HYBRID",
  templateType: "CUSTOM_EVENT" as "DAILY_REMINDER" | "ISLAMIC_EVENT" | "CUSTOM_EVENT" | "BROADCAST",
  enabled: true,
  assignedContentIds: [] as string[],
};

export default function EventsPage() {
  const [items, setItems] = React.useState<EventItem[]>([]);
  const [contents, setContents] = React.useState<ContentOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [filterType, setFilterType] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EventItem | null>(null);
  const [form, setForm] = React.useState(DEFAULT_FORM);
  const [saving, setSaving] = React.useState(false);

  const [previewEvent, setPreviewEvent] = React.useState<EventItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<EventItem | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "15",
        ...(search ? { search } : {}),
        ...(filterType ? { eventType: filterType } : {}),
      });
      const [evRes, cRes] = await Promise.all([
        fetch(`/api/events?${qs.toString()}`),
        fetch("/api/content?status=APPROVED&pageSize=100"),
      ]);
      const evJson = await evRes.json();
      const cJson = await cRes.json();
      if (evJson.ok) {
        setItems(evJson.data.items);
        setTotalPages(Math.max(1, evJson.data.totalPages));
      }
      if (cJson.ok) {
        setContents(cJson.data.items);
      }
    } catch {
      toast.error("Failed to load events");
    } finally {
      setLoading(false);
    }
  }, [page, search, filterType]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  }

  function openEdit(ev: EventItem) {
    setEditing(ev);
    setForm({
      name: ev.name,
      description: ev.description ?? "",
      eventType: ev.eventType,
      calendarType: ev.calendarType,
      recurrenceType: ev.recurrenceType,
      startDate: ev.startDate ?? "",
      endDate: ev.endDate ?? "",
      hijriMonth: ev.hijriMonth ?? 9,
      hijriDay: ev.hijriDay ?? 1,
      hijriEndMonth: ev.hijriEndMonth ?? 9,
      hijriEndDay: ev.hijriEndDay ?? 10,
      observedDayOffset: ev.observedDayOffset,
      recurrenceDayOfWeek: ev.recurrenceDayOfWeek ?? 5,
      offsetDays: ev.offsetDays,
      topicTagsText: ev.topicTags.join(", "),
      priority: ev.priority,
      deliveryTime: ev.deliveryTime,
      contentSelectionMode: ev.contentSelectionMode,
      templateType: ev.templateType,
      enabled: ev.enabled,
      assignedContentIds: ev.assignedContents.map((ac) => ac.content.id),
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
        eventType: editing?.isBuiltin ? "BUILTIN_ISLAMIC" : form.eventType,
        calendarType: form.calendarType,
        recurrenceType: form.recurrenceType,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        hijriMonth: form.calendarType === "HIJRI" ? Number(form.hijriMonth) : null,
        hijriDay: form.calendarType === "HIJRI" ? Number(form.hijriDay) : null,
        hijriEndMonth: form.recurrenceType === "HIJRI_RANGE" ? Number(form.hijriEndMonth) : null,
        hijriEndDay: form.recurrenceType === "HIJRI_RANGE" ? Number(form.hijriEndDay) : null,
        observedDayOffset: Number(form.observedDayOffset),
        recurrenceDayOfWeek:
          form.recurrenceType === "WEEKLY" ? Number(form.recurrenceDayOfWeek) : null,
        offsetDays: Number(form.offsetDays),
        topicTags: form.topicTagsText
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        priority: Number(form.priority),
        deliveryTime: form.deliveryTime,
        contentSelectionMode: form.contentSelectionMode,
        templateType: form.templateType,
        enabled: form.enabled,
        assignedContentIds: form.assignedContentIds,
      };

      const url = editing ? `/api/events/${editing.id}` : "/api/events";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to save event");
      toast.success(editing ? "Event updated" : "Event created");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(ev: EventItem) {
    try {
      const res = await fetch(`/api/events/${ev.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !ev.enabled }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success(`${ev.name} ${ev.enabled ? "disabled" : "enabled"}`);
      await loadData();
    } catch {
      toast.error("Failed to toggle event");
    }
  }

  async function handleDuplicate(ev: EventItem) {
    try {
      const res = await fetch(`/api/events/${ev.id}/duplicate`, { method: "POST" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success(`Duplicated "${ev.name}"`);
      await loadData();
    } catch {
      toast.error("Failed to duplicate event");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/events/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success("Event deleted");
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete event");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Events Management</h2>
          <p className="text-sm text-muted-foreground">
            Manage built-in Islamic occasions and custom recurring reminder events.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Create Event
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search events..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
          <Select
            className="w-48"
            value={filterType}
            onChange={(e) => {
              setPage(1);
              setFilterType(e.target.value);
            }}
          >
            <option value="">All Event Types</option>
            <option value="BUILTIN_ISLAMIC">Built-in Islamic</option>
            <option value="CUSTOM">Custom Events</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No events match your filters"
          description="Create a custom event or adjust your search filter."
          action={<Button onClick={openCreate}>Create Event</Button>}
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Event</th>
                    <th className="py-2 pr-4 font-medium">Calendar & Recurrence</th>
                    <th className="py-2 pr-4 font-medium">Schedule</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {items.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-foreground">{ev.name}</div>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          <Badge variant={ev.isBuiltin ? "default" : "secondary"}>
                            {ev.isBuiltin ? "Built-in" : "Custom"}
                          </Badge>
                          {ev.topicTags.slice(0, 3).map((tag) => (
                            <Badge key={tag} variant="outline">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        <div>{ev.calendarType} · {ev.recurrenceType}</div>
                        <div>
                          {ev.calendarType === "HIJRI"
                            ? `Hijri ${ev.hijriDay}/${ev.hijriMonth}${ev.observedDayOffset ? ` (adj ${ev.observedDayOffset > 0 ? "+" : ""}${ev.observedDayOffset}d)` : ""}`
                            : ev.startDate || "Recurring"}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <div>{ev.deliveryTime}</div>
                        <div className="text-muted-foreground">
                          Priority {ev.priority} · Offset {ev.offsetDays}d
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => handleToggle(ev)}
                          className="cursor-pointer"
                        >
                          <Badge variant={ev.enabled ? "success" : "secondary"}>
                            {ev.enabled ? "Enabled" : "Disabled"}
                          </Badge>
                        </button>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setPreviewEvent(ev)} title="Preview">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openEdit(ev)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => handleDuplicate(ev)} title="Duplicate">
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          {!ev.isBuiltin && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => setDeleteTarget(ev)}
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create/Edit Event Dialog */}
      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Edit Event: ${editing.name}` : "Create Event"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ev-name">Event Name</Label>
              <Input
                id="ev-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ev-desc">Description</Label>
              <Textarea
                id="ev-desc"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-cal">Calendar Type</Label>
              <Select
                id="ev-cal"
                value={form.calendarType}
                onChange={(e) =>
                  setForm({ ...form, calendarType: e.target.value as "GREGORIAN" | "HIJRI" })
                }
              >
                <option value="GREGORIAN">Gregorian</option>
                <option value="HIJRI">Hijri</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-rec">Recurrence</Label>
              <Select
                id="ev-rec"
                value={form.recurrenceType}
                onChange={(e) => setForm({ ...form, recurrenceType: e.target.value })}
              >
                <option value="ONE_TIME_GREGORIAN">One-time Gregorian</option>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY_GREGORIAN">Monthly Gregorian</option>
                <option value="ANNUAL_GREGORIAN">Annual Gregorian</option>
                <option value="ANNUAL_HIJRI">Annual Hijri</option>
                <option value="HIJRI_RANGE">Hijri Date Range</option>
              </Select>
            </div>

            {form.calendarType === "GREGORIAN" ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-start">Start Date (YYYY-MM-DD)</Label>
                  <Input
                    id="ev-start"
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-end">Optional End Date</Label>
                  <Input
                    id="ev-end"
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-hmonth">Hijri Month (1-12)</Label>
                  <Input
                    id="ev-hmonth"
                    type="number"
                    min={1}
                    max={12}
                    value={form.hijriMonth}
                    onChange={(e) => setForm({ ...form, hijriMonth: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-hday">Hijri Day (1-30)</Label>
                  <Input
                    id="ev-hday"
                    type="number"
                    min={1}
                    max={30}
                    value={form.hijriDay}
                    onChange={(e) => setForm({ ...form, hijriDay: Number(e.target.value) })}
                  />
                </div>
              </>
            )}

            {form.recurrenceType === "WEEKLY" && (
              <div className="space-y-1.5">
                <Label htmlFor="ev-dow">Day of Week (5 = Friday)</Label>
                <Select
                  id="ev-dow"
                  value={form.recurrenceDayOfWeek}
                  onChange={(e) => setForm({ ...form, recurrenceDayOfWeek: Number(e.target.value) })}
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
              <Label htmlFor="ev-time">Delivery Time (HH:mm)</Label>
              <Input
                id="ev-time"
                type="time"
                value={form.deliveryTime}
                onChange={(e) => setForm({ ...form, deliveryTime: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-offset">Send Offset Days (-30 to +30)</Label>
              <Input
                id="ev-offset"
                type="number"
                min={-30}
                max={30}
                value={form.offsetDays}
                onChange={(e) => setForm({ ...form, offsetDays: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-obs">Observed Date Adjustment (days)</Label>
              <Input
                id="ev-obs"
                type="number"
                min={-5}
                max={5}
                value={form.observedDayOffset}
                onChange={(e) => setForm({ ...form, observedDayOffset: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-priority">Priority (1-100)</Label>
              <Input
                id="ev-priority"
                type="number"
                min={1}
                max={100}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-mode">Content Selection Mode</Label>
              <Select
                id="ev-mode"
                value={form.contentSelectionMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    contentSelectionMode: e.target.value as "TOPIC_MATCH" | "MANUAL" | "HYBRID",
                  })
                }
              >
                <option value="TOPIC_MATCH">Topic Match</option>
                <option value="MANUAL">Manual Assigned Content</option>
                <option value="HYBRID">Hybrid (Manual First, Topic Fallback)</option>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ev-tags">Topic Tags (comma-separated)</Label>
              <Input
                id="ev-tags"
                value={form.topicTagsText}
                onChange={(e) => setForm({ ...form, topicTagsText: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ev-assigned">Manual Assigned Approved Content (optional)</Label>
              <Select
                id="ev-assigned"
                value={form.assignedContentIds[0] ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    assignedContentIds: e.target.value ? [e.target.value] : [],
                  })
                }
              >
                <option value="">None (Use topic matching)</option>
                {contents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
            Event Enabled
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update Event" : "Create Event"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(previewEvent)}
        onOpenChange={(open) => !open && setPreviewEvent(null)}
        title={previewEvent?.name ?? "Event Preview"}
      >
        {previewEvent && (
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">{previewEvent.description || "No description."}</p>
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
              <div><strong>Calendar:</strong> {previewEvent.calendarType}</div>
              <div><strong>Recurrence:</strong> {previewEvent.recurrenceType}</div>
              <div><strong>Delivery Time:</strong> {previewEvent.deliveryTime}</div>
              <div><strong>Offset:</strong> {previewEvent.offsetDays} days</div>
              <div><strong>Mode:</strong> {previewEvent.contentSelectionMode}</div>
              <div><strong>Priority:</strong> {previewEvent.priority}</div>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Event"
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
