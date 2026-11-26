"use client";

import React, { useMemo, useState } from "react";
import { Pencil, Plus, Search, ShieldAlert, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import type { EquipmentCategory, EquipmentItem } from "@/types/inventory";
import { EQUIPMENT_CATEGORIES } from "@/types/inventory";
import {
  ConditionBadge,
  EquipmentStatusBadge,
} from "@/components/StatusBadges";
import { EquipmentDetailSheet } from "@/components/EquipmentDetailSheet";
import { EquipmentFormSheet } from "@/components/AddEquipmentSheet";

export default function ManageAssetsPage() {
  const { user, mode, equipment, switchDemoAccount } = useInventory();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | EquipmentCategory
  >("All");
  const [visibleCount, setVisibleCount] = useState(30);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EquipmentItem | null>(null);

  const detailTarget = useMemo(
    () => equipment.find((e) => e.id === detailTargetId) ?? null,
    [equipment, detailTargetId]
  );

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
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
  }, [equipment, search, selectedCategory]);

  const visibleAssets = useMemo(
    () => filteredAssets.slice(0, visibleCount),
    [filteredAssets, visibleCount]
  );

  const openCreateForm = () => {
    setEditTarget(null);
    setFormOpen(true);
  };

  const openEditForm = (item: EquipmentItem) => {
    setEditTarget(item);
    setFormOpen(true);
  };

  const isAdmin = user?.role === "admin";

  return (
    <AppShell>
      {!isAdmin ? (
        <div className="mx-auto mt-10 max-w-md rounded-3xl border border-stone-200 bg-white p-7 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-stone-950">
            Admin Access Only
          </h1>
          <p className="mt-1.5 text-sm text-stone-500">
            Asset management and photo uploads are restricted to Equipment
            Managers (Admin role).
          </p>
          {mode === "demo" && (
            <button
              type="button"
              onClick={() => switchDemoAccount("alfin_fadillah@rgei.com")}
              className="mt-5 w-full rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654]"
            >
              Switch to Admin (Alfin Fadillah)
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
                Manage Assets
              </h1>
              <p className="mt-1 text-sm text-stone-500">
                Add new gear, edit details, fill Asset / Serial Numbers, or update photos.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#142654] active:scale-[0.98] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Add Equipment
            </button>
          </div>

          {/* Search & Category Filters */}
          <div className="mt-5 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(30);
                }}
                placeholder="Search by item name, asset #, serial, or location..."
                className="w-full rounded-2xl border border-stone-200/90 bg-white py-3 pl-10 pr-9 text-sm text-stone-900 shadow-2xs outline-none focus:border-[#0c1939]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setVisibleCount(30);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {(["All", ...EQUIPMENT_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setVisibleCount(30);
                    }}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedCategory === cat
                        ? "bg-[#0c1939] text-white"
                        : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <span className="shrink-0 text-xs font-medium text-stone-500">
                {visibleAssets.length} / {filteredAssets.length} items
              </span>
            </div>
          </div>

          {/* Assets List */}
          {filteredAssets.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
              <p className="text-sm font-semibold text-stone-700">
                No assets match your search.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 space-y-2.5">
                {visibleAssets.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3.5 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs transition hover:border-stone-300"
                  >
                    <img
                      src={item.image_url}
                      alt={item.name}
                      loading="lazy"
                      onClick={() => setDetailTargetId(item.id)}
                      className="h-14 w-16 shrink-0 cursor-pointer rounded-xl border border-stone-200/70 object-cover"
                    />
                    <div
                      onClick={() => setDetailTargetId(item.id)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="truncate text-sm font-bold text-stone-950">
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-stone-500">
                          Asset #: {item.asset_number || "—"} · SN:{" "}
                          {item.serial_number || "—"}
                        </span>
                        <span className="text-[11px] text-stone-400">
                          · {item.storage_location || "Location not set"}
                        </span>
                        <ConditionBadge condition={item.condition} />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="hidden sm:block">
                        <EquipmentStatusBadge
                          status={item.status}
                          usedByName={item.current_user_name}
                          compact
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#142654] active:scale-95"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {visibleCount < filteredAssets.length && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 30)}
                    className="rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-xs font-semibold text-[#0c1939] shadow-2xs transition hover:border-[#0c1939]/30 hover:bg-stone-50"
                  >
                    Load More ({filteredAssets.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </>
          )}

          <EquipmentDetailSheet
            item={detailTarget}
            onClose={() => setDetailTargetId(null)}
            onBorrow={() => {}}
            onEdit={(item) => openEditForm(item)}
          />
          <EquipmentFormSheet
            open={formOpen}
            item={editTarget}
            onClose={() => {
              setFormOpen(false);
              setEditTarget(null);
            }}
          />
        </>
      )}
    </AppShell>
  );
}
