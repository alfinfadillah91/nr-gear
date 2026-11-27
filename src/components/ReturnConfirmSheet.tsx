"use client";

import React, { useState } from "react";
import { CheckCircle2, Wrench, X } from "lucide-react";
import type { EquipmentCondition, LoanRecord } from "@/types/inventory";
import { EQUIPMENT_CONDITIONS } from "@/types/inventory";
import { useInventory } from "@/context/InventoryContext";

export function ReturnConfirmSheet({
  loan,
  onClose,
}: {
  loan: LoanRecord | null;
  onClose: () => void;
}) {
  if (!loan) return null;
  return <ReturnConfirmForm key={loan.id} loan={loan} onClose={onClose} />;
}

function ReturnConfirmForm({
  loan,
  onClose,
}: {
  loan: LoanRecord;
  onClose: () => void;
}) {
  const { confirmReturn } = useInventory();
  const [condition, setCondition] = useState<EquipmentCondition>("Good");
  const [returnNotes, setReturnNotes] = useState("");
  const [markMaintenance, setMarkMaintenance] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConditionSelect = (next: EquipmentCondition) => {
    setCondition(next);
    setMarkMaintenance(next !== "Good");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await confirmReturn({
      loan_id: loan.id,
      condition,
      return_notes: returnNotes,
      mark_maintenance: markMaintenance,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Failed to confirm return.");
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-stone-200 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6 safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-stone-900">
              Confirm Equipment Return
            </h2>
            <p className="text-xs text-stone-500">
              Inspect accessories & physical condition before returning to storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
          <img
            src={loan.equipment_image}
            alt={loan.equipment_name}
            className="h-14 w-16 shrink-0 rounded-xl border border-stone-200/70 object-cover"
          />
          <div className="min-w-0 flex-1">
            {loan.project_title && (
              <div className="truncate text-[11px] font-bold text-[#0c1939]">
                Project: {loan.project_title}
              </div>
            )}
            <div className="truncate text-sm font-bold text-stone-900">
              {loan.equipment_name}
            </div>
            <div className="font-mono text-[11px] text-stone-500">
              Asset #: {loan.equipment_asset_number || "—"} · SN:{" "}
              {loan.equipment_serial || "—"}
            </div>
            <div className="mt-0.5 text-xs text-stone-600">
              Used by:{" "}
              <span className="font-semibold text-stone-900">
                {loan.used_by_name}
              </span>
            </div>
          </div>
        </div>

        {loan.return_request_notes && (
          <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
            <span className="font-semibold">User Return Note:</span>{" "}
            {loan.return_request_notes}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-2 block text-xs font-semibold text-stone-700">
              Returned Condition
            </label>
            <div className="grid grid-cols-3 gap-2">
              {EQUIPMENT_CONDITIONS.map((opt) => {
                const selected = condition === opt;
                const activeCls =
                  opt === "Good"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : opt === "Needs Repair"
                      ? "border-orange-500 bg-orange-50 text-orange-800"
                      : "border-rose-600 bg-rose-50 text-rose-800";

                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleConditionSelect(opt)}
                    className={`rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition active:scale-95 ${
                      selected
                        ? activeCls
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="return-notes-input"
              className="mb-1.5 block text-xs font-semibold text-stone-700"
            >
              Condition Notes (Optional)
            </label>
            <textarea
              id="return-notes-input"
              rows={3}
              placeholder="e.g. Clean lens glass, 2 batteries included, lens cap intact..."
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              className="w-full resize-none rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
            <input
              type="checkbox"
              checked={markMaintenance}
              onChange={(e) => setMarkMaintenance(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-stone-300 accent-rose-600"
            />
            <div className="text-xs leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                <Wrench className="h-3.5 w-3.5 text-rose-600" />
                Set status to Maintenance
              </div>
              <p className="text-stone-500">
                If unchecked, the item automatically returns to{" "}
                <strong className="text-emerald-700">Available</strong>.
              </p>
            </div>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-200 bg-white py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              id="confirm-return-submit-btn"
              type="submit"
              disabled={submitting}
              className="flex flex-[1.7] items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              {submitting ? "Processing..." : "Confirm Return"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
