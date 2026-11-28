"use client";

import * as React from "react";
import { Download, Search, Users, UserX, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";

interface SubscriberItem {
  id: string;
  telegramChatId: string;
  username: string | null;
  firstName: string | null;
  isActive: boolean;
  subscribedAt: string;
  lastDeliveredAt: string | null;
  totalDelivered: number;
}

export default function SubscribersPage() {
  const [items, setItems] = React.useState<SubscriberItem[]>([]);
  const [stats, setStats] = React.useState({ total: 0, active: 0, inactive: 0 });
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [toggleTarget, setToggleTarget] = React.useState<SubscriberItem | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        status,
        ...(search ? { search } : {}),
      });
      const res = await fetch(`/api/subscribers?${qs.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setItems(json.data.items);
        setStats(json.data.stats);
        setTotalPages(Math.max(1, json.data.totalPages));
      }
    } catch {
      toast.error("Failed to load subscribers");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  async function confirmToggle() {
    if (!toggleTarget) return;
    try {
      const res = await fetch(`/api/subscribers/${toggleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !toggleTarget.isActive }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
      toast.success(
        toggleTarget.isActive ? "Subscriber deactivated" : "Subscriber reactivated"
      );
      setToggleTarget(null);
      await loadData();
    } catch {
      toast.error("Failed to update subscriber");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Subscribers</h2>
          <p className="text-sm text-muted-foreground">
            Telegram users register automatically via /start without needing a website account.
          </p>
        </div>
        <Button variant="outline" onClick={() => window.location.assign("/api/subscribers/export")}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Subscribers</CardDescription>
            <CardTitle className="text-2xl">{stats.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active</CardDescription>
            <CardTitle className="text-2xl text-primary">{stats.active}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Inactive</CardDescription>
            <CardTitle className="text-2xl text-muted-foreground">{stats.inactive}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search by chat ID, username, or first name..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
          <Select
            className="w-40"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value as "all" | "active" | "inactive");
            }}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No subscribers found"
          description="Subscribers appear here automatically when users message /start to the Telegram bot."
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Telegram Chat ID</th>
                    <th className="py-2 pr-4 font-medium">Username</th>
                    <th className="py-2 pr-4 font-medium">First Name</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Subscribed</th>
                    <th className="py-2 pr-4 font-medium">Last Delivery</th>
                    <th className="py-2 pr-4 font-medium">Total Sent</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {items.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-3 pr-4 font-mono text-xs">{sub.telegramChatId}</td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {sub.username ? `@${sub.username}` : "—"}
                      </td>
                      <td className="py-3 pr-4">{sub.firstName || "—"}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={sub.isActive ? "success" : "secondary"}>
                          {sub.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {new Date(sub.subscribedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {sub.lastDeliveredAt ? new Date(sub.lastDeliveredAt).toLocaleString() : "—"}
                      </td>
                      <td className="py-3 pr-4 text-xs">{sub.totalDelivered}</td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setToggleTarget(sub)}
                        >
                          {sub.isActive ? (
                            <>
                              <UserX className="h-3.5 w-3.5 text-destructive" /> Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5 text-primary" /> Activate
                            </>
                          )}
                        </Button>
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

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => !open && setToggleTarget(null)}
        title={toggleTarget?.isActive ? "Deactivate Subscriber" : "Activate Subscriber"}
        description={`${
          toggleTarget?.isActive ? "Stop sending reminders to" : "Resume sending reminders to"
        } chat ID ${toggleTarget?.telegramChatId}?`}
        confirmLabel={toggleTarget?.isActive ? "Deactivate" : "Activate"}
        destructive={toggleTarget?.isActive}
        onConfirm={confirmToggle}
      />
    </div>
  );
}
