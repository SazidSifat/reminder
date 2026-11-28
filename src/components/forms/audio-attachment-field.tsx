"use client";

import * as React from "react";
import { Music, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";

interface SavedAudioOption {
  id: string;
  title: string;
  performer: string | null;
  category: string;
  storageProvider: "LOCAL" | "R2";
  audioUrl: string;
  tags: string[];
}

export function AudioAttachmentField({
  audioUrl,
  audioTitle,
  audioPerformer,
  onChange,
  idPrefix = "audio",
}: {
  audioUrl: string;
  audioTitle: string;
  audioPerformer: string;
  onChange: (next: {
    audioUrl: string;
    audioTitle: string;
    audioPerformer: string;
    tags?: string[];
  }) => void;
  idPrefix?: string;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [savedAudios, setSavedAudios] = React.useState<SavedAudioOption[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    let active = true;
    fetch("/api/audio-library?status=APPROVED")
      .then((r) => r.json())
      .then((json) => {
        if (active && json.ok && Array.isArray(json.data)) {
          setSavedAudios(json.data);
        }
      })
      .catch(() => {
        // ignore silent library load error
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/audio", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!json.ok) {
        throw new Error(json.error || "Failed to upload audio");
      }

      const defaultTitle = audioTitle || file.name.replace(/\.[^.]+$/, "");
      onChange({
        audioUrl: json.data.url,
        audioTitle: defaultTitle,
        audioPerformer,
      });
      toast.success(`Uploaded ${file.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Audio upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5 text-xs font-semibold">
          <Music className="h-3.5 w-3.5 text-primary" /> Audio Attachment (Surah / Tilawat / Dua)
        </Label>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.m4a,.ogg,.oga,.opus,.wav,audio/*"
            className="hidden"
            onChange={handleFileSelect}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Uploading..." : "Upload Audio File"}
          </Button>
          {audioUrl && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() =>
                onChange({ audioUrl: "", audioTitle: "", audioPerformer: "" })
              }
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </Button>
          )}
        </div>
      </div>

      {savedAudios.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-library-select`}>
            Select Saved Audio from R2 / Library
          </Label>
          <Select
            id={`${idPrefix}-library-select`}
            value={savedAudios.some((a) => a.audioUrl === audioUrl) ? audioUrl : ""}
            onChange={(e) => {
              const selected = savedAudios.find((a) => a.audioUrl === e.target.value);
              if (selected) {
                onChange({
                  audioUrl: selected.audioUrl,
                  audioTitle: selected.title,
                  audioPerformer: selected.performer || "",
                  tags: selected.tags,
                });
              }
            }}
          >
            <option value="">— Choose already saved audio ({savedAudios.length}) —</option>
            {savedAudios.map((item) => (
              <option key={item.id} value={item.audioUrl}>
                {item.title}
                {item.performer ? ` — ${item.performer}` : ""} [{item.storageProvider}]
                {item.tags.length ? ` (${item.tags.slice(0, 3).join(", ")})` : ""}
              </option>
            ))}
          </Select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-url`}>Uploaded Audio Path or External URL</Label>
        <Input
          id={`${idPrefix}-url`}
          placeholder="/api/audio/... or https://example.com/tilawat.mp3"
          value={audioUrl}
          onChange={(e) =>
            onChange({ audioUrl: e.target.value, audioTitle, audioPerformer })
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-title`}>Audio Track Title (optional)</Label>
          <Input
            id={`${idPrefix}-title`}
            placeholder="e.g., Surah Ar-Rahman"
            value={audioTitle}
            onChange={(e) =>
              onChange({ audioUrl, audioTitle: e.target.value, audioPerformer })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-performer`}>Reciter / Performer (optional)</Label>
          <Input
            id={`${idPrefix}-performer`}
            placeholder="e.g., Mishary Rashid Alafasy"
            value={audioPerformer}
            onChange={(e) =>
              onChange({ audioUrl, audioTitle, audioPerformer: e.target.value })
            }
          />
        </div>
      </div>

      {audioUrl && (
        <audio controls preload="none" src={audioUrl} className="w-full h-9">
          Your browser does not support audio playback.
        </audio>
      )}
    </div>
  );
}
