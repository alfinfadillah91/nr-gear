"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  ClipboardCheck,
  History,
  KeyRound,
  LogOut,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
  Wrench,
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  ArrowLeftRight,
} from "lucide-react";
import { useInventory } from "@/context/InventoryContext";
import { DEMO_ACCOUNTS } from "@/lib/demo-data";
import { InstallPwaModal } from "./PwaManager";
import { ChangePasswordSheet } from "./ChangePasswordSheet";
import {
  NotificationBellButton,
  NotificationDrawer,
} from "./NotificationDrawer";

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    loading,
    mode,
    loans,
    toasts,
    dismissToast,
    signOut,
    switchDemoAccount,
    resetDemoData,
  } = useInventory();
  const pathname = usePathname();
  const router = useRouter();
  const [installOpen, setInstallOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [passwordSheetOpen, setPasswordSheetOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  const pendingCount = useMemo(
    () =>
      loans.filter(
        (l) => l.status === "Pending Approval" || l.status === "Return Requested"
      ).length,
    [loans]
  );

  const myActiveCount = useMemo(
    () =>
      loans.filter(
        (l) =>
          l.user_id === user?.id &&
          (l.status === "Pending Approval" ||
            l.status === "Approved" ||
            l.status === "Return Requested")
      ).length,
    [loans, user?.id]
  );

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F7F7F5]">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/icons/icon-192.png"
            alt="NR Gear"
            className="h-12 w-12 rounded-2xl shadow-sm"
          />
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-200">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-[#0c1939]" />
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "admin";

  const navItems = [
    {
      href: "/",
      label: "Catalog",
      mobileLabel: "Catalog",
      icon: Camera,
      badge: 0,
    },
    ...(isAdmin
      ? [
          {
            href: "/admin",
            label: "Approvals",
            mobileLabel: "Approvals",
            icon: ClipboardCheck,
            badge: pendingCount,
          },
        ]
      : []),
    {
      href: "/pemakaian",
      label: "My Projects",
      mobileLabel: "Projects",
      icon: PackageCheck,
      badge: myActiveCount,
      desktopOnly: isAdmin,
    },
    {
      href: "/riwayat",
      label: "Usage History",
      mobileLabel: "History",
      icon: History,
      badge: 0,
    },
    ...(isAdmin
      ? [
          {
            href: "/assets",
            label: "Manage Assets",
            mobileLabel: "Assets",
            icon: Wrench,
            badge: 0,
          },
        ]
      : []),
  ];

  const handleLogout = async () => {
    setAccountSheetOpen(false);
    await signOut();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-dvh bg-[#F7F7F5] text-[#141413]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-stone-200/90 bg-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="NR Gear"
              className="h-9 w-9 shrink-0 rounded-xl shadow-xs"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-stone-900">
                NR Gear
              </div>
              <div className="truncate text-[11px] font-medium text-stone-500">
                Studio Equipment Hub
              </div>
            </div>
          </div>
          <NotificationBellButton onClick={() => setNotifOpen(true)} />
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                id={`nav-desktop-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#0c1939] text-white shadow-xs"
                    : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      active
                        ? "bg-amber-400 text-stone-950"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Demo Mode Quick Role Switcher */}
        {mode === "demo" && (
          <div className="mx-3 mb-3 rounded-xl border border-stone-200 bg-stone-50/90 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Demo Mode · Switch Role
              </span>
              <button
                type="button"
                onClick={resetDemoData}
                title="Reset demo data"
                className="rounded-md p-1 text-stone-400 transition hover:bg-stone-200/70 hover:text-stone-700"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {DEMO_ACCOUNTS.filter(
                (a) =>
                  a.email === "adrian_sutomo@rgei.com" ||
                  a.email === "alfin_fadillah@rgei.com"
              ).map((acc) => {
                const selected = user.email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => switchDemoAccount(acc.email)}
                    className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? "bg-[#0c1939] text-white"
                        : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    {acc.role === "admin" ? "Admin" : "Staff User"}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-stone-100 p-3">
          <div className="mb-2 space-y-1.5">
            <button
              type="button"
              onClick={() => setPasswordSheetOpen(true)}
              className="flex w-full items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              <KeyRound className="h-3.5 w-3.5 text-stone-500" />
              Change Password
            </button>
            <button
              type="button"
              onClick={() => setInstallOpen(true)}
              className="flex w-full items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              <Smartphone className="h-3.5 w-3.5 text-stone-500" />
              Install PWA (iOS / Android)
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0c1939] text-xs font-bold text-white">
                {user.avatar_initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-stone-900">
                  {user.full_name}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-stone-500">
                  {isAdmin ? (
                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700">
                      <ShieldCheck className="h-3 w-3" /> Admin
                    </span>
                  ) : (
                    <span>User · {user.department}</span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-200/70 hover:text-stone-800"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#F7F7F5]/90 backdrop-blur-md safe-top md:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Link href="/" className="flex items-center gap-2.5">
              <img
                src="/icons/icon-192.png"
                alt="NR Gear"
                className="h-8 w-8 rounded-lg shadow-xs"
              />
              <div>
                <div className="text-sm font-bold leading-tight tracking-tight text-stone-900">
                  NR Gear
                </div>
                <div className="text-[10px] font-medium text-stone-500">
                  {isAdmin ? "Admin Mode · Manager" : user.department}
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-1.5">
              {mode === "demo" && (
                <button
                  type="button"
                  onClick={() =>
                    switchDemoAccount(
                      isAdmin
                        ? "adrian_sutomo@rgei.com"
                        : "alfin_fadillah@rgei.com"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 shadow-2xs active:scale-95"
                >
                  <ArrowLeftRight className="h-3 w-3 text-stone-500" />
                  {isAdmin ? "To User" : "To Admin"}
                </button>
              )}
              <NotificationBellButton onClick={() => setNotifOpen(true)} />
              <button
                type="button"
                onClick={() => setInstallOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-700 shadow-2xs active:scale-95"
                aria-label="PWA install guide"
              >
                <Smartphone className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-4 md:px-8 md:pb-10 md:pt-7">
          {children}
        </main>
      </div>

      {/* Mobile One-Handed Bottom Tab Navigation */}
      <nav
        aria-label="Mobile Main Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#0c1939] safe-bottom md:hidden"
      >
        <div
          className={`mx-auto grid max-w-lg gap-1 px-2 pt-1.5 ${
            isAdmin ? "grid-cols-5" : "grid-cols-4"
          }`}
        >
          {navItems
            .filter((item) => !item.desktopOnly)
            .map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                    active
                      ? "bg-white/15 text-white"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  <div className="relative">
                    <Icon
                      className={`h-5 w-5 ${active ? "stroke-[2.3]" : "stroke-[1.9]"}`}
                    />
                    {item.badge > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span>{item.mobileLabel}</span>
                </Link>
              );
            })}

          <button
            type="button"
            onClick={() => setAccountSheetOpen(true)}
            className="flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold text-white/70 transition hover:text-white active:scale-95"
          >
            <UserIcon className="h-5 w-5 stroke-[1.9]" />
            <span>Account</span>
          </button>
        </div>
      </nav>

      {/* Mobile Account Bottom Sheet */}
      {accountSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/40 backdrop-blur-[2px] md:hidden animate-fade-in"
          onClick={() => setAccountSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 shadow-2xl safe-bottom animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-stone-200" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0c1939] text-sm font-bold text-white">
                  {user.avatar_initials}
                </div>
                <div>
                  <div className="text-base font-bold text-stone-900">
                    {user.full_name}
                  </div>
                  <div className="text-xs text-stone-500">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAccountSheetOpen(false)}
                className="rounded-full p-2 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs">
              <span className="text-stone-500">Access Role</span>
              <span className="font-bold text-stone-900">
                {isAdmin
                  ? "Admin (Equipment Manager)"
                  : `User (${user.department})`}
              </span>
            </div>

            {isAdmin && (
              <Link
                href="/pemakaian"
                onClick={() => setAccountSheetOpen(false)}
                className="mt-3 flex w-full items-center justify-between rounded-xl border border-stone-200 px-4 py-3 text-sm font-semibold text-stone-800"
              >
                <span className="flex items-center gap-2.5">
                  <PackageCheck className="h-4 w-4 text-stone-500" />
                  View My Requests
                </span>
                {myActiveCount > 0 && (
                  <span className="rounded-full bg-[#0c1939] px-2 py-0.5 text-xs text-white">
                    {myActiveCount}
                  </span>
                )}
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                setAccountSheetOpen(false);
                setPasswordSheetOpen(true);
              }}
              className="mt-3 flex w-full items-center justify-between rounded-xl border border-stone-200 px-4 py-3 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
            >
              <span className="flex items-center gap-2.5">
                <KeyRound className="h-4 w-4 text-stone-500" />
                Change Password
              </span>
            </button>

            {mode === "demo" && (
              <div className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <div className="text-xs font-bold text-stone-600">
                  Demo Mode · Switch Account ({DEMO_ACCOUNTS.length})
                </div>
                <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        switchDemoAccount(acc.email);
                        setAccountSheetOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                        user.email === acc.email
                          ? "bg-[#0c1939] text-white"
                          : "border border-stone-200 bg-white text-stone-700"
                      }`}
                    >
                      <span>{acc.full_name}</span>
                      <span className="opacity-80">
                        {acc.role === "admin" ? "Admin" : "User"}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetDemoData();
                    setAccountSheetOpen(false);
                  }}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-xs font-semibold text-stone-600"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reset Demo Data
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 transition active:scale-[0.99]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out of NR Gear
            </button>
          </div>
        </div>
      )}

      <ChangePasswordSheet
        open={passwordSheetOpen}
        onClose={() => setPasswordSheetOpen(false)}
      />

      <InstallPwaModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
      />

      <NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
      />

      {/* Floating Toast Stack */}
      <div className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-2xl border border-[#0c1939]/20 bg-[#0c1939] px-4 py-3 text-sm font-medium text-white shadow-xl animate-sheet-up"
          >
            {toast.tone === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            {toast.tone === "error" && (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            {toast.tone === "info" && (
              <Info className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span className="flex-1 text-xs leading-snug sm:text-sm">
              {toast.text}
            </span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded-md p-1 text-white/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
