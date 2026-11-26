"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  User as UserIcon,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import { LoanStatusBadge } from "@/components/StatusBadges";
import { formatDate, formatDateTime, isOverdue } from "@/lib/format";
import type { LoanStatus } from "@/types/inventory";

export default function MyRequestsPage() {
  const { user, loans } = useInventory();
  const [filter, setFilter] = useState<"All" | LoanStatus>("All");

  const myRequests = useMemo(() => {
    if (!user) return [];
    return loans
      .filter((l) => l.user_id === user.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }, [loans, user]);

  const filtered = useMemo(() => {
    if (filter === "All") return myRequests;
    return myRequests.filter((l) => l.status === filter);
  }, [myRequests, filter]);

  const counts = useMemo(
    () => ({
      pending: myRequests.filter((l) => l.status === "Pending Approval").length,
      active: myRequests.filter((l) => l.status === "Approved").length,
      returned: myRequests.filter((l) => l.status === "Returned").length,
    }),
    [myRequests]
  );

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
            My Requests
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Track pending approvals and equipment currently in use for your projects.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#142654] sm:text-sm"
        >
          <Camera className="h-4 w-4" />
          Request More Gear
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
            <Clock className="h-3.5 w-3.5" />
            Pending
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.pending}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0c1939]">
            <Camera className="h-3.5 w-3.5" />
            In Use
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.active}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Returned
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.returned}
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            "All",
            "Pending Approval",
            "Approved",
            "Returned",
            "Rejected",
          ] as const
        ).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              filter === tab
                ? "bg-[#0c1939] text-white"
                : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Requests List */}
      {filtered.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-stone-700">
            No requests found in this category.
          </p>
          <Link
            href="/"
            className="mt-3 inline-flex rounded-xl bg-[#0c1939] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142654]"
          >
            Browse Equipment Catalog
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {filtered.map((loan) => {
            const late = loan.status === "Approved" && isOverdue(loan.end_date);
            return (
              <div
                key={loan.id}
                className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start gap-3.5">
                  <img
                    src={loan.equipment_image}
                    alt={loan.equipment_name}
                    className="h-16 w-20 shrink-0 rounded-xl border border-stone-200/70 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="truncate text-sm font-bold text-stone-950 sm:text-base">
                        {loan.equipment_name}
                      </h2>
                      <LoanStatusBadge status={loan.status} />
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-stone-500">
                      Asset #: {loan.equipment_asset_number || "—"} · SN:{" "}
                      {loan.equipment_serial || "—"} · {loan.equipment_category}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                        <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                        Used by: {loan.used_by_name}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Calendar className="h-3.5 w-3.5 text-stone-400" />
                        {formatDate(loan.start_date)} —{" "}
                        {formatDate(loan.end_date)}
                      </span>
                      {late && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Overdue return
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-start gap-2 rounded-xl bg-stone-50 px-3 py-2.5 text-xs text-stone-700">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                  <span>{loan.project_notes}</span>
                </div>

                {loan.status === "Rejected" && loan.rejection_reason && (
                  <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    <strong>Rejection Reason:</strong> {loan.rejection_reason}
                  </div>
                )}

                {loan.status === "Returned" && (
                  <div className="mt-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                    <strong>Returned</strong> on{" "}
                    {formatDateTime(loan.returned_at)} · Condition:{" "}
                    <strong>{loan.return_condition}</strong>
                    {loan.return_notes ? ` — "${loan.return_notes}"` : ""}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
