"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import {
  Activity,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/", icon: LayoutDashboard }],
  },
  {
    title: "Management",
    items: [
      { label: "Islamic Calendar", href: "/calendar", icon: CalendarDays },
      { label: "Events", href: "/events", icon: Sparkles },
      { label: "Content Library", href: "/content", icon: BookOpen },
      { label: "Message Schedules", href: "/schedules", icon: Clock },
      { label: "Broadcasts", href: "/broadcasts", icon: Send },
      { label: "Subscribers", href: "/subscribers", icon: Users },
    ],
  },
  {
    title: "Monitoring",
    items: [
      { label: "Delivery History", href: "/delivery-history", icon: History },
      { label: "System Health", href: "/system-health", icon: Activity },
    ],
  },
  {
    title: "System",
    items: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];

const ROUTE_TITLES: Record<string, { title: string; group: string }> = {
  "/": { title: "Dashboard", group: "Overview" },
  "/calendar": { title: "Islamic Calendar", group: "Management" },
  "/events": { title: "Events", group: "Management" },
  "/content": { title: "Content Library", group: "Management" },
  "/schedules": { title: "Message Schedules", group: "Management" },
  "/broadcasts": { title: "Broadcasts", group: "Management" },
  "/subscribers": { title: "Subscribers", group: "Management" },
  "/delivery-history": { title: "Delivery History", group: "Monitoring" },
  "/system-health": { title: "System Health", group: "Monitoring" },
  "/settings": { title: "Settings", group: "System" },
};

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { resolvedTheme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const routeMeta = ROUTE_TITLES[pathname] ?? { title: "Admin", group: "Daily Noor" };

  const renderNav = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Moon className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-foreground">Daily Noor</div>
              <div className="text-[11px] text-muted-foreground">Islamic Reminder Admin</div>
            </div>
          )}
        </Link>
        {isMobile ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </Button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Sidebar Navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      collapsed && !isMobile && "justify-center px-2"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        {(!collapsed || isMobile) && session?.user?.email && (
          <div className="mb-2 truncate px-2 text-xs text-muted-foreground">
            {session.user.email}
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          className={cn("w-full justify-start gap-2.5 text-muted-foreground", collapsed && !isMobile && "justify-center px-2")}
          onClick={() => signOut({ callbackUrl: "/login" })}
          title="Sign out"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign out</span>}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden border-r border-border bg-card transition-all duration-200 lg:block shrink-0",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <div className="sticky top-0 h-screen">{renderNav(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 border-r border-border bg-card">
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="hidden text-muted-foreground sm:inline">{routeMeta.group}</span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-muted-foreground sm:inline" />
              <h1 className="truncate font-semibold text-foreground">{routeMeta.title}</h1>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Toggle theme"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
