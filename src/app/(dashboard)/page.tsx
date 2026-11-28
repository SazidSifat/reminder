"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { DeliveryChart, type ChartPoint } from "@/components/dashboard/delivery-chart";
import { PerspectiveRecommendationCard } from "@/components/dashboard/perspective-card";

interface DashboardData {
  stats: {
    totalSubscribers: number;
    activeSubscribers: number;
    inactiveSubscribers: number;
    deliveredToday: number;
    totalDelivered: number;
    pendingJobs: number;
    failedDeliveries: number;
  };
  dates: {
    timezone: string;
    gregorianDate: string;
    gregorianReadable: string;
    hijriDate: string;
    hijriMonthNameAr: string;
    isCalculatedHijri: boolean;
    isObservedOverride: boolean;
  };
  upcomingIslamic: Array<{ date: string; hijriDate: string; name: string; slug: string }>;
  upcomingCustom: Array<{ date: string; hijriDate: string; name: string; slug: string }>;
  recentDeliveries: Array<{
    id: string;
    status: string;
    telegramChatId: string;
    deliveredAt: string;
    subscriber: { username: string | null; firstName: string | null } | null;
    occurrence: { event: { name: string } | null } | null;
    broadcast: { title: string } | null;
  }>;
  issues: Array<{
    id: string;
    occurrenceDate: string;
    issueReason: string | null;
    event: { name: string } | null;
    schedule: { name: string } | null;
  }>;
  systemStatus: {
    telegramMode: "mock" | "live";
    telegramConfigured: boolean;
    telegramConnected: boolean;
    calendarLastSyncAt: string | null;
    calendarSyncStatus: string;
    workerAlive: boolean;
    workerLastBeatAt: string | null;
    automationEnabled: boolean;
  };
  chart: ChartPoint[];
}

export default function DashboardPage() {
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [range, setRange] = React.useState<"7d" | "30d">("7d");
  const [loading, setLoading] = React.useState(true);
  const [sendingTest, setSendingTest] = React.useState(false);

  const loadDashboard = React.useCallback(async (selectedRange: "7d" | "30d") => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?range=${selectedRange}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Failed to load dashboard");
      setData(json.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDashboard(range);
  }, [range, loadDashboard]);

  async function handleSendTestMessage() {
    setSendingTest(true);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_test_message" }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Test message failed");
      toast.success(`Test message dispatched (${json.data.mode} mode)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Configure Admin Test Chat ID in Settings first.");
    } finally {
      setSendingTest(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Date & Quick Actions Banner */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">Today ({data.dates.timezone})</Badge>
                {data.dates.isObservedOverride ? (
                  <Badge variant="success">Observed Override</Badge>
                ) : (
                  <Badge variant="outline">Calculated Hijri Date</Badge>
                )}
              </div>
              <CardTitle className="mt-2.5 text-xl">{data.dates.hijriDate}</CardTitle>
              <CardDescription className="mt-1 flex items-center gap-2">
                <span>{data.dates.gregorianReadable}</span>
                {data.dates.hijriMonthNameAr && (
                  <span className="font-arabic text-base text-foreground/80">
                    {data.dates.hijriMonthNameAr}
                  </span>
                )}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadDashboard(range)}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/events?new=1">
              <Button size="sm" variant="default">
                <Sparkles className="h-3.5 w-3.5" /> Create Event
              </Button>
            </Link>
            <Link href="/content?new=1">
              <Button size="sm" variant="secondary">
                <BookOpen className="h-3.5 w-3.5" /> Add Content
              </Button>
            </Link>
            <Link href="/broadcasts?new=1">
              <Button size="sm" variant="secondary">
                <Send className="h-3.5 w-3.5" /> Create Broadcast
              </Button>
            </Link>
            <Link href="/schedules?new=1">
              <Button size="sm" variant="secondary">
                <Clock className="h-3.5 w-3.5" /> Schedule Message
              </Button>
            </Link>
            <Button size="sm" variant="outline" onClick={handleSendTestMessage} disabled={sendingTest}>
              {sendingTest ? "Sending..." : "Send Test Message"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">System Status</CardTitle>
            <CardDescription>Live health & automation state</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Telegram Bot</span>
              <Badge variant={data.systemStatus.telegramConnected ? "success" : "warning"}>
                {data.systemStatus.telegramMode.toUpperCase()} •{" "}
                {data.systemStatus.telegramConnected ? "Connected" : "Offline"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Calendar Sync</span>
              <Badge variant={data.systemStatus.calendarSyncStatus === "SUCCESS" ? "success" : "warning"}>
                {data.systemStatus.calendarSyncStatus}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Worker Heartbeat</span>
              <Badge variant={data.systemStatus.workerAlive ? "success" : "warning"}>
                {data.systemStatus.workerAlive ? "Active" : "Standby / Offline"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Automation</span>
              <Badge variant={data.systemStatus.automationEnabled ? "success" : "secondary"}>
                {data.systemStatus.automationEnabled ? "Enabled" : "Paused"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <PerspectiveRecommendationCard />

      {/* Matching Content Issues Alert */}
      {data.issues.length > 0 && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" /> Content Matching Issues Require Attention
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {data.issues.map((issue) => (
              <div key={issue.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{issue.event?.name || issue.schedule?.name || "Schedule"}</strong> ({issue.occurrenceDate}):{" "}
                  {issue.issueReason}
                </span>
                <Link href="/content" className="text-xs font-medium text-primary underline">
                  Review Content
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Subscribers</span>
              <Users className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl">{data.stats.totalSubscribers}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {data.stats.activeSubscribers} active · {data.stats.inactiveSubscribers} inactive
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Delivered Today</span>
              <CheckCircle2 className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl">{data.stats.deliveredToday}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {data.stats.totalDelivered} total messages delivered
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Pending Queue</span>
              <Clock className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl">{data.stats.pendingJobs}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Scheduled jobs waiting for worker
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Failed Deliveries</span>
              <XCircle className="h-4 w-4 text-destructive" />
            </CardDescription>
            <CardTitle className="text-2xl">{data.stats.failedDeliveries}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Check Delivery History for details
          </CardContent>
        </Card>
      </div>

      {/* Chart & Upcoming Events */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DeliveryChart data={data.chart} range={range} onRangeChange={setRange} />
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-primary" /> Upcoming Islamic Events
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {data.upcomingIslamic.length === 0 ? (
                <p className="text-xs text-muted-foreground">No built-in Islamic events in the next 14 days.</p>
              ) : (
                data.upcomingIslamic.map((ev, i) => (
                  <div key={`${ev.slug}-${i}`} className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                    <div>
                      <div className="font-medium text-foreground">{ev.name}</div>
                      <div className="text-xs text-muted-foreground">{ev.hijriDate}</div>
                    </div>
                    <Badge variant="outline">{ev.date}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Sparkles className="h-4 w-4 text-primary" /> Upcoming Custom Events
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {data.upcomingCustom.length === 0 ? (
                <p className="text-xs text-muted-foreground">No custom events scheduled in the next 14 days.</p>
              ) : (
                data.upcomingCustom.map((ev, i) => (
                  <div key={`${ev.slug}-${i}`} className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                    <div>
                      <div className="font-medium text-foreground">{ev.name}</div>
                      <div className="text-xs text-muted-foreground">{ev.hijriDate}</div>
                    </div>
                    <Badge variant="outline">{ev.date}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Recent Delivery Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Delivery Activity</CardTitle>
            <CardDescription>Latest automated and broadcast Telegram deliveries</CardDescription>
          </div>
          <Link href="/delivery-history">
            <Button size="sm" variant="outline">
              View All
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {data.recentDeliveries.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No deliveries recorded yet. Start the worker or send a test message.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Recipient</th>
                    <th className="py-2 pr-4 font-medium">Source</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium">Delivered At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {data.recentDeliveries.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-4">
                        {item.subscriber?.firstName || item.subscriber?.username || item.telegramChatId}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {item.broadcast?.title || item.occurrence?.event?.name || "Scheduled Reminder"}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={item.status === "SENT" ? "success" : "destructive"}>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-xs text-muted-foreground">
                        {new Date(item.deliveredAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
