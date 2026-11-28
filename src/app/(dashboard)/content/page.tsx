"use client";

import * as React from "react";
import { BookOpen, Download, Eye, Music, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AudioAttachmentField } from "@/components/forms/audio-attachment-field";
import { AudioLibraryPanel } from "@/components/content/audio-library-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface ContentItem {
  id: string;
  title: string;
  contentType: string;
  arabicText: string | null;
  translationBn: string | null;
  translationEn: string | null;
  reflection: string | null;
  sourceReference: string | null;
  sourceUrl: string | null;
  surahNumber: number | null;
  ayatRange: string | null;
  hadithCollection: string | null;
  hadithReference: string | null;
  audioUrl: string | null;
  audioTitle: string | null;
  audioPerformer: string | null;
  status: "DRAFT" | "APPROVED" | "ARCHIVED";
  deliveryCount: number;
  tags: Array<{ tag: { id: string; name: string; slug: string } }>;
}

const DEFAULT_FORM = {
  title: "",
  contentType: "QURAN_AYAT",
  arabicText: "",
  translationBn: "",
  translationEn: "",
  reflection: "",
  sourceReference: "",
  sourceUrl: "",
  surahNumber: "",
  ayatRange: "",
  hadithCollection: "",
  hadithReference: "",
  audioUrl: "",
  audioTitle: "",
  audioPerformer: "",
  status: "DRAFT" as "DRAFT" | "APPROVED" | "ARCHIVED",
  tagNamesText: "",
};

export default function ContentLibraryPage() {
  const [items, setItems] = React.useState<ContentItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ContentItem | null>(null);
  const [form, setForm] = React.useState(DEFAULT_FORM);
  const [saving, setSaving] = React.useState(false);

  const [importOpen, setImportOpen] = React.useState(false);
  const [importSurah, setImportSurah] = React.useState(94);
  const [importAyah, setImportAyah] = React.useState(5);
  const [importing, setImporting] = React.useState(false);

  const [previewItem, setPreviewItem] = React.useState<ContentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ContentItem | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "15",
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(typeFilter ? { contentType: typeFilter } : {}),
      });
      const res = await fetch(`/api/content?${qs.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setItems(json.data.items);
        setTotalPages(Math.max(1, json.data.totalPages));
      }
    } catch {
      toast.error("Failed to load content library");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, typeFilter]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  }

  function openEdit(item: ContentItem) {
    setEditing(item);
    setForm({
      title: item.title,
      contentType: item.contentType,
      arabicText: item.arabicText ?? "",
      translationBn: item.translationBn ?? "",
      translationEn: item.translationEn ?? "",
      reflection: item.reflection ?? "",
      sourceReference: item.sourceReference ?? "",
      sourceUrl: item.sourceUrl ?? "",
      surahNumber: item.surahNumber ? String(item.surahNumber) : "",
      ayatRange: item.ayatRange ?? "",
      hadithCollection: item.hadithCollection ?? "",
      hadithReference: item.hadithReference ?? "",
      audioUrl: item.audioUrl ?? "",
      audioTitle: item.audioTitle ?? "",
      audioPerformer: item.audioPerformer ?? "",
      status: item.status,
      tagNamesText: item.tags.map((t) => t.tag.name).join(", "),
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        contentType: form.contentType,
        arabicText: form.arabicText || null,
        translationBn: form.translationBn || null,
        translationEn: form.translationEn || null,
        reflection: form.reflection || null,
        sourceReference: form.sourceReference || null,
        sourceUrl: form.sourceUrl || null,
        surahNumber: form.surahNumber ? Number(form.surahNumber) : null,
        ayatRange: form.ayatRange || null,
        hadithCollection: form.hadithCollection || null,
        hadithReference: form.hadithReference || null,
        audioUrl: form.audioUrl || null,
        audioTitle: form.audioTitle || null,
        audioPerformer: form.audioPerformer || null,
        status: form.status,
        tagNames: form.tagNamesText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };

      const res = await fetch(editing ? `/api/content/${editing.id}` : "/api/content", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to save content");
      toast.success(editing ? "Content updated" : "Content added");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save content");
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    try {
      const res = await fetch("/api/content/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          surahNumber: Number(importSurah),
          ayahNumber: Number(importAyah),
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Import failed");
      toast.success("Imported ayah as Draft for review");
      setImportOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/content/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success("Content deleted");
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error("Failed to delete content");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Content Library</h2>
          <p className="text-sm text-muted-foreground">
            Only Approved content is eligible for automated reminder deliveries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Download className="h-4 w-4" /> Import Quran Ayah
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Content
          </Button>
        </div>
      </div>

      <AudioLibraryPanel />

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search titles, translations, references..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
          <Select
            className="w-40"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
          <Select
            className="w-48"
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
          >
            <option value="">All Types</option>
            <option value="QURAN_AYAT">Quranic Ayat</option>
            <option value="SURAH">Surah</option>
            <option value="HADITH">Hadith</option>
            <option value="DUA">Dua</option>
            <option value="ISLAMIC_NOTE">Islamic Note</option>
            <option value="MORNING_REMINDER">Morning Reminder</option>
            <option value="EVENING_REMINDER">Evening Reminder</option>
            <option value="SPECIAL_ANNOUNCEMENT">Special Announcement</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No content found"
          description="Add verified Quranic verses, duas, or Islamic reminders."
          action={<Button onClick={openCreate}>Add Content</Button>}
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Title & Reference</th>
                    <th className="py-2 pr-4 font-medium">Type & Tags</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Deliveries</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <span>{item.title}</span>
                          {item.audioUrl && (
                            <Badge variant="default" className="gap-1">
                              <Music className="h-3 w-3" /> Audio
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.sourceReference || item.hadithReference || "No reference specified"}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="text-xs text-muted-foreground">{item.contentType}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.tags.map((t) => (
                            <Badge key={t.tag.id} variant="outline">
                              {t.tag.name}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            item.status === "APPROVED"
                              ? "success"
                              : item.status === "DRAFT"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {item.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {item.deliveryCount}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setPreviewItem(item)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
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

      {/* Add/Edit Content Dialog */}
      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Edit Content: ${editing.title}` : "Add Islamic Content"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-title">Title</Label>
              <Input
                id="c-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-type">Content Type</Label>
              <Select
                id="c-type"
                value={form.contentType}
                onChange={(e) => setForm({ ...form, contentType: e.target.value })}
              >
                <option value="QURAN_AYAT">Quranic Ayat</option>
                <option value="SURAH">Surah</option>
                <option value="HADITH">Hadith</option>
                <option value="DUA">Dua</option>
                <option value="ISLAMIC_NOTE">Islamic Note</option>
                <option value="MORNING_REMINDER">Morning Reminder</option>
                <option value="EVENING_REMINDER">Evening Reminder</option>
                <option value="SPECIAL_ANNOUNCEMENT">Special Announcement</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-status">Status</Label>
              <Select
                id="c-status"
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as "DRAFT" | "APPROVED" | "ARCHIVED" })
                }
              >
                <option value="DRAFT">Draft (Not sent automatically)</option>
                <option value="APPROVED">Approved (Eligible for automation)</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-arabic">Arabic Text (RTL)</Label>
              <Textarea
                id="c-arabic"
                dir="rtl"
                className="font-arabic text-base"
                value={form.arabicText}
                onChange={(e) => setForm({ ...form, arabicText: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-bn">Bangla Translation</Label>
              <Textarea
                id="c-bn"
                className="font-bengali"
                value={form.translationBn}
                onChange={(e) => setForm({ ...form, translationBn: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-en">English Translation</Label>
              <Textarea
                id="c-en"
                value={form.translationEn}
                onChange={(e) => setForm({ ...form, translationEn: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-reflection">Reflection / Note</Label>
              <Textarea
                id="c-reflection"
                value={form.reflection}
                onChange={(e) => setForm({ ...form, reflection: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-ref">Source Reference</Label>
              <Input
                id="c-ref"
                placeholder="e.g., Surah Al-Baqarah (2:152)"
                value={form.sourceReference}
                onChange={(e) => setForm({ ...form, sourceReference: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-url">Source URL</Label>
              <Input
                id="c-url"
                type="url"
                placeholder="https://quran.com/2/152"
                value={form.sourceUrl}
                onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-surah">Surah Number (1-114)</Label>
              <Input
                id="c-surah"
                type="number"
                min={1}
                max={114}
                value={form.surahNumber}
                onChange={(e) => setForm({ ...form, surahNumber: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-ayat">Ayat Number or Range</Label>
              <Input
                id="c-ayat"
                placeholder="e.g., 5-6"
                value={form.ayatRange}
                onChange={(e) => setForm({ ...form, ayatRange: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-hcol">Hadith Collection</Label>
              <Input
                id="c-hcol"
                value={form.hadithCollection}
                onChange={(e) => setForm({ ...form, hadithCollection: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-href">Hadith Reference</Label>
              <Input
                id="c-href"
                value={form.hadithReference}
                onChange={(e) => setForm({ ...form, hadithReference: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2">
              <AudioAttachmentField
                idPrefix="c-audio"
                audioUrl={form.audioUrl}
                audioTitle={form.audioTitle}
                audioPerformer={form.audioPerformer}
                onChange={({ audioUrl, audioTitle, audioPerformer }) =>
                  setForm({ ...form, audioUrl, audioTitle, audioPerformer })
                }
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="c-tags">Topic Tags (comma-separated)</Label>
              <Input
                id="c-tags"
                placeholder="Gratitude, Patience, Ramadan"
                value={form.tagNamesText}
                onChange={(e) => setForm({ ...form, tagNamesText: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Content"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Import Quran Ayah Dialog */}
      <Dialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Quran Ayah (Draft)"
        description="Fetches Uthmani Arabic, English, and Bangla translations from AlQuran Cloud into Draft status for verification."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleImport} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="imp-surah">Surah (1-114)</Label>
              <Input
                id="imp-surah"
                type="number"
                min={1}
                max={114}
                value={importSurah}
                onChange={(e) => setImportSurah(Number(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="imp-ayah">Ayah Number</Label>
              <Input
                id="imp-ayah"
                type="number"
                min={1}
                max={286}
                value={importAyah}
                onChange={(e) => setImportAyah(Number(e.target.value))}
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={importing}>
              {importing ? "Importing..." : "Import as Draft"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => !open && setPreviewItem(null)}
        title={previewItem?.title ?? "Content Preview"}
      >
        {previewItem && (
          <div className="space-y-3 text-sm">
            {previewItem.arabicText && (
              <div className="font-arabic rounded-lg bg-muted/40 p-3 text-lg leading-relaxed">
                {previewItem.arabicText}
              </div>
            )}
            {previewItem.translationBn && (
              <div className="font-bengali text-foreground">{previewItem.translationBn}</div>
            )}
            {previewItem.translationEn && (
              <div className="text-muted-foreground">{previewItem.translationEn}</div>
            )}
            {previewItem.reflection && (
              <div className="rounded-lg border border-border p-3 text-xs">
                <strong>Reflection:</strong> {previewItem.reflection}
              </div>
            )}
            {previewItem.audioUrl && (
              <div className="space-y-1 rounded-lg border border-border p-3">
                <div className="text-xs font-medium">
                  Audio: {previewItem.audioTitle || previewItem.title}
                  {previewItem.audioPerformer ? ` — ${previewItem.audioPerformer}` : ""}
                </div>
                <audio controls preload="none" src={previewItem.audioUrl} className="w-full h-9" />
              </div>
            )}
            <div className="text-xs text-muted-foreground">
              Reference: {previewItem.sourceReference || previewItem.hadithReference || "—"}
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Content"
        description={`Delete "${deleteTarget?.title}" from the Content Library?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
