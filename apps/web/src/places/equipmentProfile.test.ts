import { describe, expect, it } from "vitest";
import { createEmptyProfile, type UserProfile } from "@access/shared";
import { toPlaceEquipmentProfile } from "./equipmentProfile.ts";

function profile(change: Partial<UserProfile>): UserProfile {
  return { ...createEmptyProfile("2026-12-15T12:00:00.000Z", "en"), ...change };
}

describe("the profile a place page compares with", () => {
  it("is null with no profile, or a profile with no chair type and no width", () => {
    expect(toPlaceEquipmentProfile(null)).toBeNull();
    expect(toPlaceEquipmentProfile(undefined)).toBeNull();
    expect(toPlaceEquipmentProfile(profile({}))).toBeNull();
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "prefer_not_to_say" }))).toBeNull();
  });

  it("passes on only the chair type and the width the person entered", () => {
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "power_chair", chair_width_mm: 680 }))).toEqual({
      schemaVersion: "equipment-profile-1.0.0", chairType: "power", widthMm: 680, stepFreeRequired: false, adultChangeTable: false,
    });
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "manual_chair" }))?.widthMm).toBeNull();
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "scooter" }))?.chairType).toBe("scooter");
  });

  it("gives no chair type for a walker or a chair in the vehicle, but keeps a recorded width", () => {
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "walker" }))).toBeNull();
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "walking_with_chair_in_car", chair_width_mm: 640 }))).toEqual({
      schemaVersion: "equipment-profile-1.0.0", chairType: null, widthMm: 640, stepFreeRequired: false, adultChangeTable: false,
    });
  });

  it("infers no step-free or change-table need from the chair type", () => {
    const mapped = toPlaceEquipmentProfile(profile({ equipment_type_general: "power_chair", chair_width_mm: 700 }));
    expect(mapped?.stepFreeRequired).toBe(false);
    expect(mapped?.adultChangeTable).toBe(false);
  });

  it("ignores a width that is not a positive whole number", () => {
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "manual_chair", chair_width_mm: 0 }))?.widthMm).toBeNull();
    expect(toPlaceEquipmentProfile(profile({ equipment_type_general: "manual_chair", chair_width_mm: 612.5 }))?.widthMm).toBeNull();
  });
});
