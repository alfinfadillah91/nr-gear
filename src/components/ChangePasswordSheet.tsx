"use client";

import React, { useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, X } from "lucide-react";
import { useInventory } from "@/context/InventoryContext";

export function ChangePasswordSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;
  return <ChangePasswordForm onClose={onClose} />;
}

function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const { user, changePassword } = useInventory();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("New password must be different from your current password.");
      return;
    }

    setSubmitting(true);
    const res = await changePassword(currentPassword, newPassword);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Failed to update password.");
      return;
    }

    onClose();
  };

  const inputType = showPasswords ? "text" : "password";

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
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0c1939]/10 text-[#0c1939]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-stone-900">
                Change Password
              </h2>
              <p className="text-xs text-stone-500">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close change password dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="cp-current"
              className="mb-1.5 block text-xs font-semibold text-stone-700"
            >
              Current Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="cp-current"
                type={inputType}
                required
                autoComplete="current-password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-stone-900 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cp-new"
              className="mb-1.5 block text-xs font-semibold text-stone-700"
            >
              New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="cp-new"
                type={inputType}
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-stone-900 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cp-confirm"
              className="mb-1.5 block text-xs font-semibold text-stone-700"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="cp-confirm"
                type={inputType}
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-stone-900 outline-none transition focus:border-[#0c1939] focus:ring-2 focus:ring-[#0c1939]/15"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 transition hover:text-stone-800"
          >
            {showPasswords ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide passwords
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Show passwords
              </>
            )}
          </button>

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
              id="confirm-change-password-btn"
              type="submit"
              disabled={submitting}
              className="flex flex-[1.6] items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
