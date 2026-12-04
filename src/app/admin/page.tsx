"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  PackageCheck,
  RotateCcw,
  ShieldAlert,
  User as UserIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import type { EquipmentItem, LoanRecord } from "@/types/inventory";
import { ReturnConfirmSheet } from "@/components/ReturnConfirmSheet";
import { LoanStatusBadge } from "@/components/StatusBadges";
import {
  dateRangesOverlap,
  groupLoansByProject,
} from "@/lib/availability";
import { formatDate, formatDateTime, isOverdue } from "@/lib/format";

type AdminTab = "pending" | "returns" | "active";

export default function AdminDashboardPage() {
  const {
    user,
    mode,
    equipment,
    projects,
    loans,
    approveLoan,
    rejectLoan,
    approveProjectAll,
    rejectProjectAll,
    switchDemoAccount,
  } = useInventory();

  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    if (typeof window === "undefined") return "pending";
    const tab = new URLSearchParams(window.location.search).get("tab");
    return tab === "returns" || tab === "active" || tab === "pending"
      ? tab
      : "pending";
  });

  useEffect(() => {
    const handleTabEvent = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next === "returns" || next === "active" || next === "pending") {
        setActiveTab(next);
      }
    };
    window.addEventListener("nr-admin-tab", handleTabEvent);
    return () => window.removeEventListener("nr-admin-tab", handleTabEvent);
  }, []);
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectingProjectId, setRejectingProjectId] = useState<string | null>(
    null
  );
  const [projectRejectReason, setProjectRejectReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const [returnTarget, setReturnTarget] = useState<LoanRecord | null>(null);

  const pendingProjects = useMemo(() => {
    const grouped = groupLoansByProject(loans, projects);
    return grouped.filter((g) =>
      g.loans.some((l) => l.status === "Pending Approval")
    );
  }, [loans, projects]);

  const pendingItemCount = useMemo(
    () => loans.filter((l) => l.status === "Pending Approval").length,
    [loans]
  );

  const returnRequestedLoans = useMemo(
    () =>
      loans
        .filter((l) => l.status === "Return Requested")
        .sort(
          (a, b) =>
            new Date(b.return_requested_at || b.created_at).getTime() -
            new Date(a.return_requested_at || a.created_at).getTime()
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

  const isExpanded = (groupId: string) => Boolean(expandedProjectIds[groupId]);

  const toggleExpand = (groupId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const handleApproveItem = async (loanId: string) => {
    setActionError(null);
    setProcessingId(loanId);
    const res = await approveLoan(loanId);
    setProcessingId(null);
    if (!res.ok && res.error) setActionError(res.error);
  };

  const handleRejectItemConfirm = async (loanId: string) => {
    setActionError(null);
    setProcessingId(loanId);
    const res = await rejectLoan(loanId, rejectReason);
    setProcessingId(null);
    setRejectingId(null);
    setRejectReason("");
    if (!res.ok && res.error) setActionError(res.error);
  };

  const handleApproveProjectAll = async (projectId: string) => {
    setActionError(null);
    setProcessingId(`proj-${projectId}`);
    const res = await approveProjectAll(projectId);
    setProcessingId(null);
    if (!res.ok && res.error) setActionError(res.error);
  };

  const handleRejectProjectAll = async (projectId: string) => {
    setActionError(null);
    setProcessingId(`proj-${projectId}`);
    const res = await rejectProjectAll(projectId, projectRejectReason);
    setProcessingId(null);
    setRejectingProjectId(null);
    setProjectRejectReason("");
    if (!res.ok && res.error) setActionError(res.error);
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
            The Approvals &amp; Return Inspection dashboard is restricted to
            Equipment Managers (Admin role).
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
              Review submitted projects (approve all or partially per item) and inspect returned equipment.
            </p>
          </div>

          {/* 3-Tab Switcher: Project Requests | Return Checks | In Use */}
          <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl border border-stone-200/90 bg-white p-1.5 shadow-2xs">
            <button
              id="admin-tab-pending"
              type="button"
              onClick={() => {
                setActionError(null);
                setActiveTab("pending");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === "pending"
                  ? "bg-[#0c1939] text-white shadow-xs"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <ClipboardCheck className="hidden h-4 w-4 sm:block" />
              <span>Requests</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  activeTab === "pending"
                    ? "bg-amber-400 text-stone-950"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {pendingItemCount}
              </span>
            </button>

            <button
              id="admin-tab-returns"
              type="button"
              onClick={() => {
                setActionError(null);
                setActiveTab("returns");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === "returns"
                  ? "bg-[#0c1939] text-white shadow-xs"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <RotateCcw className="hidden h-4 w-4 sm:block" />
              <span>Return Checks</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  activeTab === "returns"
                    ? "bg-sky-400 text-stone-950"
                    : "bg-sky-100 text-sky-800"
                }`}
              >
                {returnRequestedLoans.length}
              </span>
            </button>

            <button
              id="admin-tab-active"
              type="button"
              onClick={() => {
                setActionError(null);
                setActiveTab("active");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === "active"
                  ? "bg-[#0c1939] text-white shadow-xs"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <PackageCheck className="hidden h-4 w-4 sm:block" />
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

          {actionError && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="rounded-lg p-1 hover:bg-rose-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* TAB 1: PROJECT REQUESTS (Approve All or Partial per Item) */}
          {activeTab === "pending" && (
            <div className="mt-5 space-y-4">
              {pendingProjects.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                  <p className="mt-2.5 text-sm font-semibold text-stone-700">
                    All submitted project requests have been processed!
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    New staff project submissions will appear here automatically.
                  </p>
                </div>
              ) : (
                pendingProjects.map((proj) => {
                  const open = isExpanded(proj.id);
                  const pendingItems = proj.loans.filter(
                    (l) => l.status === "Pending Approval"
                  );
                  const isBusyProj = processingId === `proj-${proj.project_id}`;
                  const isRejectingProj =
                    rejectingProjectId === proj.project_id;

                  return (
                    <section
                      key={proj.id}
                      className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs"
                    >
                      {/* Clickable Project Header */}
                      <button
                        type="button"
                        onClick={() => toggleExpand(proj.id)}
                        className="flex w-full items-start justify-between gap-3 bg-stone-50/80 p-4 text-left transition hover:bg-stone-100/70 sm:p-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-bold text-stone-950">
                              {proj.title}
                            </h2>
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              {pendingItems.length} pending / {proj.loans.length}{" "}
                              {proj.loans.length === 1 ? "item" : "items"}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                              <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                              Used by: {proj.used_by_name}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <Calendar className="h-3.5 w-3.5 text-stone-400" />
                              {formatDate(proj.start_date)} —{" "}
                              {formatDate(proj.end_date)}
                            </span>
                          </div>

                          {proj.used_by_name !== proj.requested_by_name && (
                            <div className="mt-0.5 text-[11px] text-stone-400">
                              Submitted by {proj.requested_by_name} (
                              {proj.requester_department})
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500">
                          {open ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </div>
                      </button>

                      {/* Expanded Project Details + Item-by-Item Partial Approval */}
                      {open && (
                        <div className="border-t border-stone-100 p-4 sm:p-5">
                          <div className="rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs leading-relaxed text-stone-700">
                            <span className="font-semibold text-stone-900">
                              Project Description:
                            </span>{" "}
                            <span className="whitespace-pre-line">
                              {proj.description}
                            </span>
                            <div className="mt-1 text-[11px] text-stone-400">
                              Submitted {formatDateTime(proj.created_at)}
                            </div>
                          </div>

                          {/* Bulk Actions (Approve All / Reject All) */}
                          {proj.project_id && pendingItems.length > 1 && (
                            <div className="mt-3.5">
                              {isRejectingProj ? (
                                <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                                  <input
                                    type="text"
                                    placeholder="Rejection reason for all pending items (optional)..."
                                    value={projectRejectReason}
                                    onChange={(e) =>
                                      setProjectRejectReason(e.target.value)
                                    }
                                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs outline-none focus:border-rose-500"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectingProjectId(null);
                                        setProjectRejectReason("");
                                      }}
                                      className="flex-1 rounded-lg border border-stone-200 bg-white py-2 text-xs font-semibold text-stone-600"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusyProj}
                                      onClick={() =>
                                        handleRejectProjectAll(proj.project_id!)
                                      }
                                      className="flex-1 rounded-lg bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                                    >
                                      Confirm Reject All
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusyProj}
                                    onClick={() =>
                                      handleApproveProjectAll(proj.project_id!)
                                    }
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#142654] disabled:opacity-50"
                                  >
                                    <Check className="h-4 w-4 text-emerald-400" />
                                    {isBusyProj
                                      ? "Processing..."
                                      : `Approve All (${pendingItems.length} items)`}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusyProj}
                                    onClick={() =>
                                      setRejectingProjectId(proj.project_id)
                                    }
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                                  >
                                    <X className="h-4 w-4" />
                                    Reject All
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Requested Items List (Partial Approval per Item) */}
                          <div className="mt-4 space-y-2.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                              Requested Equipment ({proj.loans.length}) — Approve or Reject Individually
                            </div>

                            {proj.loans.map((loan) => {
                              const eq = equipmentMap.get(loan.equipment_id);
                              const maintBlock = eq?.status === "Maintenance";
                              const conflict = loans.find(
                                (other) =>
                                  other.id !== loan.id &&
                                  other.equipment_id === loan.equipment_id &&
                                  (other.status === "Approved" ||
                                    other.status === "Return Requested") &&
                                  dateRangesOverlap(
                                    loan.start_date,
                                    loan.end_date,
                                    other.start_date,
                                    other.end_date
                                  )
                              );
                              const cannotApprove =
                                maintBlock || Boolean(conflict);
                              const isBusy = processingId === loan.id;
                              const isRejecting = rejectingId === loan.id;

                              return (
                                <div
                                  key={loan.id}
                                  className="rounded-xl border border-stone-200/90 bg-white p-3"
                                >
                                  <div className="flex items-start gap-3">
                                    <img
                                      src={loan.equipment_image}
                                      alt={loan.equipment_name}
                                      className="h-12 w-14 shrink-0 rounded-lg border border-stone-200/70 object-cover"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="truncate text-sm font-bold text-stone-950">
                                          {loan.equipment_name}
                                        </div>
                                        <LoanStatusBadge status={loan.status} />
                                      </div>
                                      <div className="mt-0.5 font-mono text-[11px] text-stone-500">
                                        Asset #:{" "}
                                        {loan.equipment_asset_number || "—"} ·
                                        SN: {loan.equipment_serial || "—"} ·{" "}
                                        {loan.equipment_category}
                                      </div>

                                      {loan.status === "Pending Approval" &&
                                        cannotApprove && (
                                          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                            {maintBlock
                                              ? "Equipment is under Maintenance."
                                              : `Conflict: booked by ${conflict?.used_by_name} (${formatDate(conflict?.start_date || "")} – ${formatDate(conflict?.end_date || "")}).`}
                                          </div>
                                        )}

                                      {loan.status === "Pending Approval" &&
                                        (isRejecting ? (
                                          <div className="mt-2.5 space-y-2 rounded-lg border border-rose-200 bg-rose-50/50 p-2.5">
                                            <input
                                              type="text"
                                              placeholder="Reason for rejecting this item (optional)..."
                                              value={rejectReason}
                                              onChange={(e) =>
                                                setRejectReason(e.target.value)
                                              }
                                              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-rose-500"
                                            />
                                            <div className="flex gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setRejectingId(null);
                                                  setRejectReason("");
                                                }}
                                                className="flex-1 rounded-lg border border-stone-200 bg-white py-1.5 text-xs font-semibold text-stone-600"
                                              >
                                                Cancel
                                              </button>
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                  handleRejectItemConfirm(
                                                    loan.id
                                                  )
                                                }
                                                className="flex-1 rounded-lg bg-rose-600 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                                              >
                                                Confirm Reject
                                              </button>
                                            </div>
                                          </div>
                                        ) : (
                                          <div className="mt-2.5 flex gap-2">
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() =>
                                                setRejectingId(loan.id)
                                              }
                                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-stone-200 bg-white py-1.5 text-xs font-semibold text-rose-700 hover:border-rose-200 hover:bg-rose-50"
                                            >
                                              <X className="h-3.5 w-3.5" />
                                              Reject
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isBusy || cannotApprove}
                                              onClick={() =>
                                                handleApproveItem(loan.id)
                                              }
                                              className="inline-flex flex-[1.5] items-center justify-center gap-1 rounded-lg bg-[#0c1939] py-1.5 text-xs font-semibold text-white hover:bg-[#142654] disabled:opacity-45"
                                            >
                                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                                              {isBusy ? "..." : "Approve Item"}
                                            </button>
                                          </div>
                                        ))}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: RETURN CHECKS (Admin inspects early/normal returns submitted by Users) */}
          {activeTab === "returns" && (
            <div className="mt-5 space-y-3.5">
              {returnRequestedLoans.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-14 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                  <p className="mt-2.5 text-sm font-semibold text-stone-700">
                    No pending return inspections!
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    When a staff member clicks &quot;Return Equipment&quot;, it will appear here for your physical check &amp; approval.
                  </p>
                </div>
              ) : (
                returnRequestedLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs sm:p-5"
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
                            {loan.project_title && (
                              <div className="text-[11px] font-bold uppercase tracking-wide text-[#0c1939]">
                                {loan.project_title}
                              </div>
                            )}
                            <h2 className="text-base font-bold text-stone-950">
                              {loan.equipment_name}
                            </h2>
                            <div className="font-mono text-xs text-stone-500">
                              Asset #: {loan.equipment_asset_number || "—"} ·
                              SN: {loan.equipment_serial || "—"}
                            </div>
                          </div>
                          <LoanStatusBadge status={loan.status} />
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                            <UserIcon className="h-3.5 w-3.5 text-stone-400" />
                            Used by: {loan.used_by_name}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-mono">
                            <Calendar className="h-3.5 w-3.5 text-stone-400" />
                            Project: {formatDate(loan.start_date)} —{" "}
                            {formatDate(loan.end_date)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-950">
                      <div className="font-semibold">
                        Return submitted{" "}
                        {formatDateTime(
                          loan.return_requested_at || loan.created_at
                        )}
                      </div>
                      {loan.return_request_notes && (
                        <p className="mt-1 text-sky-900">
                          User note: &quot;{loan.return_request_notes}&quot;
                        </p>
                      )}
                    </div>

                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => setReturnTarget(loan)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] active:scale-[0.99]"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Inspect &amp; Approve Return
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: ACTIVE IN USE */}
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
                              {loan.project_title && (
                                <div className="text-[11px] font-bold uppercase tracking-wide text-[#0c1939]">
                                  {loan.project_title}
                                </div>
                              )}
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
                              {formatDate(loan.start_date)} —{" "}
                              {formatDate(loan.end_date)}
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
                          Direct Confirm Return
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
