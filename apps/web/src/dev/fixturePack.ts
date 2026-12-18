/**
 * Deterministic records for local checks.
 * Imported by tests only. Production builds do not import this file.
 */
export interface FixturePlace {
  id: string;
  name: string;
  wheelchair: string;
  step_count: number;
  step_free: string;
  door_width: string;
  incline: string;
  description: string;
  closure: "closed" | "construction" | null;
}

export const DEV_FIXTURE_PLACES: readonly FixturePlace[] = [
  {
    id: "fixture-door-mm",
    name: "Door in millimetres",
    wheelchair: "yes",
    step_count: 0,
    step_free: "yes",
    door_width: "900 mm",
    incline: "0%",
    description: "Clear opening 900 mm.",
    closure: null,
  },
  {
    id: "fixture-door-cm",
    name: "Door in centimetres",
    wheelchair: "yes",
    step_count: 0,
    step_free: "yes",
    door_width: "90 cm",
    incline: "1:20",
    description: "Clear opening 90 cm.",
    closure: null,
  },
  {
    id: "fixture-door-m",
    name: "Door in metres",
    wheelchair: "yes",
    step_count: 0,
    step_free: "yes",
    door_width: "0.9 m",
    incline: "5%",
    description: "Clear opening 0.9 m.",
    closure: null,
  },
  {
    id: "fixture-steps-conflict",
    name: "Wheelchair yes with steps",
    wheelchair: "yes",
    step_count: 3,
    step_free: "no",
    door_width: "800 mm",
    incline: "unknown",
    description: "A generic wheelchair tag and three steps.",
    closure: null,
  },
  {
    id: "fixture-closed",
    name: "Dated washroom closure",
    wheelchair: "yes",
    step_count: 0,
    step_free: "yes",
    door_width: "1 m",
    incline: "0%",
    description: "Closed from 2026-03-01 until further notice.",
    closure: "closed",
  },
  {
    id: "fixture-construction",
    name: "Construction notice",
    wheelchair: "unknown",
    step_count: 0,
    step_free: "unknown",
    door_width: "unknown",
    incline: "8%",
    description: "Under construction until 2026-06-01.",
    closure: "construction",
  },
];
