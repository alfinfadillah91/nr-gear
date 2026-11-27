import type { EquipmentItem, LoanRecord, ProjectRecord } from "@/types/inventory";

export interface EquipmentAvailabilityResult {
  available: boolean;
  reason?: string;
  conflictLoan?: LoanRecord;
}

/**
 * Checks whether two inclusive YYYY-MM-DD date ranges overlap.
 */
export function dateRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  if (!startA || !endA || !startB || !endB) return false;
  return startA <= endB && endA >= startB;
}

export interface AvailabilityCheckOptions {
  excludeLoanId?: string;
  excludeProjectId?: string;
}

/**
 * Determines whether a specific equipment unit can be selected for a project
 * spanning [startDate, endDate].
 * Blocks items in Maintenance and items with overlapping Pending Approval,
 * Approved, or Return Requested bookings from any other project/user.
 */
export function checkEquipmentAvailabilityForDates(
  item: EquipmentItem,
  loans: LoanRecord[],
  startDate: string,
  endDate: string,
  exclude?: string | AvailabilityCheckOptions
): EquipmentAvailabilityResult {
  if (item.status === "Maintenance") {
    return {
      available: false,
      reason: "Under Maintenance",
    };
  }

  const excludeLoanId =
    typeof exclude === "string" ? exclude : exclude?.excludeLoanId;
  const excludeProjectId =
    typeof exclude === "string" ? undefined : exclude?.excludeProjectId;

  for (const loan of loans) {
    if (loan.equipment_id !== item.id) continue;
    if (excludeLoanId && loan.id === excludeLoanId) continue;
    if (excludeProjectId && loan.project_id === excludeProjectId) continue;
    if (
      loan.status !== "Approved" &&
      loan.status !== "Return Requested" &&
      loan.status !== "Pending Approval"
    ) {
      continue;
    }
    if (dateRangesOverlap(startDate, endDate, loan.start_date, loan.end_date)) {
      return {
        available: false,
        conflictLoan: loan,
        reason:
          loan.status === "Pending Approval"
            ? `Pending request (${loan.start_date} – ${loan.end_date}) by ${loan.used_by_name}`
            : `Booked (${loan.start_date} – ${loan.end_date}) by ${loan.used_by_name}`,
      };
    }
  }

  return { available: true };
}

export interface ProjectGroup {
  id: string;
  project_id: string | null;
  title: string;
  description: string;
  user_id: string;
  used_by_name: string;
  requested_by_name: string;
  requester_department: string;
  start_date: string;
  end_date: string;
  created_at: string;
  loans: LoanRecord[];
}

/**
 * Groups individual equipment loan records by their parent project_id
 * (with automatic fallback for any standalone/legacy single-item loans).
 */
export function groupLoansByProject(
  loans: LoanRecord[],
  projects: ProjectRecord[]
): ProjectGroup[] {
  const projectMap = new Map<string, ProjectRecord>();
  for (const p of projects) {
    projectMap.set(p.id, p);
  }

  const groups = new Map<string, ProjectGroup>();

  for (const loan of loans) {
    const groupKey = loan.project_id || `legacy-${loan.id}`;
    const existing = groups.get(groupKey);
    if (existing) {
      existing.loans.push(loan);
      if (loan.created_at > existing.created_at) {
        existing.created_at = loan.created_at;
      }
      continue;
    }

    const proj = loan.project_id ? projectMap.get(loan.project_id) : undefined;
    groups.set(groupKey, {
      id: groupKey,
      project_id: loan.project_id,
      title:
        proj?.title ||
        loan.project_title ||
        `${loan.equipment_name} Request`,
      description: proj?.description || loan.project_notes,
      user_id: proj?.user_id || loan.user_id,
      used_by_name: proj?.used_by_name || loan.used_by_name,
      requested_by_name: proj?.requested_by_name || loan.requested_by_name,
      requester_department:
        proj?.requester_department || loan.requester_department,
      start_date: proj?.start_date || loan.start_date,
      end_date: proj?.end_date || loan.end_date,
      created_at: proj?.created_at || loan.created_at,
      loans: [loan],
    });
  }

  return Array.from(groups.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}
