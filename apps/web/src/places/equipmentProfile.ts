import type { UserProfile } from "@access/shared";

/**
 * The equipment profile the place pages of @access-tools/place compare a
 * record with (its `EquipmentProfile`, schema "equipment-profile-1.0.0").
 * Kept here as a plain shape so this file loads none of that package.
 */
export interface PlaceEquipmentProfile {
  schemaVersion: "equipment-profile-1.0.0";
  chairType: "manual" | "power" | "scooter" | "other" | null;
  /** Millimetres of clear width the chair needs. Null means the width is not used. */
  widthMm: number | null;
  stepFreeRequired: boolean;
  adultChangeTable: boolean;
}

const CHAIR_TYPE: Partial<Record<NonNullable<UserProfile["equipment_type_general"]>, PlaceEquipmentProfile["chairType"]>> = {
  power_chair: "power",
  manual_chair: "manual",
  scooter: "scooter",
  other: "other",
};

/**
 * The person's saved profile, as the place page needs it, or null when there
 * is nothing to compare.
 *
 * Only what the person entered is passed on: the chair type and the chair
 * width. The place pages compare a door width with the chair width only when
 * both are recorded; anything else stays Unknown. This profile records no
 * step-free need and no change-table need, so both stay at the package's
 * "not set" value (false) and nothing is inferred from the chair type. A
 * walker, "walking, with a chair in the vehicle" and "prefer not to say" give
 * no chair type.
 */
export function toPlaceEquipmentProfile(profile: UserProfile | null | undefined): PlaceEquipmentProfile | null {
  if (!profile) return null;
  const type = profile.equipment_type_general;
  const chairType = type ? CHAIR_TYPE[type] ?? null : null;
  const width = profile.chair_width_mm;
  const widthMm = typeof width === "number" && Number.isInteger(width) && width > 0 ? width : null;
  if (chairType === null && widthMm === null) return null;
  return { schemaVersion: "equipment-profile-1.0.0", chairType, widthMm, stepFreeRequired: false, adultChangeTable: false };
}
