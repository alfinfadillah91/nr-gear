"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  FileText,
  FolderPlus,
  MapPin,
  Search,
  Send,
  User as UserIcon,
  X,
} from "lucide-react";
import type { EquipmentCategory, EquipmentItem } from "@/types/inventory";
import { EQUIPMENT_CATEGORIES } from "@/types/inventory";
import { useInventory } from "@/context/InventoryContext";
import { checkEquipmentAvailabilityForDates } from "@/lib/availability";
import { addDaysInputValue, formatDate, getTodayInputValue } from "@/lib/format";
import { SUGGESTED_CREW_NAMES } from "@/lib/demo-data";
import { ConditionBadge } from "./StatusBadges";

export function CreateProjectSheet({
  open,
  preselectedItem,
  onClose,
}: {
  open: boolean;
  preselectedItem?: EquipmentItem | null;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <CreateProjectInner
      key={preselectedItem ? `proj-pre-${preselectedItem.id}` : "proj-new"}
      preselectedItem={preselectedItem ?? null}
      onClose={onClose}
    />
  );
}

function CreateProjectInner({
  preselectedItem,
  onClose,
}: {
  preselectedItem: EquipmentItem | null;
  onClose: () => void;
}) {
  const { user, equipment, loans, submitProject } = useInventory();

  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState("");
  const [usedByName, setUsedByName] = useState(user?.full_name ?? "");
  const [startDate, setStartDate] = useState(getTodayInputValue);
  const [endDate, setEndDate] = useState(() => addDaysInputValue(1));
  const [description, setDescription] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    preselectedItem ? [preselectedItem.id] : []
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | EquipmentCategory
  >("All");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleCount, setVisibleCount] = useState(30);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const availabilityById = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof checkEquipmentAvailabilityForDates>
    >();
    for (const item of equipment) {
      map.set(
        item.id,
        checkEquipmentAvailabilityForDates(item, loans, startDate, endDate)
      );
    }
    return map;
  }, [equipment, loans, startDate, endDate]);

  // Ensure selected IDs only keep items that are still available for current date range
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => availabilityById.get(id)?.available),
    [selectedIds, availabilityById]
  );

  const selectedItems = useMemo(
    () =>
      validSelectedIds
        .map((id) => equipment.find((e) => e.id === id))
        .filter((x): x is EquipmentItem => Boolean(x)),
    [validSelectedIds, equipment]
  );

  const filteredEquipment = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return equipment.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (onlyAvailable && !availabilityById.get(item.id)?.available) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.asset_number.toLowerCase().includes(q) ||
        item.serial_number.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.storage_location.toLowerCase().includes(q)
      );
    });
  }, [equipment, searchQuery, selectedCategory, onlyAvailable, availabilityById]);

  const visibleEquipment = useMemo(
    () => filteredEquipment.slice(0, visibleCount),
    [filteredEquipment, visibleCount]
  );

  const availableCountForDates = useMemo(() => {
    let count = 0;
    for (const res of availabilityById.values()) {
      if (res.available) count++;
    }
    return count;
  }, [availabilityById]);

  const toggleSelect = (item: EquipmentItem) => {
    const avail = availabilityById.get(item.id);
    if (!avail?.available) return;
    setError(null);
    setSelectedIds((prev) =>
      prev.includes(item.id)
        ? prev.filter((id) => id !== item.id)
        : [...prev, item.id]
    );
  };

  const handleGoStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Project name is required.");
      return;
    }
    if (!usedByName.trim()) {
      setError("Please specify who will use this equipment.");
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError("Return date must be on or after start date.");
      return;
    }
    if (!description.trim()) {
      setError("Please describe the project or purpose.");
      return;
    }
    // Sync selectedIds to drop any preselected item that conflicts on the chosen dates
    setSelectedIds((prev) =>
      prev.filter((id) => availabilityById.get(id)?.available)
    );
    setStep(2);
  };

  const handleFinalSubmit = async () => {
    setError(null);
    if (validSelectedIds.length === 0) {
      setError("Please select at least 1 available equipment item.");
      return;
    }
    setSubmitting(true);
    const res = await submitProject({
      title,
      description,
      used_by_name: usedByName,
      start_date: startDate,
      end_date: endDate,
      equipment_ids: validSelectedIds,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Failed to submit project request.");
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
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-stone-200 bg-white shadow-2xl sm:rounded-2xl safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0c1939] text-white">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-stone-950 sm:text-lg">
                Create Project Request
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                <span
                  className={
                    step === 1 ? "font-bold text-[#0c1939]" : "text-stone-400"
                  }
                >
                  1. Project Details
                </span>
                <span>→</span>
                <span
                  className={
                    step === 2 ? "font-bold text-[#0c1939]" : "text-stone-400"
                  }
                >
                  2. Select Equipment
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close project form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* STEP 1: Project Details */}
        {step === 1 && (
          <form
            onSubmit={handleGoStep2}
            className="flex flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-6"
          >
            <div className="space-y-4">
              {preselectedItem && (
                <div className="flex items-center gap-3 rounded-2xl border border-[#0c1939]/15 bg-[#0c1939]/5 p-3">
                  <img
                    src={preselectedItem.image_url}
                    alt={preselectedItem.name}
                    className="h-11 w-14 shrink-0 rounded-xl border border-stone-200 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-[#0c1939]">
                      Starting with selected item (you can add more in Step 2)
                    </div>
                    <div className="truncate text-xs font-bold text-stone-900">
                      {preselectedItem.name}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="proj-title"
                  className="mb-1.5 block text-xs font-semibold text-stone-700"
                >
                  Project Name
                </label>
                <input
                  id="proj-title"
                  type="text"
                  required
                  placeholder="e.g. Q4 Townhall Coverage, CEO Interview, Field Shoot..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-used-by"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
                >
                  <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                  Used By (PIC / Crew)
                </label>
                <input
                  id="proj-used-by"
                  type="text"
                  list="project-crew-suggestions"
                  required
                  placeholder="Name of crew member operating the gear..."
                  value={usedByName}
                  onChange={(e) => setUsedByName(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
                />
                <datalist id="project-crew-suggestions">
                  {SUGGESTED_CREW_NAMES.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="proj-start-date"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
                  >
                    <Calendar className="h-3.5 w-3.5 text-stone-400" />
                    Start Date
                  </label>
                  <input
                    id="proj-start-date"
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
                    htmlFor="proj-end-date"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
                  >
                    <Calendar className="h-3.5 w-3.5 text-stone-400" />
                    End / Return Date
                  </label>
                  <input
                    id="proj-end-date"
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
                  htmlFor="proj-desc"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700"
                >
                  <FileText className="h-3.5 w-3.5 text-stone-400" />
                  Project Description / Purpose
                </label>
                <textarea
                  id="proj-desc"
                  rows={3}
                  required
                  placeholder="Describe the shoot location, event, or production needs..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full resize-none rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}
            </div>

            <div className="mt-6 flex gap-2.5 border-t border-stone-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-stone-200 bg-white py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex flex-[1.7] items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99]"
              >
                Next: Select Equipment
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Date-Aware Multi-Select Equipment Picker */}
        {step === 2 && (
          <>
            {/* Pinned Project Date Summary & Filters */}
            <div className="space-y-2.5 border-b border-stone-100 bg-stone-50/70 px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-stone-900">
                    {title}
                  </div>
                  <div className="font-mono text-[11px] text-stone-500">
                    {formatDate(startDate)} — {formatDate(endDate)} · Used by:{" "}
                    {usedByName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="shrink-0 rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-semibold text-[#0c1939] hover:bg-stone-50"
                >
                  Edit Info
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleCount(30);
                  }}
                  placeholder="Search equipment by name, asset #, serial, location..."
                  className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-8 text-xs text-stone-900 outline-none focus:border-[#0c1939]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setVisibleCount(30);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-stone-400 hover:bg-stone-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {(["All", ...EQUIPMENT_CATEGORIES] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setVisibleCount(30);
                      }}
                      className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                        selectedCategory === cat
                          ? "bg-[#0c1939] text-white"
                          : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-stone-600">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => {
                      setOnlyAvailable(e.target.checked);
                      setVisibleCount(30);
                    }}
                    className="h-3.5 w-3.5 rounded border-stone-300 accent-[#0c1939]"
                  />
                  Available ({availableCountForDates})
                </label>
              </div>

              {/* Selected Items Quick Chips */}
              {selectedItems.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  <span className="shrink-0 text-[11px] font-bold text-[#0c1939]">
                    Selected ({selectedItems.length}):
                  </span>
                  {selectedItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => toggleSelect(it)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0c1939] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#142654]"
                    >
                      <span className="max-w-[140px] truncate">{it.name}</span>
                      <X className="h-3 w-3 opacity-80" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Equipment List */}
            <div className="flex-1 overflow-y-auto px-5 py-3 sm:px-6">
              {filteredEquipment.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-200 py-10 text-center text-xs text-stone-400">
                  No equipment matches your search or filters.
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleEquipment.map((item) => {
                    const avail = availabilityById.get(item.id) ?? {
                      available: true,
                    };
                    const isSelected = validSelectedIds.includes(item.id);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!avail.available}
                        onClick={() => toggleSelect(item)}
                        className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                          !avail.available
                            ? "cursor-not-allowed border-stone-200/70 bg-stone-50/80 opacity-60"
                            : isSelected
                              ? "border-[#0c1939] bg-[#0c1939]/[0.04] ring-1 ring-[#0c1939]/25"
                              : "border-stone-200 bg-white hover:border-stone-300"
                        }`}
                      >
                        {/* Checkbox */}
                        <div
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            !avail.available
                              ? "border-stone-300 bg-stone-200"
                              : isSelected
                                ? "border-[#0c1939] bg-[#0c1939] text-white"
                                : "border-stone-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </div>

                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className="h-12 w-14 shrink-0 rounded-xl border border-stone-200/70 object-cover"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-stone-950 sm:text-sm">
                            {item.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                            <span className="font-mono">
                              Asset #: {item.asset_number || "—"}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <MapPin className="h-3 w-3" />
                              {item.storage_location || "Not set"}
                            </span>
                            <ConditionBadge condition={item.condition} />
                          </div>
                          {!avail.available && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              {avail.reason}
                            </div>
                          )}
                        </div>

                        <span
                          className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex ${
                            !avail.available
                              ? "bg-stone-200 text-stone-600"
                              : isSelected
                                ? "bg-[#0c1939] text-white"
                                : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {!avail.available
                            ? "Unavailable"
                            : isSelected
                              ? "Selected"
                              : "Available"}
                        </span>
                      </button>
                    );
                  })}

                  {visibleCount < filteredEquipment.length && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + 30)}
                        className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-[#0c1939] hover:bg-stone-50"
                      >
                        Load More ({filteredEquipment.length - visibleCount}{" "}
                        remaining)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="border-t border-stone-100 bg-white px-5 py-3.5 sm:px-6">
              {error && (
                <div className="mb-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting || validSelectedIds.length === 0}
                  onClick={handleFinalSubmit}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                  {submitting
                    ? "Submitting Project..."
                    : `Submit Project (${validSelectedIds.length} ${validSelectedIds.length === 1 ? "item" : "items"})`}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
