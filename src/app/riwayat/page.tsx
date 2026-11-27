"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Filter,
  Search,
  User as UserIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import type { LoanStatus } from "@/types/inventory";
import { ConditionBadge, LoanStatusBadge } from "@/components/StatusBadges";
import { formatDate, formatDateTime } from "@/lib/format";

export default function HistoryLogPage() {
  const { equipment, loans } = useInventory();

  const [search, setSearch] = useState("");
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<"All" | LoanStatus>(
    "All"
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans
      .filter((log) => {
        if (
          selectedEquipmentId !== "all" &&
          log.equipment_id !== selectedEquipmentId
        ) {
          return false;
        }
        if (selectedStatus !== "All" && log.status !== selectedStatus) {
          return false;
        }
        if (!q) return true;
        return (
          log.equipment_name.toLowerCase().includes(q) ||
          log.project_title.toLowerCase().includes(q) ||
          log.equipment_asset_number.toLowerCase().includes(q) ||
          log.equipment_serial.toLowerCase().includes(q) ||
          log.used_by_name.toLowerCase().includes(q) ||
          log.requested_by_name.toLowerCase().includes(q) ||
          log.requester_department.toLowerCase().includes(q) ||
          log.project_notes.toLowerCase().includes(q) ||
          (log.return_notes?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }, [loans, search, selectedEquipmentId, selectedStatus]);

  return (
    <AppShell>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
          Usage History
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Track every project, who used each piece of gear, checkout dates, and return condition logs.
        </p>
      </div>

      {/* Filters */}
      <div className="mt-5 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              id="history-search-input"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project, user, equipment, asset #..."
              className="w-full rounded-2xl border border-stone-200/90 bg-white py-3 pl-10 pr-9 text-sm text-stone-900 shadow-2xs outline-none focus:border-[#0c1939]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="relative">
            <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <select
              id="history-equipment-select"
              value={selectedEquipmentId}
              onChange={(e) => setSelectedEquipmentId(e.target.value)}
              className="w-full appearance-none rounded-2xl border border-stone-200/90 bg-white py-3 pl-10 pr-4 text-sm font-medium text-stone-800 shadow-2xs outline-none focus:border-[#0c1939]"
            >
              <option value="all">All Equipment ({equipment.length})</option>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name}
                  {eq.asset_number ? ` (${eq.asset_number})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                "All",
                "Pending Approval",
                "Approved",
                "Return Requested",
                "Returned",
                "Rejected",
              ] as const
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setSelectedStatus(status)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  selectedStatus === status
                    ? "bg-[#0c1939] text-white"
                    : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <span className="shrink-0 text-xs font-medium text-stone-500">
            {filteredLogs.length} {filteredLogs.length === 1 ? "log" : "logs"}
          </span>
        </div>
      </div>

      {/* Audit Log Timeline */}
      {filteredLogs.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-stone-700">
            No history records match your current filters.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {filteredLogs.map((log) => (
            <article
              key={log.id}
              className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-start gap-3.5">
                <img
                  src={log.equipment_image}
                  alt={log.equipment_name}
                  className="h-14 w-16 shrink-0 rounded-xl border border-stone-200/70 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      {log.project_title && (
                        <div className="text-[11px] font-bold uppercase tracking-wide text-[#0c1939]">
                          {log.project_title}
                        </div>
                      )}
                      <h2 className="text-sm font-bold text-stone-950 sm:text-base">
                        {log.equipment_name}
                      </h2>
                      <div className="font-mono text-xs text-stone-500">
                        Asset #: {log.equipment_asset_number || "—"} · SN:{" "}
                        {log.equipment_serial || "—"} · {log.equipment_category}
                      </div>
                    </div>
                    <LoanStatusBadge status={log.status} />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                      <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                      Used by: {log.used_by_name}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <Calendar className="h-3.5 w-3.5 text-stone-400" />
                      {formatDate(log.start_date)} —{" "}
                      {formatDate(log.end_date)}
                    </span>
                  </div>
                  {log.used_by_name !== log.requested_by_name && (
                    <div className="mt-0.5 text-[11px] text-stone-400">
                      Requested by {log.requested_by_name} (
                      {log.requester_department})
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
                <span className="font-semibold text-stone-900">
                  Project / Purpose:
                </span>{" "}
                {log.project_notes}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                <span>Submitted: {formatDateTime(log.created_at)}</span>
                {log.reviewed_by_name && (
                  <span>Reviewed by: {log.reviewed_by_name}</span>
                )}
              </div>

              {log.status === "Returned" && (
                <div className="mt-2.5 flex flex-wrap items-start justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-950">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <div className="font-semibold">
                        Returned on {formatDateTime(log.returned_at)}
                      </div>
                      {log.return_notes && (
                        <p className="mt-0.5 text-emerald-900/80">
                          {log.return_notes}
                        </p>
                      )}
                    </div>
                  </div>
                  {log.return_condition && (
                    <ConditionBadge condition={log.return_condition} />
                  )}
                </div>
              )}

              {log.status === "Rejected" && log.rejection_reason && (
                <div className="mt-2.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3.5 py-2 text-xs text-rose-800">
                  <strong>Rejection Reason:</strong> {log.rejection_reason}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
