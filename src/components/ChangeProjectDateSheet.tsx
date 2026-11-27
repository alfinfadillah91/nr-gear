"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Ban,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useInventory } from "@/context/InventoryContext";
import {
  checkEquipmentAvailabilityForDates,
  type EquipmentAvailabilityResult,
  type ProjectGroup,
} from "@/lib/availability";
import {
  EQUIPMENT_CATEGORIES,
  type EquipmentCategory,
  type EquipmentItem,
} from "@/types/inventory";
import { formatDate } from "@/lib/format";

interface ChangeProjectDateSheetProps {
  project: ProjectGroup | null;
  onClose: () => void;
}

export function ChangeProjectDateSheet({
  project,
  onClose,
}: ChangeProjectDateSheetProps) {
  if (!project || !project.project_id) return null;

  return (
    <ChangeProjectDateSheetInner
      key={project.project_id}
      project={project}
      onClose={onClose}
    />
  );
}

function ChangeProjectDateSheetInner({
  project,
  onClose,
}: {
  project: ProjectGroup;
  onClose: () => void;
}) {
  const { equipment, loans, changeProjectDates } = useInventory();

  const activeProjectLoans = useMemo(
    () =>
      project.loans.filter(
        (l) => l.status === "Pending Approval" || l.status === "Approved"
      ),
    [project.loans]
  );

  const originalEqIds = useMemo(
    () => Array.from(new Set(activeProjectLoans.map((l) => l.equipment_id))),
    [activeProjectLoans]
  );

  const [startDate, setStartDate] = useState(project.start_date);
  const [endDate, setEndDate] = useState(project.end_date);
  const [reason, setReason] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(originalEqIds);
  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<"All" | EquipmentCategory>("All");
  const [availOnly, setAvailOnly] = useState(false);
  const [pickerLimit, setPickerLimit] = useState(20);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dateInvalid = !startDate || !endDate || endDate < startDate;

  const equipmentMap = useMemo(() => {
    const map = new Map<string, EquipmentItem>();
    for (const item of equipment) map.set(item.id, item);
    return map;
  }, [equipment]);

  // Evaluate availability for EVERY equipment item on the newly selected dates,
  // excluding THIS project's own loans, while blocking any OTHER user's
  // Pending Approval, Approved, or Return Requested bookings + Maintenance.
  const availabilityMap = useMemo(() => {
    const map = new Map<string, EquipmentAvailabilityResult>();
    for (const item of equipment) {
      if (dateInvalid) {
        map.set(item.id, { available: false, reason: "Invalid date range" });
      } else {
        map.set(
          item.id,
          checkEquipmentAvailabilityForDates(
            item,
            loans,
            startDate,
            endDate,
            { excludeProjectId: project.project_id ?? undefined }
          )
        );
      }
    }
    return map;
  }, [equipment, loans, startDate, endDate, dateInvalid, project.project_id]);

  // Always enforce that conflicted/unavailable items cannot remain selected
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => availabilityMap.get(id)?.available),
    [selectedIds, availabilityMap]
  );

  const originalItemsEvaluated = useMemo(() => {
    return originalEqIds
      .map((id) => {
        const item = equipmentMap.get(id);
        if (!item) return null;
        return {
          item,
          avail: availabilityMap.get(id) ?? { available: false, reason: "Unavailable" },
        };
      })
      .filter(
        (
          row
        ): row is { item: EquipmentItem; avail: EquipmentAvailabilityResult } =>
          row !== null
      );
  }, [originalEqIds, equipmentMap, availabilityMap]);

  const conflictedOriginalCount = useMemo(
    () => originalItemsEvaluated.filter((r) => !r.avail.available).length,
    [originalItemsEvaluated]
  );

  const addedReplacementIds = useMemo(() => {
    const origSet = new Set(originalEqIds);
    return validSelectedIds.filter((id) => !origSet.has(id));
  }, [validSelectedIds, originalEqIds]);

  const otherCatalogEvaluated = useMemo(() => {
    const origSet = new Set(originalEqIds);
    const q = search.trim().toLowerCase();
    return equipment
      .filter((item) => {
        if (origSet.has(item.id)) return false;
        if (catFilter !== "All" && item.category !== catFilter) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.asset_number.toLowerCase().includes(q) ||
          item.serial_number.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.storage_location.toLowerCase().includes(q)
        );
      })
      .map((item) => ({
        item,
        avail: availabilityMap.get(item.id) ?? {
          available: false,
          reason: "Unavailable",
        },
      }))
      .filter((r) => !availOnly || r.avail.available);
  }, [equipment, originalEqIds, search, catFilter, availOnly, availabilityMap]);

  const toggleItem = (eqId: string) => {
    const avail = availabilityMap.get(eqId);
    if (!avail?.available) return; // Hard block: cannot click unavailable items
    setSelectedIds((prev) =>
      prev.includes(eqId) ? prev.filter((id) => id !== eqId) : [...prev, eqId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!project.project_id) return;
    if (dateInvalid) {
      setError("End date must be on or after start date.");
      return;
    }
    if (validSelectedIds.length === 0) {
      setError(
        "Select at least one available equipment item for the new dates, or pick different dates."
      );
      return;
    }

    setSubmitting(true);
    const res = await changeProjectDates({
      project_id: project.project_id,
      start_date: startDate,
      end_date: endDate,
      equipment_ids: validSelectedIds,
      reason,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Failed to submit date change.");
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-stone-200 bg-white shadow-2xl sm:rounded-2xl safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0c1939]">
              <CalendarClock className="h-3.5 w-3.5" />
              Reschedule Project
            </div>
            <h2 className="mt-0.5 truncate text-lg font-bold text-stone-950">
              {project.title}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-stone-500">
              Current schedule: {formatDate(project.start_date)} —{" "}
              {formatDate(project.end_date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            {/* New Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="cd-start"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
                >
                  <Calendar className="h-3.5 w-3.5 text-stone-400" />
                  New Start Date
                </label>
                <input
                  id="cd-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate && nextStart > endDate) {
                      setEndDate(nextStart);
                    }
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#0c1939]"
                />
              </div>

              <div>
                <label
                  htmlFor="cd-end"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
                >
                  <Calendar className="h-3.5 w-3.5 text-stone-400" />
                  New End Date
                </label>
                <input
                  id="cd-end"
                  type="date"
                  required
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#0c1939]"
                />
              </div>
            </div>

            {dateInvalid && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                End date must be on or after start date.
              </div>
            )}

            {/* Reason */}
            <div>
              <label
                htmlFor="cd-reason"
                className="mb-1.5 block text-xs font-semibold text-stone-700"
              >
                Reason for Date Change (Optional)
              </label>
              <input
                id="cd-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Shoot rescheduled due to venue / talent availability..."
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#0c1939]"
              />
            </div>

            {/* Conflict Warning */}
            {conflictedOriginalCount > 0 && !dateInvalid && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <strong>
                    {conflictedOriginalCount}{" "}
                    {conflictedOriginalCount === 1 ? "item is" : "items are"}{" "}
                    unavailable
                  </strong>{" "}
                  on the new dates because another staff member already
                  submitted a request or booked{" "}
                  {conflictedOriginalCount === 1 ? "it" : "them"}. Blocked items{" "}
                  <strong>cannot be selected</strong> and will be removed if you
                  proceed — or you can pick replacement gear below / choose
                  different dates.
                </div>
              </div>
            )}

            {/* Current Project Equipment Availability Checklist */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-800">
                  Project Equipment on New Dates ({originalItemsEvaluated.length})
                </span>
                <span className="text-[11px] text-stone-500">
                  Unavailable items are locked
                </span>
              </div>

              <div className="space-y-2">
                {originalItemsEvaluated.map(({ item, avail }) => {
                  const checked = validSelectedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!avail.available}
                      onClick={() => toggleItem(item.id)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                        !avail.available
                          ? "cursor-not-allowed border-rose-200/80 bg-stone-100/80 opacity-65"
                          : checked
                            ? "border-[#0c1939] bg-[#0c1939]/5 ring-1 ring-[#0c1939]/25"
                            : "border-stone-200 bg-white hover:border-[#0c1939]/50"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                          !avail.available
                            ? "border-rose-300 bg-rose-100 text-rose-600"
                            : checked
                              ? "border-[#0c1939] bg-[#0c1939] text-white"
                              : "border-stone-300 bg-white"
                        }`}
                      >
                        {!avail.available ? (
                          <Ban className="h-3.5 w-3.5" />
                        ) : checked ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : null}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-stone-950">
                            {item.name}
                          </span>
                          {avail.available ? (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Available
                            </span>
                          ) : (
                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              Unavailable · Locked
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-stone-500">
                          {item.category} · Asset #: {item.asset_number || "—"}
                        </div>
                        {!avail.available && avail.reason && (
                          <div className="mt-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700">
                            {avail.reason}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Replacement / Additional Gear Selected Chips */}
            {addedReplacementIds.length > 0 && (
              <div className="rounded-xl border border-[#0c1939]/25 bg-[#0c1939]/5 p-3">
                <div className="text-xs font-bold text-[#0c1939]">
                  Added Replacement / Extra Gear ({addedReplacementIds.length})
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {addedReplacementIds.map((id) => {
                    const eq = equipmentMap.get(id);
                    if (!eq) return null;
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0c1939] px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        <span className="max-w-[180px] truncate">{eq.name}</span>
                        <button
                          type="button"
                          onClick={() => toggleItem(id)}
                          className="ml-0.5 rounded-full hover:opacity-75"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional Add Replacement / More Gear Picker */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-stone-50/50">
              <button
                type="button"
                onClick={() => setShowPicker((p) => !p)}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left text-xs font-semibold text-stone-800 hover:bg-stone-100/70"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4 text-[#0c1939]" />
                  Add Replacement or Extra Equipment for New Dates
                </span>
                {showPicker ? (
                  <ChevronUp className="h-4 w-4 text-stone-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-stone-500" />
                )}
              </button>

              {showPicker && (
                <div className="space-y-2.5 border-t border-stone-200 bg-white p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[160px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPickerLimit(20);
                        }}
                        placeholder="Search replacement gear..."
                        className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-[#0c1939] focus:bg-white"
                      />
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs font-semibold text-stone-700">
                      <input
                        type="checkbox"
                        checked={availOnly}
                        onChange={(e) => {
                          setAvailOnly(e.target.checked);
                          setPickerLimit(20);
                        }}
                        className="accent-[#0c1939]"
                      />
                      Available Only
                    </label>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                    {(["All", ...EQUIPMENT_CATEGORIES] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCatFilter(cat);
                          setPickerLimit(20);
                        }}
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          catFilter === cat
                            ? "bg-[#0c1939] text-white"
                            : "border border-stone-200 bg-white text-stone-600"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                    {otherCatalogEvaluated.slice(0, pickerLimit).map(({ item, avail }) => {
                      const checked = validSelectedIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!avail.available}
                          onClick={() => toggleItem(item.id)}
                          className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                            !avail.available
                              ? "cursor-not-allowed border-stone-200 bg-stone-100/80 opacity-55"
                              : checked
                                ? "border-[#0c1939] bg-[#0c1939]/5 ring-1 ring-[#0c1939]/25"
                                : "border-stone-200 bg-white hover:border-[#0c1939]/50"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                              !avail.available
                                ? "border-rose-300 bg-rose-100 text-rose-600"
                                : checked
                                  ? "border-[#0c1939] bg-[#0c1939] text-white"
                                  : "border-stone-300 bg-white"
                            }`}
                          >
                            {!avail.available ? (
                              <Ban className="h-3 w-3" />
                            ) : checked ? (
                              <Check className="h-3 w-3" />
                            ) : null}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-stone-900">
                              {item.name}
                            </div>
                            <div className="font-mono text-[11px] text-stone-500">
                              {item.category} · Asset #: {item.asset_number || "—"}
                            </div>
                            {!avail.available && avail.reason && (
                              <div className="mt-1 text-[11px] font-medium text-rose-700">
                                {avail.reason}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {pickerLimit < otherCatalogEvaluated.length && (
                      <div className="pt-1 text-center">
                        <button
                          type="button"
                          onClick={() => setPickerLimit((n) => n + 20)}
                          className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-[#0c1939]"
                        >
                          Load More ({otherCatalogEvaluated.length - pickerLimit}{" "}
                          remaining)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
              Submitting a date change will send the updated schedule to Admin
              for approval (previously approved items will re-enter{" "}
              <strong>Pending Approval</strong>).
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="flex gap-2.5 border-t border-stone-100 bg-white px-5 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-200 bg-white py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || dateInvalid || validSelectedIds.length === 0}
              className="flex flex-[1.8] items-center justify-center gap-1.5 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CalendarClock className="h-4 w-4" />
              {submitting
                ? "Submitting..."
                : `Submit Date Change (${validSelectedIds.length} ${validSelectedIds.length === 1 ? "item" : "items"})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
