export type UserRole = "user" | "admin";

export type EquipmentCategory =
  | "Camera"
  | "Lens"
  | "Lighting"
  | "Audio"
  | "Accessories"
  | "Computers";

export type EquipmentCondition =
  | "Good"
  | "Needs Repair"
  | "Need Replacement";

export type EquipmentStatus = "Available" | "In Use" | "Maintenance";

export type LoanStatus =
  | "Pending Approval"
  | "Approved"
  | "Return Requested"
  | "Rejected"
  | "Returned";

export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  "Camera",
  "Lens",
  "Lighting",
  "Audio",
  "Accessories",
  "Computers",
];

export const EQUIPMENT_CONDITIONS: EquipmentCondition[] = [
  "Good",
  "Needs Repair",
  "Need Replacement",
];

export const EQUIPMENT_STATUSES: EquipmentStatus[] = [
  "Available",
  "In Use",
  "Maintenance",
];

export const CATEGORY_DEFAULT_IMAGES: Record<EquipmentCategory, string> = {
  Camera: "/images/camera.jpg",
  Lens: "/images/lens.jpg",
  Lighting: "/images/lighting.jpg",
  Audio: "/images/audio.jpg",
  Accessories: "/images/accessory.jpg",
  Computers: "/images/computer.jpg",
};

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  department: string;
  role: UserRole;
  avatar_initials: string;
}

export interface EquipmentItem {
  id: string;
  name: string;
  asset_number: string; // Optional Assets Number (can be empty)
  serial_number: string; // Optional Serial Number (can be empty)
  category: EquipmentCategory;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  current_user_id: string | null;
  current_user_name: string | null;
  image_url: string;
  storage_location: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectRecord {
  id: string;
  title: string;
  description: string;
  user_id: string;
  used_by_name: string;
  requested_by_name: string;
  requester_department: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  created_at: string;
}

export interface LoanRecord {
  id: string;
  project_id: string | null;
  project_title: string;
  equipment_id: string;
  equipment_name: string;
  equipment_asset_number: string;
  equipment_serial: string;
  equipment_category: EquipmentCategory;
  equipment_image: string;
  user_id: string;
  used_by_name: string;
  requested_by_name: string;
  requester_department: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  project_notes: string;
  status: LoanStatus;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  return_requested_at: string | null;
  return_request_notes: string | null;
  returned_at: string | null;
  return_condition: EquipmentCondition | null;
  return_notes: string | null;
  created_at: string;
}

export interface CreateProjectInput {
  title: string;
  description: string;
  used_by_name: string;
  start_date: string;
  end_date: string;
  equipment_ids: string[];
}

export interface ChangeProjectDatesInput {
  project_id: string;
  start_date: string;
  end_date: string;
  equipment_ids: string[];
  reason?: string;
}

export interface CreateLoanInput {
  equipment_id: string;
  used_by_name: string;
  start_date: string;
  end_date: string;
  project_notes: string;
  project_title?: string;
}

export interface ConfirmReturnInput {
  loan_id: string;
  condition: EquipmentCondition;
  return_notes: string;
  mark_maintenance: boolean;
}

export interface CreateEquipmentInput {
  name: string;
  asset_number: string;
  serial_number: string;
  category: EquipmentCategory;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  storage_location: string;
  notes: string;
  image_url?: string;
}

export interface UpdateEquipmentInput {
  name: string;
  asset_number: string;
  serial_number: string;
  category: EquipmentCategory;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  storage_location: string;
  notes: string;
  image_url: string;
}

export type NotificationType =
  | "project_submitted"
  | "date_changed"
  | "loan_approved"
  | "loan_rejected"
  | "return_requested"
  | "return_approved"
  | "due_reminder";

export interface NotificationRecord {
  id: string;
  recipient_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  project_id: string | null;
  loan_id: string | null;
  actor_name: string | null;
  is_read: boolean;
  created_at: string;
  /** True for auto-generated return due/overdue reminders */
  is_reminder?: boolean;
}
