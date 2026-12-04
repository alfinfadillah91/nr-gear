"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  FolderPlus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useInventory } from "@/context/InventoryContext";
import { formatRelativeTime } from "@/lib/format";
import type { NotificationRecord, NotificationType } from "@/types/inventory";

interface NotificationBellButtonProps {
  onClick: () => void;
  className?: string;
}

export function NotificationBellButton({
  onClick,
  className = "",
}: NotificationBellButtonProps) {
  const { unreadNotificationCount } = useInventory();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Notifications${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} unread)` : ""}`}
      className={`relative flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-700 shadow-2xs transition hover:border-[#0c1939]/40 hover:text-[#0c1939] active:scale-95 ${className}`}
    >
      <Bell className="h-4 w-4" />
      {unreadNotificationCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
          {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
        </span>
      )}
    </button>
  );
}

function getNotificationMeta(type: NotificationType) {
  switch (type) {
    case "project_submitted":
      return {
        icon: FolderPlus,
        bg: "bg-[#0c1939]/10 text-[#0c1939]",
        label: "New Project",
      };
    case "date_changed":
      return {
        icon: CalendarClock,
        bg: "bg-amber-100 text-amber-800",
        label: "Date Change",
      };
    case "loan_approved":
      return {
        icon: CheckCircle2,
        bg: "bg-emerald-100 text-emerald-700",
        label: "Approved",
      };
    case "loan_rejected":
      return {
        icon: XCircle,
        bg: "bg-rose-100 text-rose-700",
        label: "Rejected",
      };
    case "return_requested":
      return {
        icon: RotateCcw,
        bg: "bg-sky-100 text-sky-700",
        label: "Return Check",
      };
    case "return_approved":
      return {
        icon: ShieldCheck,
        bg: "bg-emerald-100 text-emerald-700",
        label: "Return Verified",
      };
    case "due_reminder":
      return {
        icon: Clock,
        bg: "bg-amber-100 text-amber-800",
        label: "Reminder",
      };
  }
}

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationDrawer({ open, onClose }: NotificationDrawerProps) {
  const {
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
  } = useInventory();
  const router = useRouter();

  const [tab, setTab] = useState<"all" | "unread" | "reminders">("all");

  const filtered = useMemo(() => {
    if (tab === "unread") return notifications.filter((n) => !n.is_read);
    if (tab === "reminders")
      return notifications.filter((n) => n.type === "due_reminder");
    return notifications;
  }, [notifications, tab]);

  const hasClearableRead = useMemo(
    () => notifications.some((n) => n.is_read && !n.is_reminder),
    [notifications]
  );

  if (!open) return null;

  const handleNotificationClick = async (item: NotificationRecord) => {
    if (!item.is_read) {
      await markNotificationRead(item.id);
    }
    onClose();
    if (item.link) {
      if (item.link.startsWith("/admin") && typeof window !== "undefined") {
        const qIndex = item.link.indexOf("?");
        const tabParam =
          qIndex >= 0
            ? new URLSearchParams(item.link.slice(qIndex + 1)).get("tab")
            : "pending";
        if (tabParam) {
          window.dispatchEvent(
            new CustomEvent("nr-admin-tab", { detail: tabParam })
          );
        }
      }
      router.push(item.link);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/40 backdrop-blur-[2px] sm:items-stretch animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-stone-200 bg-white shadow-2xl sm:max-h-full sm:w-[420px] sm:rounded-none sm:border-l sm:border-t-0 safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0c1939] text-white">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-950">
                Notifications
              </h2>
              <p className="text-[11px] text-stone-500">
                {unreadNotificationCount > 0
                  ? `${unreadNotificationCount} unread update${unreadNotificationCount > 1 ? "s" : ""}`
                  : "All caught up"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="rounded-full p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/70 px-5 py-2.5">
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-0.5 text-xs">
            {(
              [
                ["all", "All"],
                ["unread", `Unread (${unreadNotificationCount})`],
                ["reminders", "Reminders"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  tab === id
                    ? "bg-[#0c1939] text-white"
                    : "text-stone-600 hover:text-stone-950"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#0c1939] hover:bg-stone-200/70"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
            {hasClearableRead && (
              <button
                type="button"
                onClick={() => clearReadNotifications()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-stone-500 hover:bg-stone-200/70 hover:text-rose-700"
              >
                <Trash2 className="h-3 w-3" />
                Clear read
              </button>
            )}
          </div>
        </div>

        {/* Notification List */}
        <div className="flex-1 divide-y divide-stone-100 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
                <Bell className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-stone-700">
                {tab === "unread"
                  ? "No unread notifications"
                  : tab === "reminders"
                    ? "No upcoming return reminders"
                    : "No notifications yet"}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Updates for projects, approvals, schedule changes, and return
                checks will appear here in real time.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const meta = getNotificationMeta(item.type);
              const Icon = meta.icon;
              const isOverdueReminder =
                item.type === "due_reminder" &&
                item.title.includes("Overdue");

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={`flex w-full items-start gap-3 px-5 py-3.5 text-left transition hover:bg-stone-50 ${
                    !item.is_read ? "bg-[#0c1939]/[0.03]" : "bg-white"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isOverdueReminder
                        ? "bg-rose-100 text-rose-700"
                        : meta.bg
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-xs leading-snug ${
                          !item.is_read
                            ? "font-bold text-stone-950"
                            : "font-semibold text-stone-700"
                        }`}
                      >
                        {item.title}
                      </span>
                      {!item.is_read && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#0c1939]" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
                      {item.message}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[10px] font-medium text-stone-400">
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-semibold ${
                          isOverdueReminder
                            ? "bg-rose-50 text-rose-700"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {isOverdueReminder ? "Overdue" : meta.label}
                      </span>
                      <span>
                        {item.is_reminder
                          ? "Active Reminder"
                          : formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
