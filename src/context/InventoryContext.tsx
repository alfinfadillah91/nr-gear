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
  ConfirmReturnInput,
  CreateEquipmentInput,
  CreateLoanInput,
  EquipmentCondition,
  EquipmentItem,
  EquipmentStatus,
  LoanRecord,
  UpdateEquipmentInput,
  UserProfile,
} from "@/types/inventory";
import { CATEGORY_DEFAULT_IMAGES } from "@/types/inventory";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { compressImageToDataUrl } from "@/lib/image-compress";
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
  loans: LoanRecord[];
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
  requestLoan: (input: CreateLoanInput) => Promise<ActionResult>;
  approveLoan: (loanId: string) => Promise<ActionResult>;
  rejectLoan: (loanId: string, reason?: string) => Promise<ActionResult>;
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
  loans: "nr_gear_demo_loans_v4",
  passwords: "nr_gear_demo_passwords_v1",
};

const InventoryContext = createContext<InventoryContextValue | null>(null);

interface SupabaseLoanRow {
  id: string;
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

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const supabaseEnabled = isSupabaseConfigured();
  const mode: "supabase" | "demo" = supabaseEnabled ? "supabase" : "demo";

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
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

  const fetchSupabaseData = useCallback(async () => {
    if (!supabaseEnabled) return;
    const supabase = createSupabaseBrowserClient();

    const [{ data: eqRows }, { data: loanRows }] = await Promise.all([
      supabase
        .from("equipment")
        .select("*")
        .order("category", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("loans")
        .select(
          "*, equipment:equipment_id (name, asset_number, serial_number, category, image_url)"
        )
        .order("created_at", { ascending: false }),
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

    if (loanRows) {
      setLoans(
        (loanRows as SupabaseLoanRow[]).map((row) => ({
          id: row.id,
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
          returned_at: row.returned_at,
          return_condition: row.return_condition,
          return_notes: row.return_notes,
          created_at: row.created_at,
        }))
      );
    }
  }, [supabaseEnabled]);

  useEffect(() => {
    let active = true;

    async function init() {
      if (!supabaseEnabled) {
        try {
          const savedUser = window.localStorage.getItem(STORAGE_KEYS.user);
          const savedEq = window.localStorage.getItem(STORAGE_KEYS.equipment);
          const savedLoans = window.localStorage.getItem(STORAGE_KEYS.loans);

          const initialEq = savedEq
            ? (JSON.parse(savedEq) as EquipmentItem[])
            : buildInitialDemoEquipment();
          const initialLoans = savedLoans
            ? (JSON.parse(savedLoans) as LoanRecord[])
            : buildInitialDemoLoans();

          if (!savedEq) {
            window.localStorage.setItem(
              STORAGE_KEYS.equipment,
              JSON.stringify(initialEq)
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
            setLoans(initialLoans);
            if (savedUser) {
              setUser(JSON.parse(savedUser) as UserProfile);
            }
          }
        } catch {
          if (active) {
            setEquipment(buildInitialDemoEquipment());
            setLoans(buildInitialDemoLoans());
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
          { event: "*", schema: "public", table: "loans" },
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
    persistDemoLoans(ln);
    window.localStorage.removeItem(STORAGE_KEYS.passwords);
    pushToast("info", "Demo data reset to initial state.");
  }, [supabaseEnabled, persistDemoEquipment, persistDemoLoans, pushToast]);

  const requestLoan = useCallback(
    async (input: CreateLoanInput): Promise<ActionResult> => {
      if (!user) return { ok: false, error: "Authentication required." };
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
      if (!input.project_notes.trim()) {
        return {
          ok: false,
          error: "Project / purpose notes are required.",
        };
      }

      const target = equipment.find((e) => e.id === input.equipment_id);
      if (!target) {
        return { ok: false, error: "Equipment not found." };
      }
      if (target.status !== "Available") {
        return {
          ok: false,
          error: `This item is currently ${target.status} and cannot be requested.`,
        };
      }

      if (!supabaseEnabled) {
        const newLoan: LoanRecord = {
          id: `loan-${Date.now()}`,
          equipment_id: target.id,
          equipment_name: target.name,
          equipment_asset_number: target.asset_number,
          equipment_serial: target.serial_number,
          equipment_category: target.category,
          equipment_image: target.image_url,
          user_id: user.id,
          used_by_name: input.used_by_name.trim(),
          requested_by_name: user.full_name,
          requester_department: user.department,
          start_date: input.start_date,
          end_date: input.end_date,
          project_notes: input.project_notes.trim(),
          status: "Pending Approval",
          reviewed_by: null,
          reviewed_by_name: null,
          reviewed_at: null,
          rejection_reason: null,
          returned_at: null,
          return_condition: null,
          return_notes: null,
          created_at: new Date().toISOString(),
        };
        persistDemoLoans([newLoan, ...loans]);
        pushToast(
          "success",
          `Request for ${target.name} (Used by ${newLoan.used_by_name}) submitted.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.from("loans").insert({
        equipment_id: input.equipment_id,
        user_id: user.id,
        used_by_name: input.used_by_name.trim(),
        requested_by_name: user.full_name,
        requester_department: user.department,
        start_date: input.start_date,
        end_date: input.end_date,
        project_notes: input.project_notes.trim(),
        status: "Pending Approval",
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      await fetchSupabaseData();
      pushToast(
        "success",
        `Request for ${target.name} submitted (Pending Approval).`
      );
      return { ok: true };
    },
    [
      user,
      equipment,
      loans,
      supabaseEnabled,
      persistDemoLoans,
      fetchSupabaseData,
      pushToast,
    ]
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
        if (!equip || equip.status !== "Available") {
          return {
            ok: false,
            error: "Equipment is no longer available to approve.",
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
        const nextEq = equipment.map((e) =>
          e.id === loan.equipment_id
            ? {
                ...e,
                status: "In Use" as const,
                current_user_id: loan.user_id,
                current_user_name: loan.used_by_name,
                updated_at: now,
              }
            : e
        );
        persistDemoLoans(nextLoans);
        persistDemoEquipment(nextEq);
        pushToast(
          "success",
          `Approved! ${equip.name} is now In Use by ${loan.used_by_name}.`
        );
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("approve_loan", {
        p_loan_id: loanId,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("success", "Request approved and equipment status updated.");
      return { ok: true };
    },
    [
      user,
      loans,
      equipment,
      supabaseEnabled,
      persistDemoLoans,
      persistDemoEquipment,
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
        const now = new Date().toISOString();
        const nextLoans = loans.map((l) =>
          l.id === loanId
            ? {
                ...l,
                status: "Rejected" as const,
                reviewed_by: user.id,
                reviewed_by_name: user.full_name,
                reviewed_at: now,
                rejection_reason:
                  reason?.trim() || "Schedule conflict or gear reserved for studio.",
              }
            : l
        );
        persistDemoLoans(nextLoans);
        pushToast("info", "Equipment request rejected.");
        return { ok: true };
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("reject_loan", {
        p_loan_id: loanId,
        p_reason: reason?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      await fetchSupabaseData();
      pushToast("info", "Equipment request rejected.");
      return { ok: true };
    },
    [user, loans, supabaseEnabled, persistDemoLoans, fetchSupabaseData, pushToast]
  );

  const confirmReturn = useCallback(
    async (input: ConfirmReturnInput): Promise<ActionResult> => {
      if (!user || user.role !== "admin") {
        return { ok: false, error: "Access denied: Admin only." };
      }

      if (!supabaseEnabled) {
        const loan = loans.find((l) => l.id === input.loan_id);
        if (!loan) return { ok: false, error: "Checkout record not found." };
        const now = new Date().toISOString();
        const nextStatus: EquipmentStatus = input.mark_maintenance
          ? "Maintenance"
          : "Available";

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

        const nextEq = equipment.map((e) =>
          e.id === loan.equipment_id
            ? {
                ...e,
                status: nextStatus,
                condition: input.condition,
                current_user_id: null,
                current_user_name: null,
                updated_at: now,
              }
            : e
        );

        persistDemoLoans(nextLoans);
        persistDemoEquipment(nextEq);
        pushToast(
          "success",
          `${loan.equipment_name} return confirmed (${nextStatus}).`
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
      pushToast("success", "Equipment return confirmed.");
      return { ok: true };
    },
    [
      user,
      loans,
      equipment,
      supabaseEnabled,
      persistDemoLoans,
      persistDemoEquipment,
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
      loans,
      toasts,
      dismissToast,
      pushToast,
      signIn,
      changePassword,
      signOut,
      switchDemoAccount,
      resetDemoData,
      refreshData,
      requestLoan,
      approveLoan,
      rejectLoan,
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
      loans,
      toasts,
      dismissToast,
      pushToast,
      signIn,
      changePassword,
      signOut,
      switchDemoAccount,
      resetDemoData,
      refreshData,
      requestLoan,
      approveLoan,
      rejectLoan,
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
