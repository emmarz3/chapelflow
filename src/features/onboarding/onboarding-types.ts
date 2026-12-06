import type { Permission, Role, User } from "../../types/domain";

export type OnboardingAudience =
  | "student_member"
  | "staff_member"
  | "guest_member"
  | "unit_leader"
  | "fellowship_leader"
  | "chaplain"
  | "student_chaplain";

export interface OnboardingStep {
  id: string;
  route: string;
  target: string;
  mobileTarget?: string;
  title: string;
  description: string;
  action?: string;
  requires?: Permission[];
}

export interface OnboardingTour {
  key: OnboardingAudience;
  version: number;
  audience: OnboardingAudience;
  title: string;
  description: string;
  steps: OnboardingStep[];
}

export type OnboardingStatus = "in_progress" | "skipped" | "completed";

export interface OnboardingProgress {
  id: string;
  tour_key: OnboardingAudience;
  tour_version: number;
  status: OnboardingStatus;
  current_step_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  skipped_at: string | null;
  updated_at: string;
}

export interface OnboardingProgressResponse {
  data: OnboardingProgress[];
}

export interface OnboardingProgressUpdate {
  tour_key: OnboardingAudience;
  tour_version: number;
  status: OnboardingStatus;
  current_step_id: string | null;
}

export type OnboardingUser = Pick<User, "role" | "community" | "permissions">;

export type SupportedOnboardingRole = Extract<
  Role,
  | "member"
  | "unit_leader"
  | "fellowship_leader"
  | "chaplain"
  | "student_chaplain"
>;
