"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  ShieldAlert,
  User as UserIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import type { EquipmentItem, LoanRecord } from "@/types/inventory";
import { ReturnConfirmSheet } from "@/components/ReturnConfirmSheet";
import { formatDate, formatDateTime, isOverdue } from "@/lib/format";

type AdminTab = "pending" | "active";

export default function AdminDashboardPage() {
  const {
    user,
    mode,
    equipment,
    loans,
    approveLoan,
    rejectLoan,
    switchDemoAccount,
  } = useInventory();

  const [activeTab, setActiveTab] = useState<AdminTab>("pending");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const [returnTarget, setReturnTarget] = useState<LoanRecord | null>(null);

  const pendingLoans = useMemo(
    () =>
      loans
        .filter((l) => l.status === "Pending Approval")
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ),
    [loans]
  );

  const activeLoans = useMemo(
    () =>
      loans
        .filter((l) => l.status === "Approved")
        .sort((a, b) => a.end_date.localeCompare(b.end_date)),
    [loans]
  );

  const equipmentMap = useMemo(() => {
    const map = new Map<string, EquipmentItem>();
    for (const item of equipment) map.set(item.id, item);
    return map;
  }, [equipment]);

  const handleApprove = async (loanId: string) => {
    setProcessingId(loanId);
    await approveLoan(loanId);
    setProcessingId(null);
  };

  const handleRejectConfirm = async (loanId: string) => {
    setProcessingId(loanId);
    await rejectLoan(loanId, rejectReason);
    setProcessingId(null);
    setRejectingId(null);
    setRejectReason("");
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
            The Approvals &amp; Returns dashboard is restricted to Equipment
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
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
              Approvals
            </h1>
            <p className="mt-1 text-sm text-stone-500">
              Review incoming gear requests and confirm active returns.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-stone-200/90 bg-white p-1.5 shadow-2xs">
            <button
              id="admin-tab-pending"
              type="button"
              onClick={() => setActiveTab("pending")}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === "pending"
                  ? "bg-[#0c1939] text-white shadow-xs"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>Approvals</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  activeTab === "pending"
                    ? "bg-amber-400 text-stone-950"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {pendingLoans.length}
              </span>
            </button>

            <button
              id="admin-tab-active"
              type="button"
              onClick={() => setActiveTab("active")}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === "active"
                  ? "bg-[#0c1939] text-white shadow-xs"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <PackageCheck className="h-4 w-4" />
              <span>In Use</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  activeTab === "active"
                    ? "bg-white/20 text-white"
                    : "bg-stone-200 text-stone-700"
                }`}
              >
                {activeLoans.length}
              </span>
            </button>
          </div>

          {activeTab === "pending" && (
            <div className="mt-5 space-y-3.5">
              {pendingLoans.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                  <p className="mt-2.5 text-sm font-semibold text-stone-700">
                    All incoming requests have been processed!
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    New staff equipment requests will appear here automatically.
                  </p>
                </div>
              ) : (
                pendingLoans.map((loan) => {
                  const currentEq = equipmentMap.get(loan.equipment_id);
                  const unavailable = currentEq?.status !== "Available";
                  const isBusy = processingId === loan.id;
                  const isRejecting = rejectingId === loan.id;

                  return (
                    <div
                      key={loan.id}
                      className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs sm:p-5"
                    >
                      <div className="flex items-start gap-3.5">
                        <img
                          src={loan.equipment_image}
                          alt={loan.equipment_name}
                          className="h-16 w-20 shrink-0 rounded-xl border border-stone-200/70 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h2 className="text-base font-bold text-stone-950">
                                {loan.equipment_name}
                              </h2>
                              <div className="font-mono text-xs text-stone-500">
                                Asset #: {loan.equipment_asset_number || "—"} ·
                                SN: {loan.equipment_serial || "—"} ·{" "}
                                {loan.equipment_category}
                              </div>
                            </div>
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Pending Approval
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                              <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                              Used by: {loan.used_by_name}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <Calendar className="h-3.5 w-3.5 text-stone-400" />
                              {formatDate(loan.start_date)} —{" "}
                              {formatDate(loan.end_date)}
                            </span>
                          </div>
                          {loan.used_by_name !== loan.requested_by_name && (
                            <div className="mt-1 text-[11px] text-stone-400">
                              Requested by {loan.requested_by_name} (
                              {loan.requester_department})
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs leading-relaxed text-stone-700">
                        <span className="font-semibold text-stone-900">
                          Project / Purpose:
                        </span>{" "}
                        {loan.project_notes}
                        <div className="mt-1 text-[11px] text-stone-400">
                          Submitted {formatDateTime(loan.created_at)}
                        </div>
                      </div>

                      {unavailable && (
                        <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          Equipment is currently{" "}
                          <strong>{currentEq?.status}</strong>. Confirm return
                          first before approving this request.
                        </div>
                      )}

                      {isRejecting ? (
                        <div className="mt-3.5 space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                          <input
                            type="text"
                            placeholder="Rejection reason (optional), e.g. Schedule conflict..."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs outline-none focus:border-rose-500"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectReason("");
                              }}
                              className="flex-1 rounded-lg border border-stone-200 bg-white py-2 text-xs font-semibold text-stone-600"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRejectConfirm(loan.id)}
                              className="flex-1 rounded-lg bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              Confirm Reject
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 flex gap-2.5">
                          <button
                            id={`reject-loan-${loan.id}`}
                            type="button"
                            disabled={isBusy}
                            onClick={() => setRejectingId(loan.id)}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2.5 text-sm font-semibold text-rose-700 transition hover:border-rose-200 hover:bg-rose-50 active:scale-[0.98]"
                          >
                            <X className="h-4 w-4" />
                            Reject
                          </button>
                          <button
                            id={`approve-loan-${loan.id}`}
                            type="button"
                            disabled={isBusy || unavailable}
                            onClick={() => handleApprove(loan.id)}
                            className="flex flex-[1.6] items-center justify-center gap-1.5 rounded-xl bg-[#0c1939] py-2.5 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.98] disabled:opacity-45"
                          >
                            <Check className="h-4 w-4 text-emerald-400" />
                            {isBusy ? "Processing..." : "Approve"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "active" && (
            <div className="mt-5 space-y-3.5">
              {activeLoans.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center">
                  <p className="text-sm font-semibold text-stone-700">
                    No equipment is currently checked out.
                  </p>
                </div>
              ) : (
                activeLoans.map((loan) => {
                  const late = isOverdue(loan.end_date);
                  return (
                    <div
                      key={loan.id}
                      className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs sm:p-5"
                    >
                      <div className="flex items-start gap-3.5">
                        <img
                          src={loan.equipment_image}
                          alt={loan.equipment_name}
                          className="h-16 w-20 shrink-0 rounded-xl border border-stone-200/70 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h2 className="text-base font-bold text-stone-950">
                                {loan.equipment_name}
                              </h2>
                              <div className="font-mono text-xs text-stone-500">
                                Asset #: {loan.equipment_asset_number || "—"} ·
                                SN: {loan.equipment_serial || "—"}
                              </div>
                            </div>
                            {late ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                                <AlertTriangle className="h-3 w-3" />
                                Overdue
                              </span>
                            ) : (
                              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                In Use
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                              <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                              Used by: {loan.used_by_name}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <Calendar className="h-3.5 w-3.5 text-stone-400" />
                              Due: {formatDate(loan.end_date)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 rounded-xl bg-stone-50 px-3.5 py-2 text-xs text-stone-600">
                        {loan.project_notes}
                      </div>

                      <div className="mt-4">
                        <button
                          id={`confirm-return-btn-${loan.id}`}
                          type="button"
                          onClick={() => setReturnTarget(loan)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99]"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          Confirm Return
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          <ReturnConfirmSheet
            loan={returnTarget}
            onClose={() => setReturnTarget(null)}
          />
        </>
      )}
    </AppShell>
  );
}
