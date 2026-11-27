"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  History,
  MapPin,
  Package,
  ShieldCheck,
  User as UserIcon,
  X,
} from "lucide-react";
import type {
  EquipmentCondition,
  EquipmentItem,
  EquipmentStatus,
} from "@/types/inventory";
import { EQUIPMENT_CONDITIONS, EQUIPMENT_STATUSES } from "@/types/inventory";
import { useInventory } from "@/context/InventoryContext";
import { formatDate } from "@/lib/format";
import {
  ConditionBadge,
  EquipmentStatusBadge,
  LoanStatusBadge,
} from "./StatusBadges";

export function EquipmentDetailSheet({
  item,
  onClose,
  onBorrow,
  onEdit,
}: {
  item: EquipmentItem | null;
  onClose: () => void;
  onBorrow: (item: EquipmentItem) => void;
  onEdit?: (item: EquipmentItem) => void;
}) {
  const { user, loans, updateEquipmentMeta } = useInventory();
  const [savingMeta, setSavingMeta] = useState(false);

  const itemHistory = useMemo(() => {
    if (!item) return [];
    return loans
      .filter((l) => l.equipment_id === item.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }, [item, loans]);

  if (!item) return null;

  const isAdmin = user?.role === "admin";

  const handleQuickStatus = async (status: EquipmentStatus) => {
    if (status === "In Use") return;
    setSavingMeta(true);
    await updateEquipmentMeta(item.id, { status });
    setSavingMeta(false);
  };

  const handleQuickCondition = async (condition: EquipmentCondition) => {
    setSavingMeta(true);
    await updateEquipmentMeta(item.id, { condition });
    setSavingMeta(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-stone-200 bg-white shadow-2xl sm:rounded-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-52 w-full shrink-0 bg-[#F2F2EF]">
          <img
            src={item.image_url}
            alt={item.name}
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow-sm backdrop-blur-xs transition hover:bg-white"
            aria-label="Close details"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="absolute bottom-3 left-3.5 flex flex-wrap items-center gap-2">
            <EquipmentStatusBadge
              status={item.status}
              usedByName={item.current_user_name}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                {item.category}
              </span>
              <h2 className="mt-0.5 text-xl font-bold tracking-tight text-stone-900">
                {item.name}
              </h2>
            </div>
            <ConditionBadge condition={item.condition} />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-stone-200/80 bg-stone-50 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
                <Package className="h-3.5 w-3.5" />
                Assets Number
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-stone-900">
                {item.asset_number || "—"}
              </div>
            </div>
            <div className="rounded-xl border border-stone-200/80 bg-stone-50 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
                <Package className="h-3.5 w-3.5" />
                Serial Number
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-stone-900">
                {item.serial_number || "—"}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-stone-200/80 bg-stone-50 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
                <MapPin className="h-3.5 w-3.5" />
                Location
              </div>
              <div className="mt-0.5 text-xs font-semibold text-stone-900">
                {item.storage_location || "Not set"}
              </div>
            </div>
          </div>

          {item.notes && (
            <p className="mt-3 rounded-xl border border-stone-200/70 bg-stone-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600">
              {item.notes}
            </p>
          )}

          {/* Admin Quick Controls */}
          {isAdmin && (
            <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50/90 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-800">
                  <ShieldCheck className="h-4 w-4 text-amber-600" />
                  Admin Quick Controls
                </div>
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(item);
                    }}
                    className="rounded-lg bg-[#0c1939] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#142654]"
                  >
                    Edit Details &amp; Photo
                  </button>
                )}
              </div>

              <div className="mt-3 space-y-2.5">
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-stone-500">
                    Asset Condition
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {EQUIPMENT_CONDITIONS.map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        disabled={savingMeta}
                        onClick={() => handleQuickCondition(cond)}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                          item.condition === cond
                            ? "border-[#0c1939] bg-[#0c1939] text-white"
                            : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                        }`}
                      >
                        {cond}
                      </button>
                    ))}
                  </div>
                </div>

                {item.status !== "In Use" && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-stone-500">
                      Availability Status
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {EQUIPMENT_STATUSES.filter((s) => s !== "In Use").map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={savingMeta}
                            onClick={() => handleQuickStatus(st)}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                              item.status === st
                                ? st === "Available"
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-rose-600 bg-rose-600 text-white"
                                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                            }`}
                          >
                            {st}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Equipment-Specific Usage History */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                <History className="h-3.5 w-3.5" />
                Usage History ({itemHistory.length})
              </h3>
            </div>

            {itemHistory.length === 0 ? (
              <p className="mt-2.5 rounded-xl border border-dashed border-stone-200 py-5 text-center text-xs text-stone-400">
                No usage records for this equipment yet.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2.5">
                {itemHistory.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-stone-200/80 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-bold text-stone-900">
                        <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                        {log.used_by_name}
                      </span>
                      <LoanStatusBadge status={log.status} />
                    </div>
                    {log.used_by_name !== log.requested_by_name && (
                      <div className="mt-0.5 text-[11px] text-stone-400">
                        Requested by {log.requested_by_name}
                      </div>
                    )}
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-stone-500">
                      <Calendar className="h-3 w-3" />
                      {formatDate(log.start_date)} — {formatDate(log.end_date)}
                    </div>
                    <p className="mt-1.5 text-stone-600">{log.project_notes}</p>
                    {log.return_notes && (
                      <div className="mt-2 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11px] text-stone-600">
                        <span className="font-semibold text-stone-800">
                          Returned ({log.return_condition}):
                        </span>{" "}
                        {log.return_notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="border-t border-stone-100 bg-white px-5 py-3.5 safe-bottom">
          {item.status !== "Maintenance" ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onBorrow(item);
              }}
              className="w-full rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99]"
            >
              {item.status === "Available"
                ? "Add to Project Request"
                : "Create Project for Other Dates"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 py-3 text-sm font-semibold text-stone-700"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
