"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export interface ChartPoint {
  date: string;
  sent: number;
  failed: number;
}

export function DeliveryChart({
  data,
  range,
  onRangeChange,
}: {
  data: ChartPoint[];
  range: "7d" | "30d";
  onRangeChange: (r: "7d" | "30d") => void;
}) {
  const maxVal = Math.max(4, ...data.map((d) => d.sent + d.failed));
  const totalSent = data.reduce((acc, d) => acc + d.sent, 0);
  const totalFailed = data.reduce((acc, d) => acc + d.failed, 0);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-4">
        <div>
          <CardTitle>Delivery Statistics</CardTitle>
          <CardDescription>
            {totalSent} sent, {totalFailed} failed over the last {range === "7d" ? "7 days" : "30 days"}
          </CardDescription>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-1">
          <Button
            type="button"
            size="sm"
            variant={range === "7d" ? "default" : "ghost"}
            onClick={() => onRangeChange("7d")}
          >
            7 Days
          </Button>
          <Button
            type="button"
            size="sm"
            variant={range === "30d" ? "default" : "ghost"}
            onClick={() => onRangeChange("30d")}
          >
            30 Days
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex h-48 items-end gap-1.5 pt-4">
          {data.map((point) => {
            const sentHeight = Math.round((point.sent / maxVal) * 100);
            const failedHeight = Math.round((point.failed / maxVal) * 100);
            const label = point.date.slice(5);
            return (
              <div
                key={point.date}
                className="group relative flex flex-1 flex-col items-center justify-end h-full"
                title={`${point.date}: ${point.sent} sent, ${point.failed} failed`}
              >
                <div className="flex w-full max-w-[26px] flex-col justify-end h-[85%] gap-0.5">
                  {point.failed > 0 && (
                    <div
                      className="w-full rounded-t-sm bg-destructive/80 transition-all"
                      style={{ height: `${Math.max(4, failedHeight)}%` }}
                    />
                  )}
                  <div
                    className="w-full rounded-t-sm bg-primary/85 group-hover:bg-primary transition-all"
                    style={{ height: `${point.sent > 0 ? Math.max(6, sentHeight) : 2}%`, opacity: point.sent > 0 ? 1 : 0.25 }}
                  />
                </div>
                {(data.length <= 10 || data.indexOf(point) % 5 === 0 || data.indexOf(point) === data.length - 1) && (
                  <span className="mt-1.5 text-[10px] text-muted-foreground">{label}</span>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-primary" /> Sent
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-destructive" /> Failed
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
