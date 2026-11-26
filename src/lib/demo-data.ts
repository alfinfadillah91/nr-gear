import type {
  EquipmentCategory,
  EquipmentCondition,
  EquipmentItem,
  EquipmentStatus,
  LoanRecord,
  UserProfile,
} from "@/types/inventory";
import { CATEGORY_DEFAULT_IMAGES } from "@/types/inventory";
import rawSeed from "./inventory-seed.json";

export interface DemoAccount extends UserProfile {
  password: string;
}

export const ALLOWED_EMAIL_DOMAIN = "rgei.com";

export function isAllowedWorkEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const parts = normalized.split("@");
  return parts.length === 2 && parts[0].length > 0 && parts[1] === ALLOWED_EMAIL_DOMAIN;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: "adm-alfin-001",
    email: "alfin_fadillah@rgei.com",
    password: "Shakayla@2026",
    full_name: "Alfin Fadillah",
    department: "Newsroom · Equipment Admin",
    role: "admin",
    avatar_initials: "AF",
  },
  {
    id: "usr-adrian-s-002",
    email: "adrian_sutomo@rgei.com",
    password: "Newsroom@2027",
    full_name: "Adrian Sutomo",
    department: "Newsroom",
    role: "user",
    avatar_initials: "AS",
  },
  {
    id: "usr-adrian-w-003",
    email: "adrian_welan@rgei.com",
    password: "Newsroom@2027",
    full_name: "Adrian Welan",
    department: "Newsroom",
    role: "user",
    avatar_initials: "AW",
  },
  {
    id: "usr-andrianto-004",
    email: "andrianto_wijaya@rgei.com",
    password: "Newsroom@2027",
    full_name: "Andrianto Wijaya",
    department: "Newsroom",
    role: "user",
    avatar_initials: "AW",
  },
  {
    id: "usr-pierre-005",
    email: "pierre_saechan@rgei.com",
    password: "Newsroom@2027",
    full_name: "Pierre Saechan",
    department: "Newsroom",
    role: "user",
    avatar_initials: "PS",
  },
  {
    id: "usr-pandhit-006",
    email: "pandhit_prana@rgei.com",
    password: "Newsroom@2027",
    full_name: "Pandhit Prana",
    department: "Newsroom",
    role: "user",
    avatar_initials: "PP",
  },
  {
    id: "usr-doni-007",
    email: "doni_siahaya@rgei.com",
    password: "Newsroom@2027",
    full_name: "Doni Siahaya",
    department: "Newsroom",
    role: "user",
    avatar_initials: "DS",
  },
  {
    id: "usr-remmy-008",
    email: "remmy_renaldy@rgei.com",
    password: "Newsroom@2027",
    full_name: "Remmy Renaldy",
    department: "Newsroom",
    role: "user",
    avatar_initials: "RR",
  },
  {
    id: "usr-astri-009",
    email: "astri_arsita@rgei.com",
    password: "Newsroom@2027",
    full_name: "Astri Arsita",
    department: "Newsroom",
    role: "user",
    avatar_initials: "AA",
  },
  {
    id: "usr-anggara-010",
    email: "anggara_pradityatama@rgei.com",
    password: "Newsroom@2027",
    full_name: "Anggara Pradityatama",
    department: "Newsroom",
    role: "user",
    avatar_initials: "AP",
  },
  {
    id: "usr-ian-011",
    email: "ian_hariananda@rgei.com",
    password: "Newsroom@2027",
    full_name: "Ian Hariananda",
    department: "Newsroom",
    role: "user",
    avatar_initials: "IH",
  },
  {
    id: "usr-juliansa-012",
    email: "juliansa_darta@rgei.com",
    password: "Newsroom@2027",
    full_name: "Juliansa Darta",
    department: "Newsroom",
    role: "user",
    avatar_initials: "JD",
  },
  {
    id: "usr-gita-013",
    email: "gita_riastuti@rgei.com",
    password: "Newsroom@2027",
    full_name: "Gita Riastuti",
    department: "Newsroom",
    role: "user",
    avatar_initials: "GR",
  },
  {
    id: "usr-yeshyca-014",
    email: "yeshyca_puspitasari@rgei.com",
    password: "Newsroom@2027",
    full_name: "Yeshyca Puspitasari",
    department: "Newsroom",
    role: "user",
    avatar_initials: "YP",
  },
  {
    id: "usr-widya-015",
    email: "widya_lestari@rgei.com",
    password: "Newsroom@2027",
    full_name: "Widya Lestari",
    department: "Newsroom",
    role: "user",
    avatar_initials: "WL",
  },
];

export const SUGGESTED_CREW_NAMES: string[] = DEMO_ACCOUNTS.map(
  (acc) => acc.full_name
);

interface RawSeedItem {
  id: string;
  name: string;
  asset_number: string;
  serial_number: string;
  category: EquipmentCategory;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  storage_location: string;
  notes: string;
}

export function buildInitialDemoEquipment(): EquipmentItem[] {
  const now = new Date().toISOString();
  return (rawSeed as RawSeedItem[]).map((item) => ({
    id: item.id,
    name: item.name,
    asset_number: item.asset_number || "",
    serial_number: item.serial_number || "",
    category: item.category,
    condition: item.condition,
    status: item.status,
    current_user_id: null,
    current_user_name: null,
    image_url: CATEGORY_DEFAULT_IMAGES[item.category],
    storage_location: item.storage_location || "",
    notes: item.notes || "",
    created_at: now,
    updated_at: now,
  }));
}

export function buildInitialDemoLoans(): LoanRecord[] {
  return [];
}
