"use client";

import * as React from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, RefreshCw, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

interface CalendarDayItem {
  gregorianDate: string;
  gregorianDay: number;
  gregorianMonth: number;
  gregorianYear: number;
  weekday: string;
  hijriDate: string;
  hijriDay: number;
  hijriMonth: number;
  hijriMonthNameEn: string;
  hijriMonthNameAr: string;
  hijriYear: number;
  hijriDaysInMonth: number;
  isCalculated: boolean;
  isOverridden: boolean;
  isObserved: boolean;
  overrideNote: string | null;
  events: Array<{
    id: string;
    slug: string;
    name: string;
    eventType: "BUILTIN_ISLAMIC" | "CUSTOM";
    enabled: boolean;
    deliveryTime: string;
    description: string | null;
  }>;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HIJRI_MONTH_OPTIONS = [
  { value: 1, label: "1 — Muharram" },
  { value: 2, label: "2 — Safar" },
  { value: 3, label: "3 — Rabi al-Awwal" },
  { value: 4, label: "4 — Rabi al-Thani" },
  { value: 5, label: "5 — Jumada al-Ula" },
  { value: 6, label: "6 — Jumada al-Akhirah" },
  { value: 7, label: "7 — Rajab" },
  { value: 8, label: "8 — Sha'ban" },
  { value: 9, label: "9 — Ramadan" },
  { value: 10, label: "10 — Shawwal" },
  { value: 11, label: "11 — Dhul Qi'dah" },
  { value: 12, label: "12 — Dhul Hijjah" },
];

export default function IslamicCalendarPage() {
  const now = new Date();
  const [year, setYear] = React.useState(now.getFullYear());
  const [month, setMonth] = React.useState(now.getMonth() + 1);
  const [days, setDays] = React.useState<CalendarDayItem[]>([]);
  const [selectedDay, setSelectedDay] = React.useState<CalendarDayItem | null>(null);
  const [lastSyncAt, setLastSyncAt] = React.useState<string | null>(null);
  const [syncStatus, setSyncStatus] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);

  const [overrideModalOpen, setOverrideModalOpen] = React.useState(false);
  const [ovHijriDay, setOvHijriDay] = React.useState(1);
  const [ovHijriMonth, setOvHijriMonth] = React.useState(1);
  const [ovHijriYear, setOvHijriYear] = React.useState(1448);
  const [ovNote, setOvNote] = React.useState("");
  const [ovObserved, setOvObserved] = React.useState(true);
  const [savingOverride, setSavingOverride] = React.useState(false);

  const loadMonth = React.useCallback(async (y: number, m: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/calendar?year=${y}&month=${m}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to load calendar");
      setDays(json.data.days);
      setLastSyncAt(json.data.lastCalendarSyncAt);
      setSyncStatus(json.data.lastCalendarSyncStatus);
      setSelectedDay((prev) => {
        if (!prev) return json.data.days[0] ?? null;
        return json.data.days.find((d: CalendarDayItem) => d.gregorianDate === prev.gregorianDate) ?? json.data.days[0] ?? null;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load calendar");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadMonth(year, month);
  }, [year, month, loadMonth]);

  function prevMonth() {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await fetch("/api/calendar/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Sync failed");
      if (json.data.source === "aladhan") {
        toast.success(`Synced ${json.data.syncedCount} days from AlAdhan API`);
      } else {
        toast.warning("AlAdhan API unavailable; preserved cache and used local calculation fallback.");
      }
      await loadMonth(year, month);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  function openOverrideModal(day: CalendarDayItem) {
    setOvHijriDay(day.hijriDay);
    setOvHijriMonth(day.hijriMonth);
    setOvHijriYear(day.hijriYear);
    setOvNote(day.overrideNote ?? "");
    setOvObserved(true);
    setOverrideModalOpen(true);
  }

  async function saveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDay) return;
    setSavingOverride(true);
    try {
      const res = await fetch("/api/calendar/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gregorianDate: selectedDay.gregorianDate,
          hijriDay: Number(ovHijriDay),
          hijriMonth: Number(ovHijriMonth),
          hijriYear: Number(ovHijriYear),
          note: ovNote || null,
          isObserved: ovObserved,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to save override");
      toast.success("Manual moon-sighting override saved");
      setOverrideModalOpen(false);
      await loadMonth(year, month);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save override");
    } finally {
      setSavingOverride(false);
    }
  }

  async function removeOverride(gregorianDate: string) {
    try {
      const res = await fetch(`/api/calendar/overrides?gregorianDate=${gregorianDate}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to remove override");
      toast.success("Manual override removed");
      await loadMonth(year, month);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove override");
    }
  }

  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;

  const firstWeekday = days[0]
    ? new Date(`${days[0].gregorianDate}T00:00:00Z`).getUTCDay()
    : 0;

  const monthLabel = new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Islamic & Gregorian Calendar</h2>
          <p className="text-sm text-muted-foreground">
            Calculated Hijri dates are synced from AlAdhan and preserved alongside manual moon-sighting overrides.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {lastSyncAt && (
            <Badge variant={syncStatus === "SUCCESS" ? "success" : "warning"}>
              Last sync: {new Date(lastSyncAt).toLocaleString()}
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
            <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
            {syncing ? "Syncing..." : "Sync Month"}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-primary" /> {monthLabel}
            </CardTitle>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="icon" onClick={prevMonth} aria-label="Previous month">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={nextMonth} aria-label="Next month">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-96 w-full" />
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map((w) => (
                  <div
                    key={w}
                    className={cn(
                      "py-1.5 text-center text-xs font-semibold uppercase tracking-wide",
                      w === "Fri" ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {w}
                  </div>
                ))}

                {Array.from({ length: firstWeekday }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="min-h-[88px] rounded-lg bg-muted/20" />
                ))}

                {days.map((day) => {
                  const isToday = day.gregorianDate === todayIso;
                  const isFriday = day.weekday === "Friday";
                  const isSelected = selectedDay?.gregorianDate === day.gregorianDate;

                  return (
                    <button
                      type="button"
                      key={day.gregorianDate}
                      onClick={() => setSelectedDay(day)}
                      className={cn(
                        "flex min-h-[88px] flex-col justify-between rounded-lg border p-2 text-left transition-colors cursor-pointer",
                        isSelected
                          ? "border-primary bg-primary/10 ring-1 ring-primary"
                          : isToday
                            ? "border-primary/60 bg-primary/5"
                            : isFriday
                              ? "border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                              : "border-border bg-card hover:bg-accent/50"
                      )}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className={cn("text-sm font-semibold", isToday && "text-primary")}>
                          {day.gregorianDay}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {day.hijriDay} {day.hijriMonthNameEn.slice(0, 3)}
                        </span>
                      </div>

                      <div className="mt-1 space-y-1">
                        {day.isOverridden && (
                          <span className="block truncate rounded bg-primary/15 px-1 py-0.5 text-[10px] font-medium text-primary">
                            Observed
                          </span>
                        )}
                        {day.events.slice(0, 2).map((ev) => (
                          <span
                            key={ev.id}
                            className={cn(
                              "block truncate rounded px-1 py-0.5 text-[10px] font-medium",
                              ev.eventType === "BUILTIN_ISLAMIC"
                                ? "bg-secondary text-secondary-foreground"
                                : "bg-muted text-foreground"
                            )}
                          >
                            {ev.name}
                          </span>
                        ))}
                        {day.events.length > 2 && (
                          <span className="block text-[10px] text-muted-foreground">
                            +{day.events.length - 2} more
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Selected Date Details & Moon-Sighting Override */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Date Details</CardTitle>
            <CardDescription>
              {selectedDay ? selectedDay.gregorianDate : "Select a day from the calendar"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedDay ? (
              <>
                <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Hijri Date</span>
                    {selectedDay.isOverridden ? (
                      <Badge variant="success">Observed Override</Badge>
                    ) : (
                      <Badge variant="outline">Calculated (Not Moon-Sighted)</Badge>
                    )}
                  </div>
                  <div className="text-base font-semibold">
                    {selectedDay.hijriDay} {selectedDay.hijriMonthNameEn} {selectedDay.hijriYear} AH
                  </div>
                  {selectedDay.hijriMonthNameAr && (
                    <div className="font-arabic text-base text-muted-foreground">
                      {selectedDay.hijriMonthNameAr}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    {selectedDay.weekday} · Month length: {selectedDay.hijriDaysInMonth} days
                  </div>
                  {selectedDay.overrideNote && (
                    <p className="mt-1 text-xs text-primary">Note: {selectedDay.overrideNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openOverrideModal(selectedDay)}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust Hijri Date
                  </Button>
                  {selectedDay.isOverridden && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => removeOverride(selectedDay.gregorianDate)}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Reset Override
                    </Button>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Events on this Date ({selectedDay.events.length})
                  </div>
                  {selectedDay.events.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No events scheduled on this date.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedDay.events.map((ev) => (
                        <div key={ev.id} className="rounded-lg border border-border p-3 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{ev.name}</span>
                            <Badge variant={ev.enabled ? "success" : "secondary"}>
                              {ev.enabled ? ev.deliveryTime : "Disabled"}
                            </Badge>
                          </div>
                          {ev.description && (
                            <p className="mt-1 text-xs text-muted-foreground">{ev.description}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={overrideModalOpen}
        onOpenChange={setOverrideModalOpen}
        title="Manual Hijri Date Override"
        description={`Adjust observed Hijri date for ${selectedDay?.gregorianDate ?? ""}. Overrides are preserved during automatic AlAdhan sync.`}
      >
        <form onSubmit={saveOverride} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ov-day">Hijri Day</Label>
              <Input
                id="ov-day"
                type="number"
                min={1}
                max={30}
                value={ovHijriDay}
                onChange={(e) => setOvHijriDay(Number(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ov-month">Hijri Month</Label>
              <Select
                id="ov-month"
                value={ovHijriMonth}
                onChange={(e) => setOvHijriMonth(Number(e.target.value))}
              >
                {HIJRI_MONTH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ov-year">Hijri Year</Label>
              <Input
                id="ov-year"
                type="number"
                min={1300}
                max={1600}
                value={ovHijriYear}
                onChange={(e) => setOvHijriYear(Number(e.target.value))}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ov-note">Moon-Sighting Note</Label>
            <Input
              id="ov-note"
              placeholder="e.g., Local moon sighting confirmed in Bangladesh"
              value={ovNote}
              onChange={(e) => setOvNote(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={ovObserved}
              onChange={(e) => setOvObserved(e.target.checked)}
              className="rounded border-input"
            />
            Mark as confirmed local moon-sighting observation
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOverrideModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingOverride}>
              {savingOverride ? "Saving..." : "Save Override"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
