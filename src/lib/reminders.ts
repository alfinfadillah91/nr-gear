import type {
  LoanRecord,
  NotificationRecord,
  UserProfile,
} from "@/types/inventory";
import { addDaysInputValue, formatDate, getTodayInputValue } from "./format";

function diffDays(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = toYmd.slice(0, 10).split("-").map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * Generates live return due / overdue reminders for the logged-in user (and
 * across all team active checkouts for Admins), grouped per project to avoid spam.
 */
export function buildDueReminderNotifications(
  user: UserProfile | null,
  loans: LoanRecord[],
  readReminderIds: Record<string, boolean>
): NotificationRecord[] {
  if (!user) return [];

  const today = getTodayInputValue();
  const tomorrow = addDaysInputValue(1);
  const isAdmin = user.role === "admin";

  // Group approved active loans due tomorrow, today, or overdue by project/date/owner
  const buckets = new Map<
    string,
    {
      key: string;
      projectId: string | null;
      title: string;
      endDate: string;
      usedBy: string;
      isOwn: boolean;
      count: number;
      firstEquipment: string;
      firstLoanId: string;
    }
  >();

  for (const loan of loans) {
    if (loan.status !== "Approved") continue;
    const isOwn = loan.user_id === user.id;
    // Users see their own items (overdue, due today, due tomorrow)
    // Admins see their own + all team overdue / due today items
    const isDueSoon = loan.end_date <= tomorrow;
    const isOverdueOrToday = loan.end_date <= today;
    if (!isOwn && !(isAdmin && isOverdueOrToday)) continue;
    if (isOwn && !isDueSoon) continue;

    const groupKey = `${isOwn ? "own" : "team"}-${loan.project_id || loan.id}-${loan.end_date}`;
    const existing = buckets.get(groupKey);
    if (existing) {
      existing.count += 1;
    } else {
      buckets.set(groupKey, {
        key: groupKey,
        projectId: loan.project_id,
        title: loan.project_title || loan.equipment_name,
        endDate: loan.end_date,
        usedBy: loan.used_by_name,
        isOwn,
        count: 1,
        firstEquipment: loan.equipment_name,
        firstLoanId: loan.id,
      });
    }
  }

  const reminders: NotificationRecord[] = [];
  const nowIso = new Date().toISOString();

  for (const b of buckets.values()) {
    const overdueDays = diffDays(b.endDate, today); // >0 overdue, 0 today, -1 tomorrow
    const id = `rem-${today}-${b.key}`;
    const isRead = Boolean(readReminderIds[id]);
    const itemText =
      b.count === 1 ? b.firstEquipment : `${b.count} equipment items`;

    let title = "";
    let message = "";

    if (overdueDays > 0) {
      title = b.isOwn
        ? `Overdue Return (${overdueDays}d late): ${b.title}`
        : `Team Overdue (${overdueDays}d late): ${b.title}`;
      message = b.isOwn
        ? `${itemText} was due on ${formatDate(b.endDate)}. Please submit return in My Projects.`
        : `${b.usedBy} still has ${itemText} past due date (${formatDate(b.endDate)}).`;
    } else if (overdueDays === 0) {
      title = b.isOwn
        ? `Due Today: ${b.title}`
        : `Team Return Due Today: ${b.title}`;
      message = b.isOwn
        ? `${itemText} is scheduled to return today (${formatDate(b.endDate)}).`
        : `${b.usedBy} is scheduled to return ${itemText} today (${formatDate(b.endDate)}).`;
    } else {
      title = `Return Tomorrow (H-1): ${b.title}`;
      message = `Reminder: ${itemText} is due back tomorrow (${formatDate(b.endDate)}).`;
    }

    reminders.push({
      id,
      recipient_id: user.id,
      type: "due_reminder",
      title,
      message,
      link: b.isOwn ? "/pemakaian" : "/admin?tab=active",
      project_id: b.projectId,
      loan_id: b.count === 1 ? b.firstLoanId : null,
      actor_name: b.usedBy,
      is_read: isRead,
      created_at: nowIso,
      is_reminder: true,
    });
  }

  // Sort most urgent (most overdue) first
  return reminders.sort((a, b) => {
    const aOver = a.title.includes("Overdue") ? 0 : a.title.includes("Due Today") ? 1 : 2;
    const bOver = b.title.includes("Overdue") ? 0 : b.title.includes("Due Today") ? 1 : 2;
    return aOver - bOver;
  });
}
