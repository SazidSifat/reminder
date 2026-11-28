"use client";

import * as React from "react";
import { History, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";

interface DeliveryLogItem {
  id: string;
  telegramChatId: string;
  status: "SENT" | "FAILED" | "SKIPPED";
  errorCode: string | null;
  errorMessage: string | null;
  telegramMessageId: string | null;
  deliveredAt: string;
  subscriber: { username: string | null; firstName: string | null } | null;
  occurrence: { event: { name: string } | null; schedule: { name: string } | null } | null;
  broadcast: { title: string } | null;
}

export default function DeliveryHistoryPage() {
  const [items, setItems] = React.useState<DeliveryLogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "25",
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search ? { search } : {}),
      });
      const res = await fetch(`/api/delivery-history?${qs.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setItems(json.data.items);
        setTotalPages(Math.max(1, json.data.totalPages));
      }
    } catch {
      toast.error("Failed to load delivery history");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Delivery History</h2>
        <p className="text-sm text-muted-foreground">
          Audit log of every automated reminder and broadcast dispatch attempt.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search by chat ID, username, or error..."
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
            <option value="SENT">Sent</option>
            <option value="FAILED">Failed</option>
            <option value="SKIPPED">Skipped</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No delivery logs yet"
          description="Logs will appear once reminders or broadcasts are processed by the worker."
        />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Delivery Records</CardTitle>
            <CardDescription>Showing recent dispatches in reverse chronological order</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Recipient</th>
                    <th className="py-2 pr-4 font-medium">Source</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Message ID / Error</th>
                    <th className="py-2 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium">
                          {item.subscriber?.firstName || item.subscriber?.username || item.telegramChatId}
                        </div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {item.telegramChatId}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {item.broadcast?.title ||
                          item.occurrence?.event?.name ||
                          item.occurrence?.schedule?.name ||
                          "—"}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={item.status === "SENT" ? "success" : "destructive"}>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground max-w-xs truncate">
                        {item.status === "SENT"
                          ? item.telegramMessageId || "Delivered"
                          : item.errorMessage || item.errorCode || "Failed"}
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {new Date(item.deliveredAt).toLocaleString()}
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
    </div>
  );
}
