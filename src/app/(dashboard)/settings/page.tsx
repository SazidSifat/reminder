"use client";

import * as React from "react";
import { Save, Send, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface SettingsPayload {
  settings: {
    appName: string;
    timezone: string;
    defaultLanguage: "bn" | "en" | "both";
    defaultDeliveryTime: string;
    hijriCalculationMethod: number;
    hijriAdjustment: number;
    calendarSyncIntervalMinutes: number;
    botUsername: string | null;
    adminTestChatId: string | null;
    welcomeMessage: string;
    unsubscribeMessage: string;
    automationEnabled: boolean;
    defaultRetryLimit: number;
    duplicateAvoidanceDays: number;
    conflictPolicy: "SEND_ALL" | "HIGHEST_PRIORITY" | "COMBINE";
    deliveryRatePerSecond: number;
    dailyPerspectiveEnabled: boolean;
    aiRecommendationEnabled: boolean;
    aiWishesEnabled: boolean;
  };
  templates: Array<{
    id: string;
    key: string;
    name: string;
    type: string;
    body: string;
  }>;
  environmentStatus: {
    telegramMode: "mock" | "live";
    botTokenConfigured: boolean;
    adminTestChatIdFromEnv: boolean;
    r2Configured: boolean;
    r2BucketName: string | null;
    aiConfigured: boolean;
    aiProvider?: "gemini" | "openai" | "none";
    aiModel: string;
  };
}

export default function SettingsPage() {
  const [data, setData] = React.useState<SettingsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [testingConn, setTestingConn] = React.useState(false);
  const [sendingTest, setSendingTest] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/settings");
        const json = await res.json();
        if (json.ok) setData(json.data);
      } catch {
        toast.error("Failed to load settings");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data.settings,
          hijriCalculationMethod: Number(data.settings.hijriCalculationMethod),
          hijriAdjustment: Number(data.settings.hijriAdjustment),
          calendarSyncIntervalMinutes: Number(data.settings.calendarSyncIntervalMinutes),
          defaultRetryLimit: Number(data.settings.defaultRetryLimit),
          duplicateAvoidanceDays: Number(data.settings.duplicateAvoidanceDays),
          deliveryRatePerSecond: Number(data.settings.deliveryRatePerSecond),
          templates: data.templates.map((t) => ({ id: t.id, body: t.body })),
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to save settings");
      toast.success("Settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestConnection() {
    setTestingConn(true);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_connection" }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      if (json.data.connected) {
        toast.success(`Connected (${json.data.mode} mode): @${json.data.botUsername || "bot"}`);
      } else {
        toast.error(json.data.error || "Connection failed");
      }
    } catch {
      toast.error("Connection test failed");
    } finally {
      setTestingConn(false);
    }
  }

  async function handleSendTestMessage() {
    setSendingTest(true);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_test_message",
          chatId: data?.settings.adminTestChatId || undefined,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success(`Test message sent (${json.data.mode} mode)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test send failed");
    } finally {
      setSendingTest(false);
    }
  }

  if (loading || !data) {
    return <Skeleton className="h-96 w-full" />;
  }

  const updateSetting = <K extends keyof SettingsPayload["settings"]>(
    key: K,
    val: SettingsPayload["settings"][K]
  ) => {
    setData((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, [key]: val } } : prev
    );
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Settings & Templates</h2>
          <p className="text-sm text-muted-foreground">
            Configure timezone, Islamic calendar method, Telegram bot messages, automation, and templates.
          </p>
        </div>
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save All Settings"}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* General */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">General</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="st-app">Application Name</Label>
              <Input
                id="st-app"
                value={data.settings.appName}
                onChange={(e) => updateSetting("appName", e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="st-tz">Timezone</Label>
                <Input
                  id="st-tz"
                  value={data.settings.timezone}
                  onChange={(e) => updateSetting("timezone", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-time">Default Delivery Time</Label>
                <Input
                  id="st-time"
                  type="time"
                  value={data.settings.defaultDeliveryTime}
                  onChange={(e) => updateSetting("defaultDeliveryTime", e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-lang">Default Message Language</Label>
              <Select
                id="st-lang"
                value={data.settings.defaultLanguage}
                onChange={(e) =>
                  updateSetting("defaultLanguage", e.target.value as "bn" | "en" | "both")
                }
              >
                <option value="bn">Bangla (with Arabic)</option>
                <option value="en">English (with Arabic)</option>
                <option value="both">Both Bangla & English</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Islamic Calendar */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Islamic Calendar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="st-method">Hijri Calculation Method</Label>
                <Select
                  id="st-method"
                  value={data.settings.hijriCalculationMethod}
                  onChange={(e) =>
                    updateSetting("hijriCalculationMethod", Number(e.target.value))
                  }
                >
                  <option value={1}>HJCoSA (High Judicial Council of Saudi Arabia)</option>
                  <option value={2}>Umm al-Qura University, Makkah</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-adj">Hijri Adjustment (days)</Label>
                <Input
                  id="st-adj"
                  type="number"
                  min={-3}
                  max={3}
                  value={data.settings.hijriAdjustment}
                  onChange={(e) => updateSetting("hijriAdjustment", Number(e.target.value))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-sync">Sync Interval (minutes)</Label>
              <Input
                id="st-sync"
                type="number"
                min={30}
                value={data.settings.calendarSyncIntervalMinutes}
                onChange={(e) =>
                  updateSetting("calendarSyncIntervalMinutes", Number(e.target.value))
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Telegram */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Telegram Bot</span>
              <Badge variant={data.environmentStatus.telegramMode === "live" ? "success" : "warning"}>
                {data.environmentStatus.telegramMode.toUpperCase()} MODE
              </Badge>
            </CardTitle>
            <CardDescription>
              Bot Token is configured strictly via server environment variables and never exposed here.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-muted/40 p-2.5 text-xs">
              <span>TELEGRAM_BOT_TOKEN</span>
              <Badge variant={data.environmentStatus.botTokenConfigured ? "success" : "secondary"}>
                {data.environmentStatus.botTokenConfigured ? "Configured in env" : "Not set (Mock active)"}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="st-botuser">Bot Username</Label>
                <Input
                  id="st-botuser"
                  placeholder="DailyNoorBot"
                  value={data.settings.botUsername ?? ""}
                  onChange={(e) => updateSetting("botUsername", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-chatid">Admin Test Chat ID</Label>
                <Input
                  id="st-chatid"
                  placeholder="e.g., 123456789"
                  value={data.settings.adminTestChatId ?? ""}
                  onChange={(e) => updateSetting("adminTestChatId", e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-welcome">Welcome Message (/start)</Label>
              <Textarea
                id="st-welcome"
                value={data.settings.welcomeMessage}
                onChange={(e) => updateSetting("welcomeMessage", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-unsub">Unsubscribe Message (/stop)</Label>
              <Textarea
                id="st-unsub"
                value={data.settings.unsubscribeMessage}
                onChange={(e) => updateSetting("unsubscribeMessage", e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
                disabled={testingConn}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Test Connection
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleSendTestMessage}
                disabled={sendingTest}
              >
                <Send className="h-3.5 w-3.5" /> Send Test Message
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Automation */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Automation & Delivery</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={data.settings.automationEnabled}
                onChange={(e) => updateSetting("automationEnabled", e.target.checked)}
              />
              Enable Automatic Reminder Delivery
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="st-retry">Default Retry Limit</Label>
                <Input
                  id="st-retry"
                  type="number"
                  min={1}
                  max={10}
                  value={data.settings.defaultRetryLimit}
                  onChange={(e) => updateSetting("defaultRetryLimit", Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-avoid">Duplicate Avoidance (days)</Label>
                <Input
                  id="st-avoid"
                  type="number"
                  min={0}
                  max={90}
                  value={data.settings.duplicateAvoidanceDays}
                  onChange={(e) => updateSetting("duplicateAvoidanceDays", Number(e.target.value))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="st-conflict">Event Conflict Policy</Label>
                <Select
                  id="st-conflict"
                  value={data.settings.conflictPolicy}
                  onChange={(e) =>
                    updateSetting(
                      "conflictPolicy",
                      e.target.value as "SEND_ALL" | "HIGHEST_PRIORITY" | "COMBINE"
                    )
                  }
                >
                  <option value="HIGHEST_PRIORITY">Highest Priority Only</option>
                  <option value="SEND_ALL">Send All</option>
                  <option value="COMBINE">Combine Compatible Messages</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-rate">Rate Limit (msgs/sec)</Label>
                <Input
                  id="st-rate"
                  type="number"
                  min={1}
                  max={30}
                  value={data.settings.deliveryRatePerSecond}
                  onChange={(e) => updateSetting("deliveryRatePerSecond", Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Cloudflare R2 Audio & AI Perspective Engine
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant={data.environmentStatus.r2Configured ? "success" : "secondary"}>
                  R2 Storage:{" "}
                  {data.environmentStatus.r2Configured
                    ? `Connected (${data.environmentStatus.r2BucketName})`
                    : "Local Fallback"}
                </Badge>
                <Badge variant={data.environmentStatus.aiConfigured ? "success" : "secondary"}>
                  AI API:{" "}
                  {data.environmentStatus.aiConfigured
                    ? `${(data.environmentStatus.aiProvider || "ai").toUpperCase()} (${data.environmentStatus.aiModel})`
                    : "Not Set (Deterministic Fallback)"}
                </Badge>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={data.settings.dailyPerspectiveEnabled}
                  onChange={(e) => updateSetting("dailyPerspectiveEnabled", e.target.checked)}
                />
                Enable Daily Calendar Perspective & Tag Matching
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={data.settings.aiRecommendationEnabled}
                  onChange={(e) => updateSetting("aiRecommendationEnabled", e.target.checked)}
                />
                Use AI API to rank existing approved Ayat, Surah &amp; R2 Audio
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={data.settings.aiWishesEnabled}
                  onChange={(e) => updateSetting("aiWishesEnabled", e.target.checked)}
                />
                Use AI API to generate daily calendar wishes message
              </label>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Message Templates */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Message Templates</CardTitle>
          <CardDescription>
            Supported placeholders: {"{{event_name}}"}, {"{{hijri_date}}"}, {"{{gregorian_date}}"},{" "}
            {"{{title}}"}, {"{{arabic_text}}"}, {"{{translation_bn}}"}, {"{{translation_en}}"},{" "}
            {"{{reflection}}"}, {"{{reference}}"}. Empty sections are omitted automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          {data.templates.map((tpl, idx) => (
            <div key={tpl.id} className="space-y-1.5">
              <Label htmlFor={`tpl-${tpl.id}`}>{tpl.name}</Label>
              <Textarea
                id={`tpl-${tpl.id}`}
                rows={8}
                className="font-mono text-xs"
                value={tpl.body}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setData((prev) => {
                    if (!prev) return prev;
                    const updated = [...prev.templates];
                    updated[idx] = { ...tpl, body: nextVal };
                    return { ...prev, templates: updated };
                  });
                }}
              />
            </div>
          ))}
        </CardContent>
      </Card>
    </form>
  );
}
