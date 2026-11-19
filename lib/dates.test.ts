import { expect, it } from "vitest";
import { addDays, londonDate, planWeek, weekday } from "./dates";

it("handles London dates and plan weeks", () => {
  expect(londonDate(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01"); // BST
  expect(londonDate(new Date("2026-11-19T23:30:00Z"))).toBe("2026-11-19"); // GMT
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(weekday("2026-11-19")).toBe("Thursday");
  expect(planWeek("2026-11-19")).toBe(4); // "W4 Thu Easy Run"
  expect(planWeek("2027-01-11")).toBe(12); // plan_week_12 in the Runna link
  expect(planWeek("2027-01-18")).toBe(13);
});
