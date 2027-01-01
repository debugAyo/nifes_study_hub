import { isAdminRole } from "@/lib/auth";
import type { Profile } from "@/db/schema";

export type MaterialAccessMode =
  | "all"
  | "admin_only"
  | "restricted_block"
  | "restricted_allow";

interface RestrictableMaterial {
  accessMode?: string | null;
  restrictedUserIds?: string[] | null;
  userId?: string | null;
}

/**
 * Checks whether a scholar profile is allowed to see/open a material
 * given its accessMode and restrictedUserIds list.
 * Admins and Superusers always have full access.
 */
export function canUserAccessMaterial(
  item: RestrictableMaterial,
  profile: Pick<Profile, "clerkId" | "email" | "role">
): boolean {
  if (isAdminRole(profile.role)) return true;

  const mode = (item.accessMode || "all") as MaterialAccessMode;
  if (mode === "all") return true;

  if (mode === "admin_only") return false;

  const list = Array.isArray(item.restrictedUserIds)
    ? item.restrictedUserIds.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
    : [];

  const clerkLower = (profile.clerkId || "").trim().toLowerCase();
  const emailLower = (profile.email || "").trim().toLowerCase();
  const isListed =
    (clerkLower !== "" && list.includes(clerkLower)) ||
    (emailLower !== "" && list.includes(emailLower));

  if (mode === "restricted_block") {
    return !isListed;
  }

  if (mode === "restricted_allow") {
    if (item.userId && item.userId === profile.clerkId) return true;
    return isListed;
  }

  return true;
}
