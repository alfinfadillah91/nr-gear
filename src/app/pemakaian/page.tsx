"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  FolderPlus,
  RotateCcw,
  User as UserIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useInventory } from "@/context/InventoryContext";
import { LoanStatusBadge } from "@/components/StatusBadges";
import { CreateProjectSheet } from "@/components/CreateProjectSheet";
import { ChangeProjectDateSheet } from "@/components/ChangeProjectDateSheet";
import { groupLoansByProject, type ProjectGroup } from "@/lib/availability";
import { formatDate, formatDateTime, isOverdue } from "@/lib/format";
import type { LoanRecord, LoanStatus } from "@/types/inventory";

type ReturnModalTarget =
  | { mode: "single"; loan: LoanRecord }
  | { mode: "project"; projectId: string; title: string; count: number }
  | null;

export default function MyProjectsPage() {
  const { user, projects, loans, requestReturn, requestProjectReturn } =
    useInventory();

  const [filter, setFilter] = useState<"All" | LoanStatus>("All");
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});
  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [changeDateTarget, setChangeDateTarget] = useState<ProjectGroup | null>(
    null
  );
  const [returnTarget, setReturnTarget] = useState<ReturnModalTarget>(null);
  const [returnNote, setReturnNote] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const toggleExpand = (projId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [projId]: !prev[projId],
    }));
  };

  const myLoans = useMemo(() => {
    if (!user) return [];
    return loans.filter((l) => l.user_id === user.id);
  }, [loans, user]);

  const myProjects = useMemo(
    () => groupLoansByProject(myLoans, projects),
    [myLoans, projects]
  );

  const filteredProjects = useMemo(() => {
    if (filter === "All") return myProjects;
    return myProjects.filter((proj) =>
      proj.loans.some((l) => l.status === filter)
    );
  }, [myProjects, filter]);

  const counts = useMemo(
    () => ({
      pending: myLoans.filter((l) => l.status === "Pending Approval").length,
      active: myLoans.filter((l) => l.status === "Approved").length,
      returnCheck: myLoans.filter((l) => l.status === "Return Requested")
        .length,
      returned: myLoans.filter((l) => l.status === "Returned").length,
    }),
    [myLoans]
  );

  const handleConfirmUserReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    setSubmittingReturn(true);
    if (returnTarget.mode === "single") {
      await requestReturn(returnTarget.loan.id, returnNote);
    } else {
      await requestProjectReturn(returnTarget.projectId, returnNote);
    }
    setSubmittingReturn(false);
    setReturnTarget(null);
    setReturnNote("");
  };

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
            My Projects
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Tap any project to view its equipment list and return gear anytime (even early).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setProjectSheetOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#142654] sm:text-sm"
        >
          <FolderPlus className="h-4 w-4" />
          Create Project
        </button>
      </div>

      {/* Summary Cards */}
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
            <Clock className="h-3.5 w-3.5" />
            Pending
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.pending}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0c1939]">
            <Camera className="h-3.5 w-3.5" />
            In Use
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.active}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-700">
            <RotateCcw className="h-3.5 w-3.5" />
            Return Check
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.returnCheck}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200/90 bg-white p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Returned
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-stone-950">
            {counts.returned}
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            "All",
            "Pending Approval",
            "Approved",
            "Return Requested",
            "Returned",
            "Rejected",
          ] as const
        ).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              filter === tab
                ? "bg-[#0c1939] text-white"
                : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            {tab === "Return Requested" ? "Return Pending Check" : tab}
          </button>
        ))}
      </div>

      {/* Compact Collapsible Project Cards */}
      {filteredProjects.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-stone-700">
            No project requests found in this filter.
          </p>
          <button
            type="button"
            onClick={() => setProjectSheetOpen(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#142654]"
          >
            <FolderPlus className="h-4 w-4" />
            Create Your First Project
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {filteredProjects.map((proj) => {
            const open = Boolean(expandedProjectIds[proj.id]);
            const pendingCount = proj.loans.filter(
              (l) => l.status === "Pending Approval"
            ).length;
            const approvedItems = proj.loans.filter(
              (l) => l.status === "Approved"
            );
            const returnCheckCount = proj.loans.filter(
              (l) => l.status === "Return Requested"
            ).length;
            const returnedCount = proj.loans.filter(
              (l) => l.status === "Returned"
            ).length;
            const rejectedCount = proj.loans.filter(
              (l) => l.status === "Rejected"
            ).length;
            const late =
              approvedItems.length > 0 && isOverdue(proj.end_date);

            return (
              <section
                key={proj.id}
                className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs"
              >
                {/* Clickable Compact Project Header */}
                <button
                  type="button"
                  onClick={() => toggleExpand(proj.id)}
                  className="flex w-full items-start justify-between gap-3 bg-stone-50/80 p-4 text-left transition hover:bg-stone-100/70 sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold tracking-tight text-stone-950">
                        {proj.title}
                      </h2>
                      <span className="rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                        {proj.loans.length}{" "}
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
                      {late && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Overdue
                        </span>
                      )}
                    </div>

                    {/* Compact Status Summary Pills */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {pendingCount > 0 && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          {pendingCount} Pending
                        </span>
                      )}
                      {approvedItems.length > 0 && (
                        <span className="rounded-full border border-[#0c1939]/25 bg-[#0c1939]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0c1939]">
                          {approvedItems.length} In Use
                        </span>
                      )}
                      {returnCheckCount > 0 && (
                        <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
                          {returnCheckCount} Return Pending Check
                        </span>
                      )}
                      {returnedCount > 0 && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {returnedCount} Returned
                        </span>
                      )}
                      {rejectedCount > 0 && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                          {rejectedCount} Rejected
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500">
                    {open ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </div>
                </button>

                {/* Expanded Project Details & Equipment List */}
                {open && (
                  <div className="border-t border-stone-100">
                    <div className="flex flex-wrap items-start justify-between gap-3 bg-stone-50/40 px-4 py-3 sm:px-5">
                      <div className="flex min-w-0 flex-1 items-start gap-2 rounded-xl border border-stone-200/70 bg-white px-3 py-2 text-xs text-stone-600">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                        <span className="whitespace-pre-line">
                          {proj.description}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {proj.project_id &&
                          (pendingCount > 0 || approvedItems.length > 0) && (
                            <button
                              type="button"
                              onClick={() => setChangeDateTarget(proj)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0c1939]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#0c1939] transition hover:bg-[#0c1939] hover:text-white active:scale-95"
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              Change Date
                            </button>
                          )}

                        {approvedItems.length > 1 && proj.project_id && (
                          <button
                            type="button"
                            onClick={() => {
                              setReturnNote("");
                              setReturnTarget({
                                mode: "project",
                                projectId: proj.project_id!,
                                title: proj.title,
                                count: approvedItems.length,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0c1939] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#142654] active:scale-95"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Return All ({approvedItems.length})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-stone-100 border-t border-stone-100">
                      {proj.loans.map((loan) => (
                        <div key={loan.id} className="p-3.5 sm:px-5 sm:py-4">
                          <div className="flex items-start gap-3">
                            <img
                              src={loan.equipment_image}
                              alt={loan.equipment_name}
                              className="h-12 w-14 shrink-0 rounded-xl border border-stone-200/70 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="truncate text-sm font-bold text-stone-950">
                                  {loan.equipment_name}
                                </div>
                                <LoanStatusBadge status={loan.status} />
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-stone-500">
                                Asset #: {loan.equipment_asset_number || "—"} ·
                                SN: {loan.equipment_serial || "—"} ·{" "}
                                {loan.equipment_category}
                              </div>

                              {/* Early Return Button for Individual Approved Item */}
                              {loan.status === "Approved" && (
                                <div className="mt-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReturnNote("");
                                      setReturnTarget({ mode: "single", loan });
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0c1939]/30 bg-[#0c1939]/5 px-3 py-1.5 text-xs font-semibold text-[#0c1939] transition hover:bg-[#0c1939] hover:text-white"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Return Equipment
                                  </button>
                                </div>
                              )}

                              {loan.status === "Return Requested" && (
                                <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                                  <strong>Return submitted</strong> — Waiting
                                  for Admin to inspect condition &amp; approve
                                  return.
                                  {loan.return_request_notes
                                    ? ` Note: "${loan.return_request_notes}"`
                                    : ""}
                                </div>
                              )}

                              {loan.status === "Rejected" &&
                                loan.rejection_reason && (
                                  <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                    <strong>Rejection Reason:</strong>{" "}
                                    {loan.rejection_reason}
                                  </div>
                                )}

                              {loan.status === "Returned" && (
                                <div className="mt-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                                  <strong>Return Approved</strong> on{" "}
                                  {formatDateTime(loan.returned_at)} ·
                                  Condition:{" "}
                                  <strong>{loan.return_condition}</strong>
                                  {loan.return_notes
                                    ? ` — "${loan.return_notes}"`
                                    : ""}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* User Early-Return Confirmation Modal */}
      {returnTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setReturnTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-stone-200 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6 safe-bottom animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-stone-950">
                  Submit Equipment Return
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  {returnTarget.mode === "single"
                    ? returnTarget.loan.equipment_name
                    : `${returnTarget.title} (${returnTarget.count} active items)`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="rounded-full p-2 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmUserReturn} className="mt-4 space-y-4">
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                After you submit, the Admin will inspect the returned equipment
                (completeness &amp; physical condition) to complete the return.
              </div>

              <div>
                <label
                  htmlFor="user-return-note"
                  className="mb-1.5 block text-xs font-semibold text-stone-700"
                >
                  Return Note (Optional)
                </label>
                <textarea
                  id="user-return-note"
                  rows={3}
                  placeholder="e.g. Placed back in Newsroom storage, all batteries & cables complete..."
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  className="w-full resize-none rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#0c1939]"
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="flex-1 rounded-xl border border-stone-200 bg-white py-3 text-sm font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReturn}
                  className="flex flex-[1.6] items-center justify-center gap-1.5 rounded-xl bg-[#0c1939] py-3 text-sm font-semibold text-white transition hover:bg-[#142654] disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  {submittingReturn ? "Submitting..." : "Submit Return"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CreateProjectSheet
        open={projectSheetOpen}
        onClose={() => setProjectSheetOpen(false)}
      />

      <ChangeProjectDateSheet
        project={changeDateTarget}
        onClose={() => setChangeDateTarget(null)}
      />
    </AppShell>
  );
}
