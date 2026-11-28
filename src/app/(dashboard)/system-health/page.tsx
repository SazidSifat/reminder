"use client";

import * as React from "react";
import { Activity, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";

interface HealthData {
  dbHealthy: boolean;
  telegramMode: string;
  automationEnabled: boolean;
  lastCalendarSyncAt: string | null;
  lastCalendarSyncStatus: string;
  lastCalendarSyncError: string | null;
  heartbeats: Array<{
    id: string;
    workerId: string;
    status: string;
    telegramMode: string;
    telegramConnected: boolean;
    lastBeatAt: string;
    lastSchedulerRunAt: string | null;
    activeJobsCount: number;
  }>;
  jobCounts: Record<string, number>;
  recentIssues: Array<{
    id: string;
    occurrenceDate: string;
    issueReason: string | null;
    event: { name: string } | null;
    schedule: { name: string } | null;
  }>;
}

export default function SystemHealthPage() {
  const [data, setData] = React.useState<HealthData | null>(null);
  const [loading, setLoading] = React.useState(true);

  const loadHealth = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/worker-health");
      const json = await res.json();
      if (json.ok) setData(json.data);
    } catch {
      toast.error("Failed to fetch worker health");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  if (loading && !data) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">System Health</h2>
          <p className="text-sm text-muted-foreground">
            Worker heartbeats, job queue metrics, calendar sync status, and matching diagnostics.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadHealth}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>PostgreSQL Database</CardDescription>
            <CardTitle>
              <Badge variant={data.dbHealthy ? "success" : "destructive"}>
                {data.dbHealthy ? "Connected" : "Unreachable"}
              </Badge>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Telegram Transport</CardDescription>
            <CardTitle>
              <Badge variant="default">{data.telegramMode.toUpperCase()}</Badge>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Calendar Sync</CardDescription>
            <CardTitle>
              <Badge variant={data.lastCalendarSyncStatus === "SUCCESS" ? "success" : "warning"}>
                {data.lastCalendarSyncStatus}
              </Badge>
            </CardTitle>
          </CardHeader>
          {data.lastCalendarSyncAt && (
            <CardContent className="text-xs text-muted-foreground">
              {new Date(data.lastCalendarSyncAt).toLocaleString()}
            </CardContent>
          )}
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Job Queue Summary</CardDescription>
            <CardTitle className="text-base">
              {data.jobCounts.PENDING ?? 0} pending · {data.jobCounts.SENT ?? 0} sent
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {data.jobCounts.PROCESSING ?? 0} processing · {data.jobCounts.FAILED ?? 0} failed
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" /> Worker Heartbeats
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.heartbeats.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No worker heartbeats recorded yet. Run <code>pnpm worker</code> or{" "}
              <code>pnpm worker:once</code>.
            </p>
          ) : (
            <div className="space-y-2 text-sm">
              {data.heartbeats.map((hb) => (
                <div
                  key={hb.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold">{hb.workerId}</div>
                    <div className="text-xs text-muted-foreground">
                      Last beat: {new Date(hb.lastBeatAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{hb.telegramMode.toUpperCase()}</Badge>
                    <Badge variant={hb.status === "HEALTHY" ? "success" : "warning"}>
                      {hb.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Content Matching Issues</CardTitle>
          <CardDescription>Occurrences skipped because approved matching content was unavailable</CardDescription>
        </CardHeader>
        <CardContent>
          {data.recentIssues.length === 0 ? (
            <p className="text-sm text-muted-foreground">No content matching issues recorded.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {data.recentIssues.map((issue) => (
                <div key={issue.id} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <div className="font-medium">
                    {issue.event?.name || issue.schedule?.name || "Schedule"} ({issue.occurrenceDate})
                  </div>
                  <div className="text-xs text-muted-foreground">{issue.issueReason}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
