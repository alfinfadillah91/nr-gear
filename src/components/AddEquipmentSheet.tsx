"use client";

import React, { useRef, useState } from "react";
import {
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  EquipmentCategory,
  EquipmentCondition,
  EquipmentItem,
  EquipmentStatus,
} from "@/types/inventory";
import {
  CATEGORY_DEFAULT_IMAGES,
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CONDITIONS,
} from "@/types/inventory";
import { useInventory } from "@/context/InventoryContext";

export function EquipmentFormSheet({
  open,
  item,
  onClose,
}: {
  open: boolean;
  item?: EquipmentItem | null;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <EquipmentFormInner
      key={item ? `edit-${item.id}` : "create-new"}
      item={item ?? null}
      onClose={onClose}
    />
  );
}

// Backwards-compatible alias for create-only callers
export function AddEquipmentSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return <EquipmentFormSheet open={open} item={null} onClose={onClose} />;
}

function EquipmentFormInner({
  item,
  onClose,
}: {
  item: EquipmentItem | null;
  onClose: () => void;
}) {
  const {
    addEquipment,
    updateEquipment,
    deleteEquipment,
    uploadEquipmentImage,
  } = useInventory();

  const isEdit = Boolean(item);
  const isInUse = item?.status === "In Use";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(item?.name ?? "");
  const [assetNumber, setAssetNumber] = useState(item?.asset_number ?? "");
  const [serialNumber, setSerialNumber] = useState(item?.serial_number ?? "");
  const [category, setCategory] = useState<EquipmentCategory>(
    item?.category ?? "Camera"
  );
  const [condition, setCondition] = useState<EquipmentCondition>(
    item?.condition ?? "Good"
  );
  const [status, setStatus] = useState<EquipmentStatus>(
    item?.status ?? "Available"
  );
  const [storageLocation, setStorageLocation] = useState(
    item?.storage_location ?? ""
  );
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [customImageUrl, setCustomImageUrl] = useState(
    item && item.image_url !== CATEGORY_DEFAULT_IMAGES[item.category]
      ? item.image_url
      : ""
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const previewImageUrl =
    customImageUrl.trim() || CATEGORY_DEFAULT_IMAGES[category];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingImage(true);
    const res = await uploadEquipmentImage(file);
    setUploadingImage(false);
    if (!res.ok || !res.url) {
      setError(res.error || "Failed to upload image.");
      return;
    }
    setCustomImageUrl(res.url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res =
      isEdit && item
        ? await updateEquipment(item.id, {
            name,
            asset_number: assetNumber,
            serial_number: serialNumber,
            category,
            condition,
            status,
            storage_location: storageLocation,
            notes,
            image_url: previewImageUrl,
          })
        : await addEquipment({
            name,
            asset_number: assetNumber,
            serial_number: serialNumber,
            category,
            condition,
            status,
            storage_location: storageLocation,
            notes,
            image_url: previewImageUrl,
          });

    setSubmitting(false);
    if (!res.ok) {
      setError(
        res.error ||
          (isEdit ? "Failed to update equipment." : "Failed to add equipment.")
      );
      return;
    }
    onClose();
  };

  const handleDelete = async () => {
    if (!item) return;
    setError(null);
    setSubmitting(true);
    const res = await deleteEquipment(item.id);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Failed to delete equipment.");
      setConfirmDelete(false);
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

        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-stone-900">
              {isEdit ? "Edit Equipment" : "Add New Equipment"}
            </h2>
            <p className="text-xs text-stone-500">
              {isEdit
                ? "Update asset details, condition, or upload a new photo."
                : "Register a new camera or studio asset with its photo."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close equipment form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {/* Equipment Photo Preview & Uploader */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
              <ImagePlus className="h-3.5 w-3.5 text-stone-400" />
              Equipment Photo
            </label>
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-[#F2F2EF]">
              <div className="relative aspect-[16/9] w-full">
                <img
                  src={previewImageUrl}
                  alt={name || "Equipment preview"}
                  className="h-full w-full object-cover"
                />
                {uploadingImage && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-xs font-semibold text-white">
                    Uploading photo...
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 border-t border-stone-200 bg-white p-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0c1939] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#142654] disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingImage ? "Uploading..." : "Upload / Take Photo"}
                </button>
                {customImageUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomImageUrl("")}
                    title="Reset to default category photo"
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Default
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="eq-form-name"
              className="mb-1 block text-xs font-semibold text-stone-700"
            >
              Equipment Name
            </label>
            <input
              id="eq-form-name"
              type="text"
              required
              placeholder="e.g. Sony FX30 Super 35 Body"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0c1939]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="eq-form-asset"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Assets Number <span className="font-normal text-stone-400">(Optional)</span>
              </label>
              <input
                id="eq-form-asset"
                type="text"
                placeholder="e.g. NR-AST-001"
                value={assetNumber}
                onChange={(e) => setAssetNumber(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-[#0c1939]"
              />
            </div>

            <div>
              <label
                htmlFor="eq-form-serial"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Serial Number <span className="font-normal text-stone-400">(Optional)</span>
              </label>
              <input
                id="eq-form-serial"
                type="text"
                placeholder="e.g. SN-FX30-001"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-[#0c1939]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="eq-form-cat"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Category
              </label>
              <select
                id="eq-form-cat"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as EquipmentCategory)
                }
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0c1939]"
              >
                {EQUIPMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="eq-form-cond"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Condition
              </label>
              <select
                id="eq-form-cond"
                value={condition}
                onChange={(e) =>
                  setCondition(e.target.value as EquipmentCondition)
                }
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0c1939]"
              >
                {EQUIPMENT_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="eq-form-status"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Status
              </label>
              {isInUse ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">
                  In Use (Confirm return first)
                </div>
              ) : (
                <select
                  id="eq-form-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EquipmentStatus)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0c1939]"
                >
                  <option value="Available">Available</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              )}
            </div>

            <div>
              <label
                htmlFor="eq-form-loc"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Location
              </label>
              <input
                id="eq-form-loc"
                type="text"
                placeholder="e.g. Newsroom equipment storage"
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0c1939]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="eq-form-notes"
              className="mb-1 block text-xs font-semibold text-stone-700"
            >
              Included Items / Notes
            </label>
            <textarea
              id="eq-form-notes"
              rows={2}
              placeholder="Includes batteries, charger, pouch, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full resize-none rounded-xl border border-stone-200 px-3.5 py-2 text-sm outline-none focus:border-[#0c1939]"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-200 py-3 text-sm font-semibold text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="flex flex-[1.5] items-center justify-center gap-1.5 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] disabled:opacity-50"
            >
              {isEdit ? (
                <>
                  <Save className="h-4 w-4" />
                  {submitting ? "Saving..." : "Save Changes"}
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  {submitting ? "Saving..." : "Add Equipment"}
                </>
              )}
            </button>
          </div>

          {/* Delete Equipment Zone (Edit Mode Only) */}
          {isEdit && item && !isInUse && (
            <div className="border-t border-stone-100 pt-3">
              {confirmDelete ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5">
                  <span className="text-xs font-semibold text-rose-800">
                    Delete this asset permanently?
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-600"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleDelete}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Yes, Delete
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/50 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Equipment
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
