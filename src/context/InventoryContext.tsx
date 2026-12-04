"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  ChangeProjectDatesInput,
  ConfirmReturnInput,
  CreateEquipmentInput,
  CreateLoanInput,
  CreateProjectInput,
  EquipmentCondition,
  EquipmentItem,
  EquipmentStatus,
  LoanRecord,
  NotificationRecord,
  NotificationType,
  ProjectRecord,
  UpdateEquipmentInput,
  UserProfile,
} from "@/types/inventory";
import { CATEGORY_DEFAULT_IMAGES } from "@/types/inventory";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { compressImageToDataUrl } from "@/lib/image-compress";
import {
  checkEquipmentAvailabilityForDates,
  dateRangesOverlap,
} from "@/lib/availability";
import { buildDueReminderNotifications } from "@/lib/reminders";
import { getTodayInputValue } from "@/lib/format";
import {
  ALLOWED_EMAIL_DOMAIN,
  buildInitialDemoEquipment,
  buildInitialDemoLoans,
  DEMO_ACCOUNTS,
  isAllowedWorkEmail,
} from "@/lib/demo-data";

export interface ToastMessage {
  id: string;
  tone: "success" | "error" | "info";
  text: string;
}

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface UploadResult {
  ok: boolean;
  url?: string;
  error?: string;
}

interface InventoryContextValue {
  mode: "supabase" | "demo";
  loading: boolean;
  user: UserProfile | null;
  equipment: EquipmentItem[];
  projects: ProjectRecord[];
  loans: LoanRecord[];
  notifications: NotificationRecord[];
  unreadNotificationCount: number;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearReadNotifications: () => Promise<void>;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (tone: ToastMessage["tone"], text: string) => void;
  signIn: (email: string, password: string) => Promise<ActionResult>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<ActionResult>;
  signOut: () => Promise<void>;
  switchDemoAccount: (email: string) => void;
  resetDemoData: () => void;
  refreshData: () => Promise<void>;
  submitProject: (input: CreateProjectInput) => Promise<ActionResult>;
  changeProjectDates: (
    input: ChangeProjectDatesInput
  ) => Promise<ActionResult>;
  requestLoan: (input: CreateLoanInput) => Promise<ActionResult>;
  approveLoan: (loanId: string) => Promise<ActionResult>;
  rejectLoan: (loanId: string, reason?: string) => Promise<ActionResult>;
  approveProjectAll: (projectId: string) => Promise<ActionResult>;
  rejectProjectAll: (
    projectId: string,
    reason?: string
  ) => Promise<ActionResult>;
  requestReturn: (loanId: string, notes?: string) => Promise<ActionResult>;
  requestProjectReturn: (
    projectId: string,
    notes?: string
  ) => Promise<ActionResult>;
  confirmReturn: (input: ConfirmReturnInput) => Promise<ActionResult>;
  uploadEquipmentImage: (file: File) => Promise<UploadResult>;
  addEquipment: (input: CreateEquipmentInput) => Promise<ActionResult>;
  updateEquipment: (
    equipmentId: string,
    input: UpdateEquipmentInput
  ) => Promise<ActionResult>;
  deleteEquipment: (equipmentId: string) => Promise<ActionResult>;
  updateEquipmentMeta: (
    equipmentId: string,
    patch: {
      status?: EquipmentStatus;
      condition?: EquipmentCondition;
      storage_location?: string;
      notes?: string;
    }
  ) => Promise<ActionResult>;
}

const STORAGE_KEYS = {
  user: "nr_gear_demo_user_v5",
  equipment: "nr_gear_demo_equipment_v4",
  projects: "nr_gear_demo_projects_v1",
  loans: "nr_gear_demo_loans_v5",
  notifications: "nr_gear_demo_notifications_v1",
  readReminders: "nr_gear_read_reminders_v1",
  passwords: "nr_gear_demo_passwords_v1",
};

const InventoryContext = createContext<InventoryContextValue | null>(null);

interface SupabaseLoanRow {
  id: string;
  project_id?: string | null;
  project_title?: string | null;
  equipment_id: string;
  user_id: string;
  used_by_name: string;
  requested_by_name: string;
  requester_department: string;
  start_date: string;
  end_date: string;
  project_notes: string;
  status: LoanRecord["status"];
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  return_requested_at?: string | null;
  return_request_notes?: string | null;
  returned_at: string | null;
  return_condition: LoanRecord["return_condition"];
  return_notes: string | null;
  created_at: string;
  equipment?: {
    name: string;
    asset_number: string | null;
    serial_number: string | null;
    category: EquipmentItem["category"];
    image_url: string | null;
  } | null;
}

function syncDemoEquipmentWithLoans(
  eqList: EquipmentItem[],
  loanList: LoanRecord[]
): EquipmentItem[] {
  const today = getTodayInputValue();
  const now = new Date().toISOString();

  return eqList.map((eq) => {
    if (eq.status === "Maintenance") return eq;
    const activeLoan = loanList.find(
      (l) =>
        l.equipment_id === eq.id &&
        (l.status === "Approved" || l.status === "Return Requested") &&
        l.start_date <= today
    );
    if (activeLoan) {
      return {
        ...eq,
        status: "In Use" as const,
        current_user_id: activeLoan.user_id,
        current_user_name: activeLoan.used_by_name,
        updated_at: now,
      };
    }
    return {
      ...eq,
      status: "Available" as const,
      current_user_id: null,
      current_user_name: null,
      updated_at: now,
    };
  });
}

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const supabaseEnabled = isSupabaseConfigured();
  const mode: "supabase" | "demo" = supabaseEnabled ? "supabase" : "demo";

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [storedNotifications, setStoredNotifications] = useState<
    NotificationRecord[]
  >([]);
  const [readReminderIds, setReadReminderIds] = useState<
    Record<string, boolean>
  >({});
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastMessage["tone"], text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, tone, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const persistDemoEquipment = useCallback((next: EquipmentItem[]) => {
    setEquipment(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEYS.equipment, JSON.stringify(next));
      } catch {
        // Ignore quota exceeded in extreme demo uploads
      }
    }
  }, []);

  const persistDemoProjects = useCallback((next: ProjectRecord[]) => {
    setProjects(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(next));
      } catch {
        // Ignore quota exceeded
      }
    }
  }, []);

  const persistDemoLoans = useCallback((next: LoanRecord[]) => {
    setLoans(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEYS.loans, JSON.stringify(next));
      } catch {
        // Ignore quota exceeded
      }
    }
  }, []);

  const persistDemoNotifications = useCallback(
    (next: NotificationRecord[]) => {
      setStoredNotifications(next);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            STORAGE_KEYS.notifications,
            JSON.stringify(next.slice(0, 100))
          );
        } catch {
          // Ignore quota exceeded
        }
      }
    },
    []
  );

  const persistReadReminders = useCallback(
    (next: Record<string, boolean>) => {
      setReadReminderIds(next);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            STORAGE_KEYS.readReminders,
            JSON.stringify(next)
          );
        } catch {
          // Ignore quota exceeded
        }
      }
    },
    []
  );

  const pushDemoNotification = useCallback(
    (entry: {
      recipient_id: string;
      type: NotificationType;
      title: string;
      message: string;
      link: string;
      project_id?: string | null;
      loan_id?: string | null;
      actor_name?: string | null;
    }) => {
      if (supabaseEnabled) return;
      const record: NotificationRecord = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipient_id: entry.recipient_id,
        type: entry.type,
        title: entry.title,
        message: entry.message,
        link: entry.link,
        project_id: entry.project_id ?? null,
        loan_id: entry.loan_id ?? null,
        actor_name: entry.actor_name ?? null,
        is_read: false,
        created_at: new Date().toISOString(),
      };
      setStoredNotifications((prev) => {
        const next = [record, ...prev].slice(0, 100);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              STORAGE_KEYS.notifications,
              JSON.stringify(next)
            );
          } catch {
            // Ignore
          }
        }
        return next;
      });
    },
    [supabaseEnabled]
  );

  const notifyDemoAdmins = useCallback(
    (entry: {
      type: NotificationType;
      title: string;
      message: string;
      link: string;
      project_id?: string | null;
      loan_id?: string | null;
      actor_name?: string | null;
    }) => {
      const admins = DEMO_ACCOUNTS.filter((a) => a.role === "admin");
      admins.forEach((adm) =>
        pushDemoNotification({ ...entry, recipient_id: adm.id })
      );
    },
    [pushDemoNotification]
  );

  const fetchSupabaseData = useCallback(async () => {
    if (!supabaseEnabled) return;
    const supabase = createSupabaseBrowserClient();

    const [
      { data: eqRows },
      { data: projectRows },
      { data: loanRows },
      notifRes,
    ] = await Promise.all([
      supabase
        .from("equipment")
        .select("*")
        .order("category", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("loans")
        .select(
          "*, equipment:equipment_id (name, asset_number, serial_number, category, image_url)"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    if (eqRows) {
      setEquipment(
        eqRows.map((row) => ({
          ...row,
          asset_number: row.asset_number || "",
          serial_number: row.serial_number || "",
          storage_location: row.storage_location || "",
          image_url:
            row.image_url ||
            CATEGORY_DEFAULT_IMAGES[row.category as EquipmentItem["category"]],
          notes: row.notes || "",
        }))
      );
    }

    if (projectRows) {
      setProjects(projectRows as ProjectRecord[]);
    }

    if (loanRows) {
      setLoans(
        (loanRows as SupabaseLoanRow[]).map((row) => ({
          id: row.id,
          project_id: row.project_id ?? null,
          project_title: row.project_title ?? "",
          equipment_id: row.equipment_id,
          equipment_name: row.equipment?.name ?? "Equipment",
          equipment_asset_number: row.equipment?.asset_number ?? "",
          equipment_serial: row.equipment?.serial_number ?? "",
          equipment_category: row.equipment?.category ?? "Camera",
          equipment_image:
            row.equipment?.image_url ||
            CATEGORY_DEFAULT_IMAGES[row.equipment?.category ?? "Camera"],
          user_id: row.user_id,
          used_by_name: row.used_by_name,
          requested_by_name: row.requested_by_name,
          requester_department: row.requester_department,
          start_date: row.start_date,
          end_date: row.end_date,
          project_notes: row.project_notes,
          status: row.status,
          reviewed_by: row.reviewed_by,
          reviewed_by_name: row.reviewed_by_name,
          reviewed_at: row.reviewed_at,
          rejection_reason: row.rejection_reason,
          return_requested_at: row.return_requested_at ?? null,
          return_request_notes: row.return_request_notes ?? null,
          returned_at: row.returned_at,
          return_condition: row.return_condition,
          return_notes: row.return_notes,
          created_at: row.created_at,
        }))
      );
    }

    if (!notifRes.error && notifRes.data) {
      setStoredNotifications(notifRes.data as NotificationRecord[]);
    }
  }, [supabaseEnabled]);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const savedReadReminders = window.localStorage.getItem(
          STORAGE_KEYS.readReminders
        );
        if (savedReadReminders && active) {
          setReadReminderIds(
            JSON.parse(savedReadReminders) as Record<string, boolean>
          );
        }
      } catch {
        // Ignore corrupted reminder state
      }

      if (!supabaseEnabled) {
        try {
          const savedUser = window.localStorage.getItem(STORAGE_KEYS.user);
          const savedEq = window.localStorage.getItem(STORAGE_KEYS.equipment);
          const savedProjects = window.localStorage.getItem(
            STORAGE_KEYS.projects
          );
          const savedLoans = window.localStorage.getItem(STORAGE_KEYS.loans);
          const savedNotifs = window.localStorage.getItem(
            STORAGE_KEYS.notifications
          );

          const initialEq = savedEq
            ? (JSON.parse(savedEq) as EquipmentItem[])
            : buildInitialDemoEquipment();
          const initialProjects = savedProjects
            ? (JSON.parse(savedProjects) as ProjectRecord[])
            : [];
          const initialLoans = savedLoans
            ? (JSON.parse(savedLoans) as LoanRecord[])
            : buildInitialDemoLoans();
          const initialNotifs = savedNotifs
            ? (JSON.parse(savedNotifs) as NotificationRecord[])
            : [];

          if (!savedEq) {
            window.localStorage.setItem(
              STORAGE_KEYS.equipment,
              JSON.stringify(initialEq)
            );
          }
          if (!savedProjects) {
            window.localStorage.setItem(
              STORAGE_KEYS.projects,
              JSON.stringify(initialProjects)
            );
          }
          if (!savedLoans) {
            window.localStorage.setItem(
              STORAGE_KEYS.loans,
              JSON.stringify(initialLoans)
            );
          }

          if (active) {
            setEquipment(initialEq);
            setProjects(initialProjects);
            setLoans(initialLoans);
            setStoredNotifications(initialNotifs);
            if (savedUser) {
              setUser(JSON.parse(savedUser) as UserProfile);
            }
          }
        } catch {
          if (active) {
            setEquipment(buildInitialDemoEquipment());
            setProjects([]);
            setLoans(buildInitialDemoLoans());
            setStoredNotifications([]);
          }
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (authUser && active) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", authUser.id)
          .single();

        if (profile && active) {
          setUser({
            id: profile.id,
            email: profile.email,
            full_name: profile.full_name,
            department: profile.department,
            role: profile.role,
            avatar_initials:
              profile.avatar_initials ||
              profile.full_name.slice(0, 2).toUpperCase(),
          });
        }
        await fetchSupabaseData();
      }
      if (active) setLoading(false);
    }

    init();

    if (supabaseEnabled) {
      const supabase = createSupabaseBrowserClient();
      const channel = supabase
        .channel("nr-gear-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "equipment" },
          () => {
            fetchSupabaseData();
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "projects" },
          () => {
            fetchSupabaseData();
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "loans" },
          () => {
            fetchSupabaseData();
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications" },
          () => {
            fetchSupabaseData();
          }
        )
        .subscribe();

      return () => {
        active = false;
        supabase.removeChannel(channel);
      };
    }

    return () => {
      active = false;
    };
  }, [supabaseEnabled, fetchSupabaseData]);

  // Combined live reminders (overdue / due today / H-1 tomorrow) + persisted notifications for the signed-in user
  const notifications = useMemo(() => {
    if (!user) return [];
    const reminders = buildDueReminderNotifications(
      user,
      loans,
      readReminderIds
    );
    const mine = storedNotifications
      .filter((n) => n.recipient_id === user.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    // Unread reminders float to top, followed by chronological notifications & read reminders
    const unreadReminders = reminders.filter((r) => !r.is_read);
    const readReminders = reminders.filter((r) => r.is_read);
    return [...unreadReminders, ...mine, ...readReminders];
  }, [user, loans, storedNotifications, readReminderIds]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!user) return;
      if (notificationId.startsWith("rem-")) {
        persistReadReminders({ ...readReminderIds, [notificationId]: true });
        return;
      }

      if (!supabaseEnabled) {
        persistDemoNotifications(
          storedNotifications.map((n) =>
            n.id === notificationId ? { ...n, is_read: true } : n
          )
        );
        return;
      }

      setStoredNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
      const supabase = createSupabaseBrowserClient();
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId)
        .eq("recipient_id", user.id);
    },
    [
      user,
      supabaseEnabled,
      storedNotifications,
      readReminderIds,
      persistDemoNotifications,
      persistReadReminders,
    ]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!user) return;
    const reminderUpdates: Record<string, boolean> = { ...readReminderIds };
    notifications.forEach((n) => {
      if (n.is_reminder) reminderUpdates[n.id] = true;
    });
    persistReadReminders(reminderUpdates);

    if (!supabaseEnabled) {
      persistDemoNotifications(
        storedNotifications.map((n) =>
          n.recipient_id === user.id ? { ...n, is_read: true } : n
        )
      );
      return;
    }

    setStoredNotifications((prev) =>
      prev.map((n) => (n.recipient_id === user.id ? { ...n, is_read: true } : n))
    );
    const supabase = createSupabaseBrowserClient();
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_id", user.id)
      .eq("is_read", false);
  }, [
    user,
    notifications,
    storedNotifications,
    readReminderIds,
    supabaseEnabled,
    persistDemoNotifications,
    persistReadReminders,
  ]);

  const clearReadNotifications = useCallback(async () => {
    if (!user) return;
    if (!supabaseEnabled) {
      persistDemoNotifications(
        storedNotifications.filter(
          (n) => !(n.recipient_id === user.id && n.is_read)
        )
      );
      return;
    }

    setStoredNotifications((prev) =>
      prev.filter((n) => !(n.recipient_id === user.id && n.is_read))
    );
    const supabase = createSupabaseBrowserClient();
    await supabase
      .from("notifications")
      .delete()
      .eq("recipient_id", user.id)
      .eq("is_read", true);
  }, [user, storedNotifications, supabaseEnabled, persistDemoNotifications]);

  const refreshData = useCallback(async () => {
    if (supabaseEnabled) {
      await fetchSupabaseData();
    }
  }, [supabaseEnabled, fetchSupabaseData]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      const normalized = email.trim().toLowerCase();

      if (!isAllowedWorkEmail(normalized)) {
        return {
          ok: false,
          error: `Only @${ALLOWED_EMAIL_DOMAIN} work email addresses are allowed.`,
        };
      }

      if (!supabaseEnabled) {
        const found = DEMO_ACCOUNTS.find(
          (acc) => acc.email.toLowerCase() === normalized
        );
        let storedPasswords: Record<string, string> = {};
        try {
          const raw = window.localStorage.getItem(STORAGE_KEYS.passwords);
          if (raw) storedPasswords = JSON.parse(raw) as Record<string, string>;
        } catch {
          storedPasswords = {};
        }
        const expectedPassword =
          found ? (storedPasswords[found.email.toLowerCase()] ?? found.password) : null;

        if (!found || expectedPassword !== password) {
          return {
            ok: false,
            error: "Invalid staff email or password.",
          };
        }
        const profile: UserProfile = {
          id: found.id,
          email: found.email,
          full_name: found.full_name,
          department: found.department,
          role: found.role,
          avatar_initials: found.avatar_initials,
        };
        setUser(profile);
        window.localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(profile));
        pushToast("success", `Welcome back, ${profile.full_name}`);
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
      });

      if (error || !data.user) {
        return {
          ok: false,
          error: error?.message || "Sign in failed. Please check your credentials.",
        };
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .single();

      if (profile) {
        setUser({
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          department: profile.department,
          role: profile.role,
          avatar_initials:
            profile.avatar_initials ||
            profile.full_name.slice(0, 2).toUpperCase(),
        });
      }

      await fetchSupabaseData();
      pushToast("success", "Signed in to NR Gear.");
      return { ok: true };
    },
    [supabaseEnabled, fetchSupabaseData, pushToast]
  );

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<ActionResult> => {
      if (!user) {
        return { ok: false, error: "Please sign in first." };
      }
      if (!currentPassword) {
        return { ok: false, error: "Current password is required." };
      }
      if (newPassword.length < 8) {
        return {
          ok: false,
          error: "New password must be at least 8 characters long.",
        };
      }
      if (newPassword === currentPassword) {
        return {
          ok: false,
          error: "New password must be different from your current password.",
        };
      }

      if (!supabaseEnabled) {
        const normalized = user.email.toLowerCase();
        const account = DEMO_ACCOUNTS.find(
          (a) => a.email.toLowerCase() === normalized
        );
        let storedPasswords: Record<string, string> = {};
        try {
          const raw = window.localStorage.getItem(STORAGE_KEYS.passwords);
          if (raw) storedPasswords = JSON.parse(raw) as Record<string, string>;
        } catch {
          storedPasswords = {};
        }
        const expected =
          storedPasswords[normalized] ?? account?.password ?? "";
        if (currentPassword !== expected) {
          return { ok: false, error: "Current password is incorrect." };
        }
        storedPasswords[normalized] = newPassword;
        window.localStorage.setItem(
          STORAGE_KEYS.passwords,
          JSON.stringify(storedPasswords)
        );
        pushToast("success", "Password updated successfully.");
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (verifyError) {
        return { ok: false, error: "Current password is incorrect." };
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateError) {
        return { ok: false, error: updateError.message };
      }

      pushToast("success", "Password updated successfully.");
      return { ok: true };
    },
    [user, supabaseEnabled, pushToast]
  );

  const signOut = useCallback(async () => {
    if (supabaseEnabled) {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.user);
    }
    setUser(null);
    pushToast("info", "You have been signed out.");
  }, [supabaseEnabled, pushToast]);

  const switchDemoAccount = useCallback(
    (email: string) => {
      if (supabaseEnabled) return;
      const found = DEMO_ACCOUNTS.find((a) => a.email === email);
      if (!found) return;
      const profile: UserProfile = {
        id: found.id,
        email: found.email,
        full_name: found.full_name,
        department: found.department,
        role: found.role,
        avatar_initials: found.avatar_initials,
      };
      setUser(profile);
      window.localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(profile));
      pushToast(
        "info",
        `Switched to ${profile.full_name} (${profile.role === "admin" ? "Admin" : "User"})`
      );
    },
    [supabaseEnabled, pushToast]
  );

  const resetDemoData = useCallback(() => {
    if (supabaseEnabled) return;
    const eq = buildInitialDemoEquipment();
    const ln = buildInitialDemoLoans();
    persistDemoEquipment(eq);
    persistDemoProjects([]);
    persistDemoLoans(ln);
    persistDemoNotifications([]);
    persistReadReminders({});
    window.localStorage.removeItem(STORAGE_KEYS.passwords);
    pushToast("info", "Demo data reset to initial state.");
  }, [
    supabaseEnabled,
    persistDemoEquipment,
    persistDemoProjects,
    persistDemoLoans,
    persistDemoNotifications,
    persistReadReminders,
    pushToast,
  ]);

  const submitProject = useCallback(
    async (input: CreateProjectInput): Promise<ActionResult> => {
      if (!user) return { ok: false, error: "Authentication required." };
      if (!input.title.trim()) {
        return { ok: false, error: "Project name is required." };
      }
      if (!input.description.trim()) {
        return { ok: false, error: "Project description is required." };
      }
      if (!input.used_by_name.trim()) {
        return {
          ok: false,
          error: "Please specify who will use this equipment.",
        };
      }
      if (!input.start_date || !input.end_date) {
        return { ok: false, error: "Start date and return date are required." };
      }
      if (input.end_date < input.start_date) {
        return {
          ok: false,
          error: "Return date cannot be earlier than start date.",
        };
      }
      const uniqueIds = Array.from(new Set(input.equipment_ids));
      if (uniqueIds.length === 0) {
        return {
          ok: false,
          error: "Select at least 1 equipment item for this project.",
        };
      }

      const selectedItems: EquipmentItem[] = [];
      for (const eqId of uniqueIds) {
        const target = equipment.find((e) => e.id === eqId);
        if (!target) {
          return { ok: false, error: "One of the selected items was not found." };
        }
        const avail = checkEquipmentAvailabilityForDates(
          target,
          loans,
          input.start_date,
          input.end_date
        );
        if (!avail.available) {
          return {
            ok: false,
            error: `${target.name} is unavailable for these dates (${avail.reason}).`,
          };
        }
        selectedItems.push(target);
      }

      const cleanTitle = input.title.trim();
      const cleanDesc = input.description.trim();
      const cleanUsedBy = input.used_by_name.trim();

      if (!supabaseEnabled) {
        const now = new Date().toISOString();
        const projectId = `proj-${Date.now()}`;
        const newProject: ProjectRecord = {
          id: projectId,
          title: cleanTitle,
          description: cleanDesc,
          user_id: user.id,
          used_by_name: cleanUsedBy,
          requested_by_name: user.full_name,
          requester_department: user.department,
          start_date: input.start_date,
          end_date: input.end_date,
          created_at: now,
        };
        const newLoans: LoanRecord[] = selectedItems.map((target, idx) => ({
          id: `loan-${Date.now()}-${idx}`,
          project_id: projectId,
          project_title: cleanTitle,
          equipment_id: target.id,
          equipment_name: target.name,
          equipment_asset_number: target.asset_number,
          equipment_serial: target.serial_number,
          equipment_category: target.category,
          equipment_image: target.image_url,
          user_id: user.id,
          used_by_name: cleanUsedBy,
          requested_by_name: user.full_name,
          requester_department: user.department,
          start_date: input.start_date,
          end_date: input.end_date,
          project_notes: cleanDesc,
          status: "Pending Approval",
          reviewed_by: null,
          reviewed_by_name: null,
          reviewed_at: null,
          rejection_reason: null,
          return_requested_at: null,
          return_request_notes: null,
          returned_at: null,
          return_condition: null,
          return_notes: null,
          created_at: now,
        }));
        persistDemoProjects([newProject, ...projects]);
        persistDemoLoans([...newLoans, ...loans]);
        notifyDemoAdmins({
          type: "project_submitted",
          title: `New Project Request: ${cleanTitle}`,
          message: `${cleanUsedBy} submitted a project (${input.start_date} – ${input.end_date}) with ${selectedItems.length} item(s).`,
          link: "/admin",
          project_id: projectId,
          actor_name: user.full_name,
        });
        pushToast(
          "success",
          `Project "${cleanTitle}" (${selectedItems.length} items) submitted for approval.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { data: createdProject, error: projError } = await supabase
        .from("projects")
        .insert({
          title: cleanTitle,
          description: cleanDesc,
          user_id: user.id,
          used_by_name: cleanUsedBy,
          requested_by_name: user.full_name,
          requester_department: user.department,
          start_date: input.start_date,
          end_date: input.end_date,
        })
        .select("id")
        .single();

      if (projError || !createdProject) {
        return {
          ok: false,
          error:
            projError?.message ||
            "Failed to create project. Make sure migration_v2_projects.sql has been run in Supabase.",
        };
      }

      const loanInserts = selectedItems.map((target) => ({
        project_id: createdProject.id,
        project_title: cleanTitle,
        equipment_id: target.id,
        user_id: user.id,
        used_by_name: cleanUsedBy,
        requested_by_name: user.full_name,
        requester_department: user.department,
        start_date: input.start_date,
        end_date: input.end_date,
        project_notes: cleanDesc,
        status: "Pending Approval",
      }));

      const { error: loansError } = await supabase
        .from("loans")
        .insert(loanInserts);

      if (loansError) {
        return { ok: false, error: loansError.message };
      }

      await fetchSupabaseData();
      pushToast(
        "success",
        `Project "${cleanTitle}" (${selectedItems.length} items) submitted for approval.`
      );
      return { ok: true };
    },
    [
      user,
      equipment,
      projects,
      loans,
      supabaseEnabled,
      persistDemoProjects,
      persistDemoLoans,
      notifyDemoAdmins,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const requestLoan = useCallback(
    async (input: CreateLoanInput): Promise<ActionResult> => {
      return submitProject({
        title: input.project_title?.trim() || "Equipment Request",
        description: input.project_notes,
        used_by_name: input.used_by_name,
        start_date: input.start_date,
        end_date: input.end_date,
        equipment_ids: [input.equipment_id],
      });
    },
    [submitProject]
  );

  const approveLoan = useCallback(
    async (loanId: string): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const loan = loans.find((l) => l.id === loanId);
        if (!loan) return { ok: false, error: "Request not found." };
        const equip = equipment.find((e) => e.id === loan.equipment_id);
        if (!equip || equip.status === "Maintenance") {
          return {
            ok: false,
            error: "Equipment is under Maintenance and cannot be approved.",
          };
        }

        const conflict = loans.find(
          (l) =>
            l.id !== loan.id &&
            l.equipment_id === loan.equipment_id &&
            (l.status === "Approved" || l.status === "Return Requested") &&
            dateRangesOverlap(
              loan.start_date,
              loan.end_date,
              l.start_date,
              l.end_date
            )
        );
        if (conflict) {
          return {
            ok: false,
            error: `Date conflict: already booked by ${conflict.used_by_name} (${conflict.start_date} – ${conflict.end_date}).`,
          };
        }

        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                status: "Approved" as const,
                reviewed_by: user.id,
                reviewed_by_name: user.full_name,
                reviewed_at: now,
              }
            : l
        );
        const nextEq = syncDemoEquipmentWithLoans(equipment, nextLoans);
        persistDemoLoans(nextLoans);
        persistDemoEquipment(nextEq);
        pushDemoNotification({
          recipient_id: loan.user_id,
          type: "loan_approved",
          title: `Equipment Approved: ${equip.name}`,
          message: `${user.full_name} approved ${equip.name} for "${loan.project_title || "your project"}" (${loan.start_date} – ${loan.end_date}).`,
          link: "/pemakaian",
          project_id: loan.project_id,
          loan_id: loan.id,
          actor_name: user.full_name,
        });
        pushToast("success", `Approved: ${equip.name} for ${loan.used_by_name}.`);
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("approve_loan", {
        p_loan_id: loanId,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", "Item approved.");
      return { ok: true };
    },
    [
      user,
      loans,
      equipment,
      supabaseEnabled,
      persistDemoLoans,
      persistDemoEquipment,
      pushDemoNotification,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const rejectLoan = useCallback(
    async (loanId: string, reason?: string): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const target = loans.find((l) => l.id === loanId);
        const finalReason =
          reason?.trim() || "Schedule conflict or gear reserved for studio.";
        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                status: "Rejected" as const,
                reviewed_by: user.id,
                reviewed_by_name: user.full_name,
                reviewed_at: now,
                rejection_reason: finalReason,
              }
            : l
        );
        persistDemoLoans(nextLoans);
        if (target) {
          pushDemoNotification({
            recipient_id: target.user_id,
            type: "loan_rejected",
            title: `Equipment Rejected: ${target.equipment_name}`,
            message: `${user.full_name} rejected ${target.equipment_name} for "${target.project_title || "your project"}". Reason: ${finalReason}`,
            link: "/pemakaian",
            project_id: target.project_id,
            loan_id: target.id,
            actor_name: user.full_name,
          });
        }
        pushToast("info", "Item request rejected.");
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("reject_loan", {
        p_loan_id: loanId,
        p_reason: reason?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("info", "Item request rejected.");
      return { ok: true };
    },
    [
      user,
      loans,
      supabaseEnabled,
      persistDemoLoans,
      pushDemoNotification,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const approveProjectAll = useCallback(
    async (projectId: string): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const pendingItems = loans.filter(
          (l) => l.project_id === projectId && l.status === "Pending Approval"
        );
        if (pendingItems.length === 0) {
          return { ok: false, error: "No pending items left in this project." };
        }
        for (const item of pendingItems) {
          const equip = equipment.find((e) => e.id === item.equipment_id);
          if (!equip || equip.status === "Maintenance") {
            return {
              ok: false,
              error: `${item.equipment_name} is in Maintenance and cannot be approved.`,
            };
          }
          const conflict = loans.find(
            (l) =>
              l.id !== item.id &&
              l.equipment_id === item.equipment_id &&
              (l.status === "Approved" || l.status === "Return Requested") &&
              dateRangesOverlap(
                item.start_date,
                item.end_date,
                l.start_date,
                l.end_date
              )
          );
          if (conflict) {
            return {
              ok: false,
              error: `Conflict on ${item.equipment_name}: already booked by ${conflict.used_by_name}.`,
            };
          }
        }

        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.project_id === projectId && l.status === "Pending Approval"
            ? {
                ...l,
                status: "Approved" as const,
                reviewed_by: user.id,
                reviewed_by_name: user.full_name,
                reviewed_at: now,
              }
            : l
        );
        const nextEq = syncDemoEquipmentWithLoans(equipment, nextLoans);
        persistDemoLoans(nextLoans);
        persistDemoEquipment(nextEq);
        const first = pendingItems[0];
        pushDemoNotification({
          recipient_id: first.user_id,
          type: "loan_approved",
          title: `Project Approved: ${first.project_title || "Project"}`,
          message: `${user.full_name} approved all ${pendingItems.length} item(s) for "${first.project_title || "your project"}" (${first.start_date} – ${first.end_date}).`,
          link: "/pemakaian",
          project_id: projectId,
          actor_name: user.full_name,
        });
        pushToast(
          "success",
          `Approved all ${pendingItems.length} pending items in project.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("approve_project_all", {
        p_project_id: projectId,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", "All pending items in project approved.");
      return { ok: true };
    },
    [
      user,
      loans,
      equipment,
      supabaseEnabled,
      persistDemoLoans,
      persistDemoEquipment,
      pushDemoNotification,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const rejectProjectAll = useCallback(
    async (projectId: string, reason?: string): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const pendingItems = loans.filter(
          (l) => l.project_id === projectId && l.status === "Pending Approval"
        );
        const finalReason =
          reason?.trim() || "Project request rejected by admin.";
        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.project_id === projectId && l.status === "Pending Approval"
            ? {
                ...l,
                status: "Rejected" as const,
                reviewed_by: user.id,
                reviewed_by_name: user.full_name,
                reviewed_at: now,
                rejection_reason: finalReason,
              }
            : l
        );
        persistDemoLoans(nextLoans);
        if (pendingItems.length > 0) {
          const first = pendingItems[0];
          pushDemoNotification({
            recipient_id: first.user_id,
            type: "loan_rejected",
            title: `Project Rejected: ${first.project_title || "Project"}`,
            message: `${user.full_name} rejected ${pendingItems.length} item(s) in "${first.project_title || "your project"}". Reason: ${finalReason}`,
            link: "/pemakaian",
            project_id: projectId,
            actor_name: user.full_name,
          });
        }
        pushToast("info", "All pending items in project rejected.");
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("reject_project_all", {
        p_project_id: projectId,
        p_reason: reason?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("info", "All pending items in project rejected.");
      return { ok: true };
    },
    [
      user,
      loans,
      supabaseEnabled,
      persistDemoLoans,
      pushDemoNotification,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const requestReturn = useCallback(
    async (loanId: string, notes?: string): Promise<ActionResult> => {
      if (!user) return { ok: false, error: "Authentication required." };

      if (!supabaseEnabled) {
        const loan = loans.find((l) => l.id === loanId);
        if (!loan || loan.status !== "Approved") {
          return { ok: false, error: "Active approved item not found." };
        }
        if (loan.user_id !== user.id && user.role !== "admin") {
          return { ok: false, error: "You can only return your own items." };
        }
        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                status: "Return Requested" as const,
                return_requested_at: now,
                return_request_notes: notes?.trim() || null,
              }
            : l
        );
        persistDemoLoans(nextLoans);
        notifyDemoAdmins({
          type: "return_requested",
          title: `Return Inspection Needed: ${loan.equipment_name}`,
          message: `${loan.used_by_name} submitted return of ${loan.equipment_name} (${loan.project_title || "Project"}). Please inspect condition.`,
          link: "/admin?tab=returns",
          project_id: loan.project_id,
          loan_id: loan.id,
          actor_name: user.full_name,
        });
        pushToast(
          "success",
          `Return submitted for ${loan.equipment_name}. Waiting for Admin inspection.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("request_return", {
        p_loan_id: loanId,
        p_notes: notes?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", "Return submitted! Waiting for Admin inspection.");
      return { ok: true };
    },
    [
      user,
      loans,
      supabaseEnabled,
      persistDemoLoans,
      notifyDemoAdmins,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const requestProjectReturn = useCallback(
    async (projectId: string, notes?: string): Promise<ActionResult> => {
      if (!user) return { ok: false, error: "Authentication required." };

      if (!supabaseEnabled) {
        const targets = loans.filter(
          (l) =>
            l.project_id === projectId &&
            l.status === "Approved" &&
            (l.user_id === user.id || user.role === "admin")
        );
        if (targets.length === 0) {
          return { ok: false, error: "No active approved items to return." };
        }
        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.project_id === projectId &&
          l.status === "Approved" &&
          (l.user_id === user.id || user.role === "admin")
            ? {
                ...l,
                status: "Return Requested" as const,
                return_requested_at: now,
                return_request_notes: notes?.trim() || null,
              }
            : l
        );
        persistDemoLoans(nextLoans);
        const first = targets[0];
        notifyDemoAdmins({
          type: "return_requested",
          title: `Return Inspection Needed: ${first.project_title || "Project"}`,
          message: `${first.used_by_name} submitted return for ${targets.length} item(s). Please inspect completeness & condition.`,
          link: "/admin?tab=returns",
          project_id: projectId,
          actor_name: user.full_name,
        });
        pushToast(
          "success",
          `Return submitted for ${targets.length} items. Waiting for Admin inspection.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("request_project_return", {
        p_project_id: projectId,
        p_notes: notes?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast(
        "success",
        "Project equipment return submitted! Waiting for Admin inspection."
      );
      return { ok: true };
    },
    [
      user,
      loans,
      supabaseEnabled,
      persistDemoLoans,
      notifyDemoAdmins,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const changeProjectDates = useCallback(
    async (input: ChangeProjectDatesInput): Promise<ActionResult> => {
      if (!user) return { ok: false, error: "Please sign in first." };
      if (!input.start_date || !input.end_date || input.end_date < input.start_date) {
        return { ok: false, error: "End date must be on or after start date." };
      }

      const uniqueIds = Array.from(new Set(input.equipment_ids));
      if (uniqueIds.length === 0) {
        return {
          ok: false,
          error: "Please select at least one available equipment item for the new dates.",
        };
      }

      const eqMap = new Map(equipment.map((e) => [e.id, e]));
      for (const eqId of uniqueIds) {
        const item = eqMap.get(eqId);
        if (!item) {
          return { ok: false, error: "One of the selected items was not found." };
        }
        const avail = checkEquipmentAvailabilityForDates(
          item,
          loans,
          input.start_date,
          input.end_date,
          { excludeProjectId: input.project_id }
        );
        if (!avail.available) {
          return {
            ok: false,
            error: `${item.name} is unavailable on the new dates (${avail.reason}).`,
          };
        }
      }

      if (!supabaseEnabled) {
        const proj = projects.find((p) => p.id === input.project_id);
        if (!proj) return { ok: false, error: "Project not found." };
        if (proj.user_id !== user.id && user.role !== "admin") {
          return { ok: false, error: "You can only change dates on your own projects." };
        }

        const now = new Date().toISOString();
        const reasonTrim = input.reason?.trim() || "";
        const rescheduleTag = `[Date Changed: ${proj.start_date} – ${proj.end_date} -> ${input.start_date} – ${input.end_date}${reasonTrim ? ` · ${reasonTrim}` : ""}]`;
        const nextDesc = `${proj.description.trim()}\n${rescheduleTag}`;

        const nextProjects = projects.map((p) =>
          p.id === input.project_id
            ? {
                ...p,
                start_date: input.start_date,
                end_date: input.end_date,
                description: nextDesc,
              }
            : p
        );

        const selectedSet = new Set(uniqueIds);
        const existingActiveEqIds = new Set<string>();
        let removedCount = 0;

        const updatedLoans: LoanRecord[] = loans.map((l) => {
          if (
            l.project_id === input.project_id &&
            (l.status === "Pending Approval" || l.status === "Approved")
          ) {
            if (selectedSet.has(l.equipment_id)) {
              existingActiveEqIds.add(l.equipment_id);
              return {
                ...l,
                start_date: input.start_date,
                end_date: input.end_date,
                project_notes: nextDesc,
                status: "Pending Approval" as const,
                reviewed_by: null,
                reviewed_by_name: null,
                reviewed_at: null,
                rejection_reason: null,
              };
            }
            removedCount += 1;
            return {
              ...l,
              status: "Rejected" as const,
              rejection_reason: `Removed during date change to ${input.start_date} – ${input.end_date} (unavailable or deselected).`,
            };
          }
          return l;
        });

        const addedLoans: LoanRecord[] = [];
        uniqueIds.forEach((eqId, idx) => {
          if (existingActiveEqIds.has(eqId)) return;
          const item = eqMap.get(eqId);
          if (!item) return;
          addedLoans.push({
            id: `loan-${Date.now()}-${idx}`,
            project_id: proj.id,
            project_title: proj.title,
            equipment_id: item.id,
            equipment_name: item.name,
            equipment_asset_number: item.asset_number,
            equipment_serial: item.serial_number,
            equipment_category: item.category,
            equipment_image: item.image_url,
            user_id: proj.user_id,
            used_by_name: proj.used_by_name,
            requested_by_name: proj.requested_by_name,
            requester_department: proj.requester_department,
            start_date: input.start_date,
            end_date: input.end_date,
            project_notes: nextDesc,
            status: "Pending Approval",
            reviewed_by: null,
            reviewed_by_name: null,
            reviewed_at: null,
            rejection_reason: null,
            return_requested_at: null,
            return_request_notes: null,
            returned_at: null,
            return_condition: null,
            return_notes: null,
            created_at: now,
          });
        });

        const nextLoans = [...addedLoans, ...updatedLoans];
        const nextEq = syncDemoEquipmentWithLoans(equipment, nextLoans);

        persistDemoProjects(nextProjects);
        persistDemoLoans(nextLoans);
        persistDemoEquipment(nextEq);

        notifyDemoAdmins({
          type: "date_changed",
          title: `Schedule Change: ${proj.title}`,
          message: `${proj.used_by_name} rescheduled "${proj.title}" to ${input.start_date} – ${input.end_date} (${uniqueIds.length} item(s)). Needs re-approval.`,
          link: "/admin",
          project_id: proj.id,
          actor_name: user.full_name,
        });

        pushToast(
          "success",
          `Date change submitted for "${proj.title}" (${uniqueIds.length} item${uniqueIds.length > 1 ? "s" : ""}${removedCount > 0 ? `, ${removedCount} removed` : ""}). Sent to Admin for approval.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("change_project_dates", {
        p_project_id: input.project_id,
        p_start_date: input.start_date,
        p_end_date: input.end_date,
        p_equipment_ids: uniqueIds,
        p_reason: input.reason?.trim() || null,
      });

      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast(
        "success",
        "Project date change submitted! Waiting for Admin approval."
      );
      return { ok: true };
    },
    [
      user,
      equipment,
      projects,
      loans,
      supabaseEnabled,
      persistDemoProjects,
      persistDemoLoans,
      persistDemoEquipment,
      notifyDemoAdmins,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const confirmReturn = useCallback(
    async (input: ConfirmReturnInput): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const loan = loans.find((l) => l.id === input.loan_id);
        if (
          !loan ||
          (loan.status !== "Approved" && loan.status !== "Return Requested")
        ) {
          return { ok: false, error: "Active checkout record not found." };
        }
        const now = new Date().toISOString();

        const nextLoans = loans.map((l) =>
          l.id === input.loan_id
            ? {
                ...l,
                status: "Returned" as const,
                returned_at: now,
                return_condition: input.condition,
                return_notes:
                  input.return_notes.trim() ||
                  "Returned and inspected by admin.",
              }
            : l
        );

        const updatedEq = equipment.map((e) =>
          e.id === loan.equipment_id
            ? {
                ...e,
                condition: input.condition,
                status: input.mark_maintenance
                  ? ("Maintenance" as const)
                  : ("Available" as const),
                current_user_id: null,
                current_user_name: null,
                updated_at: now,
              }
            : e
        );
        const nextEq = input.mark_maintenance
          ? updatedEq
          : syncDemoEquipmentWithLoans(updatedEq, nextLoans);

        persistDemoLoans(nextLoans);
        persistDemoEquipment(nextEq);
        pushDemoNotification({
          recipient_id: loan.user_id,
          type: "return_approved",
          title: `Return Verified: ${loan.equipment_name}`,
          message: `${user.full_name} inspected & approved return of ${loan.equipment_name} (Condition: ${input.condition}).`,
          link: "/pemakaian",
          project_id: loan.project_id,
          loan_id: loan.id,
          actor_name: user.full_name,
        });
        pushToast(
          "success",
          `${loan.equipment_name} return approved (${input.mark_maintenance ? "Maintenance" : "Available"}).`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("confirm_return", {
        p_loan_id: input.loan_id,
        p_condition: input.condition,
        p_return_notes: input.return_notes.trim() || null,
        p_mark_maintenance: input.mark_maintenance,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", "Equipment return approved and inventory updated.");
      return { ok: true };
    },
    [
      user,
      loans,
      equipment,
      supabaseEnabled,
      persistDemoLoans,
      persistDemoEquipment,
      pushDemoNotification,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const uploadEquipmentImage = useCallback(
    async (file: File): Promise<UploadResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }
      if (!file.type.startsWith("image/")) {
        return { ok: false, error: "Please select a valid image file (JPG, PNG, WebP)." };
      }
      if (file.size > 8 * 1024 * 1024) {
        return { ok: false, error: "Image must be smaller than 8 MB." };
      }

      try {
        if (!supabaseEnabled) {
          const dataUrl = await compressImageToDataUrl(file, 720, 0.82);
          return { ok: true, url: dataUrl };
        }

        const supabase = createSupabaseBrowserClient();
        const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `gear/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("equipment-images")
          .upload(path, file, { upsert: true, contentType: file.type });

        if (uploadError) {
          return { ok: false, error: uploadError.message };
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from("equipment-images").getPublicUrl(path);

        return { ok: true, url: publicUrl };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Image upload failed.",
        };
      }
    },
    [user, supabaseEnabled]
  );

  const addEquipment = useCallback(
    async (input: CreateEquipmentInput): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }
      if (!input.name.trim()) {
        return { ok: false, error: "Equipment name is required." };
      }

      const normalizedAsset = (input.asset_number ?? "").trim().toUpperCase();
      const normalizedSerial = (input.serial_number ?? "").trim().toUpperCase();

      if (
        normalizedAsset &&
        equipment.some(
          (e) => e.asset_number.trim().toUpperCase() === normalizedAsset
        )
      ) {
        return {
          ok: false,
          error: `Assets number ${normalizedAsset} already exists in inventory.`,
        };
      }

      if (
        normalizedSerial &&
        equipment.some(
          (e) => e.serial_number.trim().toUpperCase() === normalizedSerial
        )
      ) {
        return {
          ok: false,
          error: `Serial number ${normalizedSerial} already exists in inventory.`,
        };
      }

      const imageUrl =
        input.image_url?.trim() || CATEGORY_DEFAULT_IMAGES[input.category];
      const normalizedLocation = input.storage_location.trim();

      if (!supabaseEnabled) {
        const now = new Date().toISOString();
        const item: EquipmentItem = {
          id: `eq-${Date.now()}`,
          name: input.name.trim(),
          asset_number: normalizedAsset,
          serial_number: normalizedSerial,
          category: input.category,
          condition: input.condition,
          status: input.status,
          current_user_id: null,
          current_user_name: null,
          image_url: imageUrl,
          storage_location: normalizedLocation,
          notes: input.notes.trim(),
          created_at: now,
          updated_at: now,
        };
        persistDemoEquipment([item, ...equipment]);
        pushToast("success", `${item.name} added to catalog.`);
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.from("equipment").insert({
        name: input.name.trim(),
        asset_number: normalizedAsset || null,
        serial_number: normalizedSerial || null,
        category: input.category,
        condition: input.condition,
        status: input.status,
        image_url: imageUrl,
        storage_location: normalizedLocation,
        notes: input.notes.trim() || null,
      });

      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", `${input.name.trim()} added to catalog.`);
      return { ok: true };
    },
    [
      user,
      equipment,
      supabaseEnabled,
      persistDemoEquipment,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const updateEquipment = useCallback(
    async (
      equipmentId: string,
      input: UpdateEquipmentInput
    ): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }
      if (!input.name.trim()) {
        return { ok: false, error: "Equipment name is required." };
      }

      const normalizedAsset = (input.asset_number ?? "").trim().toUpperCase();
      const normalizedSerial = (input.serial_number ?? "").trim().toUpperCase();

      if (
        normalizedAsset &&
        equipment.some(
          (e) =>
            e.id !== equipmentId &&
            e.asset_number.trim().toUpperCase() === normalizedAsset
        )
      ) {
        return {
          ok: false,
          error: `Assets number ${normalizedAsset} is already assigned to another item.`,
        };
      }

      if (
        normalizedSerial &&
        equipment.some(
          (e) =>
            e.id !== equipmentId &&
            e.serial_number.trim().toUpperCase() === normalizedSerial
        )
      ) {
        return {
          ok: false,
          error: `Serial number ${normalizedSerial} is already assigned to another item.`,
        };
      }

      const resolvedImage =
        input.image_url.trim() || CATEGORY_DEFAULT_IMAGES[input.category];
      const normalizedLocation = input.storage_location.trim();

      if (!supabaseEnabled) {
        const now = new Date().toISOString();
        const nextEq = equipment.map((e) => {
          if (e.id !== equipmentId) return e;
          const keepInUse = e.status === "In Use";
          const nextStatus = keepInUse ? "In Use" : input.status;
          return {
            ...e,
            name: input.name.trim(),
            asset_number: normalizedAsset,
            serial_number: normalizedSerial,
            category: input.category,
            condition: input.condition,
            status: nextStatus,
            storage_location: normalizedLocation,
            notes: input.notes.trim(),
            image_url: resolvedImage,
            current_user_id: keepInUse ? e.current_user_id : null,
            current_user_name: keepInUse ? e.current_user_name : null,
            updated_at: now,
          };
        });
        const nextLoans = loans.map((l) =>
          l.equipment_id === equipmentId
            ? {
                ...l,
                equipment_name: input.name.trim(),
                equipment_asset_number: normalizedAsset,
                equipment_serial: normalizedSerial,
                equipment_category: input.category,
                equipment_image: resolvedImage,
              }
            : l
        );
        persistDemoEquipment(nextEq);
        persistDemoLoans(nextLoans);
        pushToast("success", `${input.name.trim()} updated.`);
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const existing = equipment.find((e) => e.id === equipmentId);
      const keepInUse = existing?.status === "In Use";
      const { error } = await supabase
        .from("equipment")
        .update({
          name: input.name.trim(),
          asset_number: normalizedAsset || null,
          serial_number: normalizedSerial || null,
          category: input.category,
          condition: input.condition,
          status: keepInUse ? "In Use" : input.status,
          storage_location: normalizedLocation,
          notes: input.notes.trim() || null,
          image_url: resolvedImage,
        })
        .eq("id", equipmentId);

      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", `${input.name.trim()} updated.`);
      return { ok: true };
    },
    [
      user,
      equipment,
      loans,
      supabaseEnabled,
      persistDemoEquipment,
      persistDemoLoans,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const deleteEquipment = useCallback(
    async (equipmentId: string): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }
      const target = equipment.find((e) => e.id === equipmentId);
      if (!target) return { ok: false, error: "Equipment not found." };
      if (target.status === "In Use") {
        return {
          ok: false,
          error: "Cannot delete equipment while it is currently In Use.",
        };
      }

      if (!supabaseEnabled) {
        persistDemoEquipment(equipment.filter((e) => e.id !== equipmentId));
        pushToast("info", `${target.name} removed from inventory.`);
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("equipment")
        .delete()
        .eq("id", equipmentId);

      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("info", `${target.name} removed from inventory.`);
      return { ok: true };
    },
    [
      user,
      equipment,
      supabaseEnabled,
      persistDemoEquipment,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const updateEquipmentMeta = useCallback(
    async (
      equipmentId: string,
      patch: {
        status?: EquipmentStatus;
        condition?: EquipmentCondition;
        storage_location?: string;
        notes?: string;
      }
    ): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const now = new Date().toISOString();
        const nextEq = equipment.map((e) => {
          if (e.id !== equipmentId) return e;
          const nextStatus = patch.status ?? e.status;
          return {
            ...e,
            ...patch,
            current_user_id:
              nextStatus === "In Use" ? e.current_user_id : null,
            current_user_name:
              nextStatus === "In Use" ? e.current_user_name : null,
            updated_at: now,
          };
        });
        persistDemoEquipment(nextEq);
        pushToast("success", "Equipment status & condition updated.");
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const updatePayload: Record<string, unknown> = { ...patch };
      if (patch.status && patch.status !== "In Use") {
        updatePayload.current_user_id = null;
        updatePayload.current_user_name = null;
      }

      const { error } = await supabase
        .from("equipment")
        .update(updatePayload)
        .eq("id", equipmentId);

      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", "Equipment status & condition updated.");
      return { ok: true };
    },
    [
      user,
      equipment,
      supabaseEnabled,
      persistDemoEquipment,
      fetchSupabaseData,
      pushToast,
    ]
  );

  const value = useMemo<InventoryContextValue>(
    () => ({
      mode,
      loading,
      user,
      equipment,
      projects,
      loans,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      clearReadNotifications,
      toasts,
      dismissToast,
      pushToast,
      signIn,
      changePassword,
      signOut,
      switchDemoAccount,
      resetDemoData,
      refreshData,
      submitProject,
      changeProjectDates,
      requestLoan,
      approveLoan,
      rejectLoan,
      approveProjectAll,
      rejectProjectAll,
      requestReturn,
      requestProjectReturn,
      confirmReturn,
      uploadEquipmentImage,
      addEquipment,
      updateEquipment,
      deleteEquipment,
      updateEquipmentMeta,
    }),
    [
      mode,
      loading,
      user,
      equipment,
      projects,
      loans,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      clearReadNotifications,
      toasts,
      dismissToast,
      pushToast,
      signIn,
      changePassword,
      signOut,
      switchDemoAccount,
      resetDemoData,
      refreshData,
      submitProject,
      changeProjectDates,
      requestLoan,
      approveLoan,
      rejectLoan,
      approveProjectAll,
      rejectProjectAll,
      requestReturn,
      requestProjectReturn,
      confirmReturn,
      uploadEquipmentImage,
      addEquipment,
      updateEquipment,
      deleteEquipment,
      updateEquipmentMeta,
    ]
  );

  return (
    <InventoryContext.Provider value={value}>
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) {
    throw new Error("useInventory must be used within an InventoryProvider.");
  }
  return ctx;
}
