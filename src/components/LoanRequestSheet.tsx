"use client";

import React, { useState } from "react";
import { Calendar, FileText, Send, User as UserIcon, X } from "lucide-react";
import type { EquipmentItem } from "@/types/inventory";
import { useInventory } from "@/context/InventoryContext";
import { addDaysInputValue, getTodayInputValue } from "@/lib/format";
import { SUGGESTED_CREW_NAMES } from "@/lib/demo-data";
import { ConditionBadge } from "./StatusBadges";

export function LoanRequestSheet({
  item,
  onClose,
}: {
  item: EquipmentItem | null;
  onClose: () => void;
}) {
  if (!item) return null;
  return <LoanRequestForm key={item.id} item={item} onClose={onClose} />;
}

function LoanRequestForm({
  item,
  onClose,
}: {
  item: EquipmentItem;
  onClose: () => void;
}) {
  const { user, requestLoan } = useInventory();
  const [usedByName, setUsedByName] = useState(user?.full_name ?? "");
  const [startDate, setStartDate] = useState(getTodayInputValue);
  const [endDate, setEndDate] = useState(() => addDaysInputValue(2));
  const [projectNotes, setProjectNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await requestLoan({
      equipment_id: item.id,
      used_by_name: usedByName,
      start_date: startDate,
      end_date: endDate,
      project_notes: projectNotes,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Failed to submit request.");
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
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-stone-200 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6 safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-stone-900">
              Request Equipment
            </h2>
            <p className="text-xs text-stone-500">
              Your request will be sent to an Admin for approval.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close request form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Selected Equipment Preview */}
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
          <img
            src={item.image_url}
            alt={item.name}
            className="h-14 w-16 shrink-0 rounded-xl border border-stone-200/70 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-stone-900">
              {item.name}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] text-stone-500">
                Asset #: {item.asset_number || "—"} · SN: {item.serial_number || "—"}
              </span>
              <ConditionBadge condition={item.condition} />
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="loan-used-by"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
            >
              <UserIcon className="h-3.5 w-3.5 text-stone-400" />
              Used By
            </label>
            <input
              id="loan-used-by"
              type="text"
              list="crew-suggestions"
              required
              placeholder="Staff / camera operator / photographer name..."
              value={usedByName}
              onChange={(e) => setUsedByName(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
            />
            <datalist id="crew-suggestions">
              {SUGGESTED_CREW_NAMES.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <p className="mt-1 text-[11px] text-stone-400">
              Enter your own name or the crew member who will operate this gear.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="loan-start-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
              >
                <Calendar className="h-3.5 w-3.5 text-stone-400" />
                Start Date
              </label>
              <input
                id="loan-start-date"
                type="date"
                required
                value={startDate}
                min={getTodayInputValue()}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate < val) setEndDate(val);
                }}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm font-medium text-stone-900 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
              />
            </div>

            <div>
              <label
                htmlFor="loan-end-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
              >
                <Calendar className="h-3.5 w-3.5 text-stone-400" />
                Return Date
              </label>
              <input
                id="loan-end-date"
                type="date"
                required
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm font-medium text-stone-900 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="loan-project-notes"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
            >
              <FileText className="h-3.5 w-3.5 text-stone-400" />
              Project / Purpose Notes
            </label>
            <textarea
              id="loan-project-notes"
              rows={3}
              required
              placeholder="e.g. Product launch event coverage at Hall A, 2-day shoot..."
              value={projectNotes}
              onChange={(e) => setProjectNotes(e.target.value)}
              className="w-full resize-none rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-200 bg-white py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 active:scale-[0.99]"
            >
              Cancel
            </button>
            <button
              id="submit-loan-request-btn"
              type="submit"
              disabled={submitting}
              className="flex flex-[1.6] items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
