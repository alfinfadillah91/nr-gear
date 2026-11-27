"use client";

import React from "react";
import type {
  EquipmentCondition,
  EquipmentStatus,
  LoanStatus,
} from "@/types/inventory";

export function EquipmentStatusBadge({
  status,
  usedByName,
  compact = false,
}: {
  status: EquipmentStatus;
  usedByName?: string | null;
  compact?: boolean;
}) {
  if (status === "Available") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/95 px-2.5 py-1 text-xs font-semibold text-emerald-700 shadow-xs backdrop-blur-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Available
      </span>
    );
  }

  if (status === "In Use") {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/95 px-2.5 py-1 text-xs font-semibold text-amber-800 shadow-xs backdrop-blur-xs">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
        <span className="truncate">
          In Use
          {!compact && usedByName ? ` · ${usedByName}` : ""}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/95 px-2.5 py-1 text-xs font-semibold text-rose-700 shadow-xs backdrop-blur-xs">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
      Maintenance
    </span>
  );
}

export function ConditionBadge({
  condition,
}: {
  condition: EquipmentCondition;
}) {
  const styles: Record<EquipmentCondition, string> = {
    Good: "border-stone-200 bg-stone-100/90 text-stone-700",
    "Needs Repair": "border-orange-200 bg-orange-50 text-orange-700",
    "Need Replacement": "border-rose-200 bg-rose-50 text-rose-700",
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight ${styles[condition]}`}
    >
      {condition}
    </span>
  );
}

export function LoanStatusBadge({ status }: { status: LoanStatus }) {
  const map: Record<LoanStatus, { cls: string; dot: string; label: string }> = {
    "Pending Approval": {
      cls: "border-amber-200 bg-amber-50 text-amber-800",
      dot: "bg-amber-500",
      label: "Pending Approval",
    },
    Approved: {
      cls: "border-[#0c1939]/25 bg-[#0c1939]/10 text-[#0c1939]",
      dot: "bg-[#0c1939]",
      label: "Approved · In Use",
    },
    "Return Requested": {
      cls: "border-sky-200 bg-sky-50 text-sky-800",
      dot: "bg-sky-500",
      label: "Return Pending Check",
    },
    Rejected: {
      cls: "border-rose-200 bg-rose-50 text-rose-700",
      dot: "bg-rose-500",
      label: "Rejected",
    },
    Returned: {
      cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      dot: "bg-emerald-500",
      label: "Returned",
    },
  };

  const entry = map[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${entry.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${entry.dot}`} />
      {entry.label}
    </span>
  );
}
