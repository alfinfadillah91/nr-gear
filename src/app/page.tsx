"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  Clock,
  FolderPlus,
  Info,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  User as UserIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import type {
  EquipmentCategory,
  EquipmentItem,
  EquipmentStatus,
} from "@/types/inventory";
import {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_STATUSES,
} from "@/types/inventory";
import {
  ConditionBadge,
  EquipmentStatusBadge,
} from "@/components/StatusBadges";
import { CreateProjectSheet } from "@/components/CreateProjectSheet";
import { EquipmentDetailSheet } from "@/components/EquipmentDetailSheet";
import { EquipmentFormSheet } from "@/components/AddEquipmentSheet";
import { formatDate } from "@/lib/format";

export default function CatalogPage() {
  const { user, equipment, loans } = useInventory();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | EquipmentCategory
  >("All");
  const [selectedStatus, setSelectedStatus] = useState<
    "All" | EquipmentStatus
  >("All");
  const [visibleCount, setVisibleCount] = useState(24);

  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [preselectedItem, setPreselectedItem] = useState<EquipmentItem | null>(
    null
  );
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EquipmentItem | null>(null);

  const openCreateProject = (item: EquipmentItem | null = null) => {
    setPreselectedItem(item);
    setProjectSheetOpen(true);
  };

  const detailTarget = useMemo(
    () => equipment.find((e) => e.id === detailTargetId) ?? null,
    [equipment, detailTargetId]
  );

  const activeLoanByEquipment = useMemo(() => {
    const map = new Map<string, (typeof loans)[number]>();
    for (const loan of loans) {
      if (loan.status === "Approved" || loan.status === "Return Requested") {
        map.set(loan.equipment_id, loan);
      }
    }
    return map;
  }, [loans]);

  const myPendingEquipmentIds = useMemo(() => {
    const set = new Set<string>();
    for (const loan of loans) {
      if (loan.status === "Pending Approval" && loan.user_id === user?.id) {
        set.add(loan.equipment_id);
      }
    }
    return set;
  }, [loans, user?.id]);

  const stats = useMemo(() => {
    let available = 0;
    let inUse = 0;
    let maintenance = 0;
    for (const item of equipment) {
      if (item.status === "Available") available++;
      else if (item.status === "In Use") inUse++;
      else maintenance++;
    }
    return { total: equipment.length, available, inUse, maintenance };
  }, [equipment]);

  const filteredEquipment = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return equipment.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (selectedStatus !== "All" && item.status !== selectedStatus) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.asset_number.toLowerCase().includes(q) ||
        item.serial_number.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.storage_location.toLowerCase().includes(q) ||
        (item.current_user_name?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [equipment, searchQuery, selectedCategory, selectedStatus]);

  const visibleEquipment = useMemo(
    () => filteredEquipment.slice(0, visibleCount),
    [filteredEquipment, visibleCount]
  );

  const isAdmin = user?.role === "admin";
  const hasFilters =
    searchQuery.trim() !== "" ||
    selectedCategory !== "All" ||
    selectedStatus !== "All";

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
            Equipment Catalog
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Create a project with your dates to pick multiple available gear items at once.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="open-create-project-btn"
            type="button"
            onClick={() => openCreateProject(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#142654] active:scale-[0.98] sm:text-sm"
          >
            <FolderPlus className="h-4 w-4" />
            Create Project
          </button>

          {isAdmin && (
            <button
              id="open-add-equipment-btn"
              type="button"
              onClick={() => {
                setEditTarget(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-800 shadow-2xs transition hover:bg-stone-50 active:scale-[0.98] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Add Equipment
            </button>
          )}
        </div>
      </div>

      {/* Project-First Quick Start Banner */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0c1939]/15 bg-[#0c1939]/[0.04] px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-[#0c1939] sm:text-sm">
            1. Create Project &amp; Dates → 2. Pick Available Equipment → 3. Submit
          </div>
          <p className="mt-0.5 text-xs text-stone-600">
            Items already booked on your project dates are automatically disabled to prevent double-booking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreateProject(null)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#142654] active:scale-95"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          New Project
        </button>
      </div>

      {/* Quick Availability Strip (Clickable to Filter) */}
      <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => {
            setVisibleCount(24);
            setSelectedStatus((prev) =>
              prev === "Available" ? "All" : "Available"
            );
          }}
          className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] sm:p-4 ${
            selectedStatus === "Available"
              ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30"
              : "border-stone-200/90 bg-white hover:border-stone-300"
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 sm:text-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Available
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950 sm:text-2xl">
            {stats.available}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setVisibleCount(24);
            setSelectedStatus((prev) => (prev === "In Use" ? "All" : "In Use"));
          }}
          className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] sm:p-4 ${
            selectedStatus === "In Use"
              ? "border-amber-500 bg-amber-50/70 ring-1 ring-amber-500/30"
              : "border-stone-200/90 bg-white hover:border-stone-300"
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 sm:text-xs">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            In Use
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950 sm:text-2xl">
            {stats.inUse}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setVisibleCount(24);
            setSelectedStatus((prev) =>
              prev === "Maintenance" ? "All" : "Maintenance"
            );
          }}
          className={`rounded-2xl border p-3 text-left transition active:scale-[0.98] sm:p-4 ${
            selectedStatus === "Maintenance"
              ? "border-rose-500 bg-rose-50/70 ring-1 ring-rose-500/30"
              : "border-stone-200/90 bg-white hover:border-stone-300"
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 sm:text-xs">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Maintenance
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950 sm:text-2xl">
            {stats.maintenance}
          </div>
        </button>
      </div>

      {/* Search & Filter Controls */}
      <div className="mt-5 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            id="catalog-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(24);
            }}
            placeholder="Search by item name, asset #, serial, location, or user..."
            className="w-full rounded-2xl border border-stone-200/90 bg-white py-3 pl-10 pr-10 text-sm text-stone-900 shadow-2xs placeholder:text-stone-400 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setVisibleCount(24);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Category Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {(["All", ...EQUIPMENT_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleCount(24);
                }}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? "bg-[#0c1939] text-white shadow-xs"
                    : "border border-stone-200/90 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-900"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <SlidersHorizontal className="mr-1 h-3.5 w-3.5 shrink-0 text-stone-400" />
            {(["All", ...EQUIPMENT_STATUSES] as const).map((st) => {
              const active = selectedStatus === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setSelectedStatus(st);
                    setVisibleCount(24);
                  }}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[#0c1939]/10 font-semibold text-[#0c1939]"
                      : "text-stone-500 hover:bg-stone-200/50 hover:text-stone-800"
                  }`}
                >
                  {st === "All" ? "All Statuses" : st}
                </button>
              );
            })}
          </div>

          <div className="text-xs font-medium text-stone-500">
            Showing{" "}
            <span className="font-semibold text-stone-900">
              {visibleEquipment.length}
            </span>{" "}
            of {filteredEquipment.length} matched ({stats.total} total)
          </div>
        </div>
      </div>

      {/* Equipment Card Grid */}
      {filteredEquipment.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center">
          <p className="text-sm font-semibold text-stone-700">
            No equipment matches your current filters.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("All");
                setSelectedStatus("All");
                setVisibleCount(24);
              }}
              className="mt-3 rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 shadow-2xs hover:bg-stone-50"
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleEquipment.map((item) => {
              const activeLoan = activeLoanByEquipment.get(item.id);
              const hasMyPending = myPendingEquipmentIds.has(item.id);

              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs transition duration-200 hover:border-stone-300 hover:shadow-md"
                >
                  <div
                    onClick={() => setDetailTargetId(item.id)}
                    className="relative aspect-[4/3] cursor-pointer overflow-hidden bg-[#F2F2EF]"
                  >
                    <img
                      src={item.image_url}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />

                    <div className="absolute left-3 top-3 max-w-[85%]">
                      <EquipmentStatusBadge
                        status={item.status}
                        usedByName={item.current_user_name}
                      />
                    </div>

                    <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-stone-700 shadow-2xs backdrop-blur-xs">
                      {item.category}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailTargetId(item.id)}
                        className="text-left text-base font-bold leading-snug tracking-tight text-stone-950 hover:underline"
                      >
                        {item.name}
                      </button>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium text-stone-500">
                        Asset #: {item.asset_number || "—"} · SN:{" "}
                        {item.serial_number || "—"}
                      </span>
                      <ConditionBadge condition={item.condition} />
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5 text-xs text-stone-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                      <span className="truncate">
                        {item.storage_location || "Location not set"}
                      </span>
                    </div>

                    {item.status === "In Use" && item.current_user_name && (
                      <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <UserIcon className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span className="truncate">
                            Used by: {item.current_user_name}
                          </span>
                        </div>
                        {activeLoan && (
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-amber-800/80">
                            <Calendar className="h-3 w-3 shrink-0" />
                            Return: {formatDate(activeLoan.end_date)}
                          </div>
                        )}
                      </div>
                    )}

                    {hasMyPending && item.status === "Available" && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-800">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        Your Request: Pending Approval
                      </div>
                    )}

                    <div className="mt-auto flex items-center gap-2 pt-4">
                      {item.status !== "Maintenance" ? (
                        <>
                          <button
                            id={`borrow-btn-${item.id}`}
                            type="button"
                            onClick={() => openCreateProject(item)}
                            className="flex-1 rounded-xl bg-[#0c1939] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.98]"
                          >
                            {item.status === "Available"
                              ? "Add to Project"
                              : "Book Other Dates"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailTargetId(item.id)}
                            aria-label={`Details for ${item.name}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 transition hover:bg-stone-50 hover:text-stone-900 active:scale-95"
                          >
                            <Info className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDetailTargetId(item.id)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 active:scale-[0.98]"
                        >
                          <Info className="h-4 w-4 text-stone-500" />
                          Details &amp; History
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < filteredEquipment.length && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 24)}
                className="rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-xs font-semibold text-[#0c1939] shadow-2xs transition hover:border-[#0c1939]/30 hover:bg-stone-50"
              >
                Load More ({filteredEquipment.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}

      <CreateProjectSheet
        open={projectSheetOpen}
        preselectedItem={preselectedItem}
        onClose={() => {
          setProjectSheetOpen(false);
          setPreselectedItem(null);
        }}
      />
      <EquipmentDetailSheet
        item={detailTarget}
        onClose={() => setDetailTargetId(null)}
        onBorrow={(item) => openCreateProject(item)}
        onEdit={(item) => {
          setEditTarget(item);
          setFormOpen(true);
        }}
      />
      <EquipmentFormSheet
        open={formOpen}
        item={editTarget}
        onClose={() => {
          setFormOpen(false);
          setEditTarget(null);
        }}
      />
    </AppShell>
  );
}
