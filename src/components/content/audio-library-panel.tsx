"use client";

import * as React from "react";
import { Download, Music, Plus, Search, Trash2, Upload, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface AudioAssetItem {
  id: string;
  title: string;
  performer: string | null;
  category: "SURAH" | "TILAWAT" | "DUA" | "REMINDER" | "OTHER";
  storageProvider: "LOCAL" | "R2";
  storageKey: string;
  audioUrl: string;
  mimeType: string;
  sizeBytes: number;
  tags: string[];
  surahNumber: number | null;
  ayatRange: string | null;
  description: string | null;
  status: "DRAFT" | "APPROVED" | "ARCHIVED";
  deliveryCount: number;
}

export function AudioLibraryPanel() {
  const [items, setItems] = React.useState<AudioAssetItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<AudioAssetItem | null>(null);

  const [file, setFile] = React.useState<File | null>(null);
  const [title, setTitle] = React.useState("");
  const [performer, setPerformer] = React.useState("");
  const [category, setCategory] = React.useState("TILAWAT");
  const [tagsText, setTagsText] = React.useState("ramadan, jumuah, gratitude");
  const [surahNumber, setSurahNumber] = React.useState("");
  const [ayatRange, setAyatRange] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [status, setStatus] = React.useState("APPROVED");

  const [finderOpen, setFinderOpen] = React.useState(false);
  const [finderTab, setFinderTab] = React.useState<"ai" | "quran" | "dua">("ai");
  const [findQuery, setFindQuery] = React.useState("");
  const [finding, setFinding] = React.useState(false);
  const [findResult, setFindResult] = React.useState<{
    selectedAudio: AudioAssetItem | null;
    reason: string | null;
    recommendedSurahNumber: number | null;
    usedAi: boolean;
  } | null>(null);
  const [importingAudio, setImportingAudio] = React.useState(false);

  const [apiSurah, setApiSurah] = React.useState(18);
  const [apiAyah, setApiAyah] = React.useState("");
  const [apiReciter, setApiReciter] = React.useState("ar.alafasy");
  const [apiTags, setApiTags] = React.useState("jumuah, quran, tilawat");
  const [apiPreview, setApiPreview] = React.useState<Array<{
    title: string;
    performer: string;
    audioUrl: string;
    category: "SURAH" | "TILAWAT" | "DUA";
    surahNumber?: number;
    ayatRange?: string;
    reference?: string;
    tags: string[];
  }>>([]);

  const loadAudio = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/audio-library");
      const json = await res.json();
      if (json.ok) setItems(json.data);
    } catch {
      toast.error("Failed to load audio library");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAudio();
  }, [loadAudio]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error("Please select an audio file (.mp3, .m4a, .ogg, .wav)");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title || file.name.replace(/\.[^.]+$/, ""));
      fd.append("performer", performer);
      fd.append("category", category);
      fd.append("tags", tagsText);
      if (surahNumber) fd.append("surahNumber", surahNumber);
      if (ayatRange) fd.append("ayatRange", ayatRange);
      if (description) fd.append("description", description);
      fd.append("status", status);

      const res = await fetch("/api/audio-library", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Upload failed");

      toast.success(
        `Audio saved to ${json.data.storageProvider === "R2" ? "Cloudflare R2" : "Local Storage"}`
      );
      setUploadOpen(false);
      setFile(null);
      setTitle("");
      setPerformer("");
      setSurahNumber("");
      setAyatRange("");
      setDescription("");
      await loadAudio();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/audio-library/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success("Audio deleted");
      setDeleteTarget(null);
      await loadAudio();
    } catch {
      toast.error("Failed to delete audio");
    }
  }

  async function handleFindAudio(e: React.FormEvent) {
    e.preventDefault();
    setFinding(true);
    try {
      const res = await fetch("/api/audio-library/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "find",
          query: findQuery,
          useAi: true,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Audio finder failed");
      setFindResult(json.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Audio finder failed");
    } finally {
      setFinding(false);
    }
  }

  async function handleImportQuranAudio(surah: number) {
    setImportingAudio(true);
    try {
      const res = await fetch("/api/audio-library/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_quran_audio",
          surahNumber: surah,
          tags: findQuery
            .split(/[\s,]+/)
            .map((t) => t.trim().toLowerCase())
            .filter((t) => t.length > 2),
          saveToLibrary: true,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Import failed");
      toast.success(`Saved Surah ${surah} recitation to ${json.data.storageProvider}`);
      setFinderOpen(false);
      await loadAudio();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import Surah audio");
    } finally {
      setImportingAudio(false);
    }
  }

  async function handleFetchQuranApiPreview(e: React.FormEvent) {
    e.preventDefault();
    setFinding(true);
    try {
      const res = await fetch("/api/audio-library/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_quran_audio",
          surahNumber: Number(apiSurah),
          ayahNumber: apiAyah ? Number(apiAyah) : null,
          reciter: apiReciter,
          saveToLibrary: false,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Quran audio API lookup failed");
      setApiPreview([json.data]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Quran audio lookup failed");
    } finally {
      setFinding(false);
    }
  }

  async function handleFetchDuaApiPreview(e: React.FormEvent) {
    e.preventDefault();
    setFinding(true);
    try {
      const res = await fetch("/api/audio-library/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_dua_audio",
          query: findQuery || undefined,
          reciter: apiReciter,
          saveToLibrary: false,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Dua audio API lookup failed");
      setApiPreview(json.data.items || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Dua audio lookup failed");
    } finally {
      setFinding(false);
    }
  }

  async function handleSavePreviewedApiAudio(item: (typeof apiPreview)[number]) {
    setImportingAudio(true);
    try {
      const customTags = apiTags
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const res = await fetch("/api/audio-library/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_api_audio",
          tags: customTags.length ? customTags : item.tags,
          apiItem: item,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to save audio");
      toast.success(`Saved "${item.title}" to ${json.data.storageProvider}`);
      setFinderOpen(false);
      await loadAudio();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save audio");
    } finally {
      setImportingAudio(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Music className="h-4 w-4 text-primary" /> Tagged Audio Library (Cloudflare R2 / Local)
          </CardTitle>
          <CardDescription>
            Upload Surah, Tilawat, or Dua audio with topic tags so the daily perspective engine automatically matches audio to each day.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setFinderOpen(true)}>
            <Wand2 className="h-3.5 w-3.5" /> AI Audio Finder
          </Button>
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Upload Tagged Audio
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-32 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Music}
            title="No tagged audio files uploaded yet"
            description="Upload MP3, M4A, OGG, or WAV recitations and tag them with topics like ramadan, jumuah, gratitude, or morning."
            action={
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-3.5 w-3.5" /> Upload First Audio
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-foreground">{item.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.performer || "Reciter unspecified"} · {item.category} ·{" "}
                      {(item.sizeBytes / 1024 / 1024).toFixed(2)} MB
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge variant={item.storageProvider === "R2" ? "default" : "outline"}>
                      {item.storageProvider}
                    </Badge>
                    <Badge variant={item.status === "APPROVED" ? "success" : "secondary"}>
                      {item.status}
                    </Badge>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {item.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      #{tag}
                    </Badge>
                  ))}
                </div>

                <audio controls preload="none" src={item.audioUrl} className="h-8 w-full" />
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        title="Upload Tagged Audio (R2 / Local)"
        description="Files upload to Cloudflare R2 when R2 credentials are configured, or local storage otherwise."
      >
        <form onSubmit={handleUpload} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="al-file">Audio File (.mp3, .m4a, .ogg, .wav, max 45MB)</Label>
            <Input
              id="al-file"
              type="file"
              accept=".mp3,.m4a,.ogg,.oga,.opus,.wav,audio/*"
              required
              onChange={(e) => {
                const selected = e.target.files?.[0] || null;
                setFile(selected);
                if (selected && !title) {
                  setTitle(selected.name.replace(/\.[^.]+$/, ""));
                }
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="al-title">Title</Label>
              <Input
                id="al-title"
                required
                placeholder="e.g., Surah Ar-Rahman"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="al-perf">Reciter / Performer</Label>
              <Input
                id="al-perf"
                placeholder="e.g., Mishary Rashid"
                value={performer}
                onChange={(e) => setPerformer(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="al-cat">Category</Label>
              <Select id="al-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="TILAWAT">Tilawat</option>
                <option value="SURAH">Surah</option>
                <option value="DUA">Dua</option>
                <option value="REMINDER">Reminder</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="al-status">Status</Label>
              <Select id="al-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="APPROVED">Approved</option>
                <option value="DRAFT">Draft</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="al-tags">Topic Tags (comma-separated)</Label>
            <Input
              id="al-tags"
              placeholder="ramadan, jumuah, gratitude, patience, morning"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="al-surah">Surah # (optional)</Label>
              <Input
                id="al-surah"
                type="number"
                min={1}
                max={114}
                value={surahNumber}
                onChange={(e) => setSurahNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="al-ayat">Ayat Range (optional)</Label>
              <Input
                id="al-ayat"
                placeholder="e.g., 1-13"
                value={ayatRange}
                onChange={(e) => setAyatRange(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="al-desc">Notes (optional)</Label>
            <Textarea
              id="al-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploading}>
              {uploading ? "Uploading..." : "Save Audio"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={finderOpen}
        onOpenChange={setFinderOpen}
        title="AI Audio Finder & Surah / Ayat / Dua API"
        description="Search your tagged R2/local audio with AI, or fetch verified Surah, Ayat, and Dua recitations via API and save them into your Audio Library."
        maxWidth="max-w-2xl"
      >
        <div className="mb-4 flex flex-wrap gap-1.5 border-b border-border pb-3">
          <Button
            type="button"
            size="sm"
            variant={finderTab === "ai" ? "default" : "outline"}
            onClick={() => setFinderTab("ai")}
          >
            AI / Tag Finder
          </Button>
          <Button
            type="button"
            size="sm"
            variant={finderTab === "quran" ? "default" : "outline"}
            onClick={() => {
              setFinderTab("quran");
              setApiPreview([]);
            }}
          >
            Surah / Ayat API
          </Button>
          <Button
            type="button"
            size="sm"
            variant={finderTab === "dua" ? "default" : "outline"}
            onClick={() => {
              setFinderTab("dua");
              setApiPreview([]);
            }}
          >
            Dua Audio API
          </Button>
        </div>

        {finderTab === "ai" && (
          <form onSubmit={handleFindAudio} className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="e.g., Jumu'ah Surah Al-Kahf, Patience in hardship, Ramadan..."
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
              />
              <Button type="submit" disabled={finding}>
                <Search className="h-3.5 w-3.5" /> {finding ? "Searching..." : "Find"}
              </Button>
            </div>

            {findResult && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-muted-foreground">
                    Match Result
                  </span>
                  <Badge variant={findResult.usedAi ? "default" : "outline"}>
                    {findResult.usedAi ? "AI Matched" : "Tag / Keyword Engine"}
                  </Badge>
                </div>
                {findResult.reason && <p className="text-xs text-muted-foreground">{findResult.reason}</p>}
                {findResult.selectedAudio ? (
                  <div className="space-y-2 rounded-lg border border-border bg-card p-3">
                    <div className="font-medium">{findResult.selectedAudio.title}</div>
                    <audio
                      controls
                      preload="none"
                      src={findResult.selectedAudio.audioUrl}
                      className="h-8 w-full"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No uploaded audio matched yet.
                  </p>
                )}

                {findResult.recommendedSurahNumber && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                    <span className="text-xs">
                      Suggested Surah #{findResult.recommendedSurahNumber} (Mishary Alafasy)
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={importingAudio}
                      onClick={() => handleImportQuranAudio(findResult.recommendedSurahNumber!)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {importingAudio ? "Saving..." : "Save Surah Audio to Library"}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        {finderTab === "quran" && (
          <form onSubmit={handleFetchQuranApiPreview} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="qa-surah">Surah (1-114)</Label>
                <Input
                  id="qa-surah"
                  type="number"
                  min={1}
                  max={114}
                  value={apiSurah}
                  onChange={(e) => setApiSurah(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-ayah">Ayah (blank = full Surah)</Label>
                <Input
                  id="qa-ayah"
                  type="number"
                  min={1}
                  max={286}
                  placeholder="Optional"
                  value={apiAyah}
                  onChange={(e) => setApiAyah(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-reciter">Reciter</Label>
                <Select
                  id="qa-reciter"
                  value={apiReciter}
                  onChange={(e) => setApiReciter(e.target.value)}
                >
                  <option value="ar.alafasy">Mishary Alafasy</option>
                  <option value="ar.abdulbasitmurattal">Abdul Basit (Murattal)</option>
                  <option value="ar.husary">Mahmoud Al-Husary</option>
                  <option value="ar.minshawi">Mohamed Al-Minshawi</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qa-tags">Tags when saving to R2 / Library</Label>
              <Input
                id="qa-tags"
                value={apiTags}
                onChange={(e) => setApiTags(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={finding}>
              <Search className="h-3.5 w-3.5" /> {finding ? "Fetching..." : "Fetch Surah / Ayat Audio"}
            </Button>
          </form>
        )}

        {finderTab === "dua" && (
          <form onSubmit={handleFetchDuaApiPreview} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="da-query">Dua Topic / Filter</Label>
                <Input
                  id="da-query"
                  placeholder="e.g., forgiveness, patience, salah, hope"
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="da-reciter">Reciter</Label>
                <Select
                  id="da-reciter"
                  value={apiReciter}
                  onChange={(e) => setApiReciter(e.target.value)}
                >
                  <option value="ar.alafasy">Mishary Alafasy</option>
                  <option value="ar.abdulbasitmurattal">Abdul Basit (Murattal)</option>
                  <option value="ar.husary">Mahmoud Al-Husary</option>
                  <option value="ar.minshawi">Mohamed Al-Minshawi</option>
                </Select>
              </div>
            </div>
            <Button type="submit" disabled={finding}>
              <Search className="h-3.5 w-3.5" /> {finding ? "Fetching..." : "Fetch Dua Audio from API"}
            </Button>
          </form>
        )}

        {(finderTab === "quran" || finderTab === "dua") && apiPreview.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-border pt-3">
            {apiPreview.map((item, idx) => (
              <div key={`${item.audioUrl}-${idx}`} className="space-y-2 rounded-lg border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{item.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.performer} {item.reference ? `· ${item.reference}` : ""}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={importingAudio}
                    onClick={() => handleSavePreviewedApiAudio(item)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {importingAudio ? "Saving..." : "Save to Library (R2/Local)"}
                  </Button>
                </div>
                <audio controls preload="none" src={item.audioUrl} className="h-8 w-full" />
              </div>
            ))}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Audio Asset"
        description={`Delete "${deleteTarget?.title}" from storage?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </Card>
  );
}
