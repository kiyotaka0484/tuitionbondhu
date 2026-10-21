import { describe, expect, it } from "vitest";
import {
  curriculumKey,
  daysUntil,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  initials,
  statusKey,
  teachingModeKey,
} from "../lib/format";

describe("money formatting", () => {
  it("formats Bangladeshi Taka with the taka sign", () => {
    const formatted = formatMoney("8000", "en");
    expect(formatted).toContain("৳");
    expect(formatted).toContain("8,000");
  });

  it("keeps two decimal places for a taka amount", () => {
    expect(formatMoney("8000.5", "en")).toContain("8,000.50");
  });

  it("handles a missing amount", () => {
    expect(formatMoney(null, "en")).toContain("0");
    expect(formatMoney(undefined, "bn")).toContain("০");
  });

  it("uses Bangla digits in the Bangla locale", () => {
    expect(formatMoney("8000", "bn")).toMatch(/[০-৯]/);
  });
});

describe("date formatting", () => {
  it("formats a date in the Dhaka time zone", () => {
    const formatted = formatDate("2026-03-15T00:00:00.000Z", "en");
    expect(formatted).toContain("2026");
  });

  it("returns a dash for a missing date", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
  });

  it("counts the days until a deadline", () => {
    const soon = new Date(Date.now() + 3 * 86400000).toISOString();
    expect(daysUntil(soon)).toBe(3);
    expect(daysUntil(null)).toBeNull();
  });
});

describe("status and vocabulary labels", () => {
  it("maps every workflow status to a translation key", () => {
    expect(statusKey("PUBLISHED")).toBe("status.published");
    expect(statusKey("PLACEMENT_CONFIRMED")).toBe("status.placementConfirmed");
    expect(statusKey("SOMETHING_ELSE")).toBe("SOMETHING_ELSE");
  });

  it("translates the curricula", () => {
    expect(curriculumKey("BANGLA_MEDIUM")).toBe("বাংলা মাধ্যম");
    expect(curriculumKey("ENGLISH_MEDIUM")).toBe("ইংরেজি মাধ্যম");
  });

  it("translates the teaching modes", () => {
    expect(teachingModeKey("HOME")).toBe("বাসায় টিউশন");
    expect(teachingModeKey("ONLINE")).toBe("অনলাইন টিউশন");
  });
});

describe("small helpers", () => {
  it("builds initials from a name", () => {
    expect(initials("নুসরাত জাহান")).toBe("নজ");
    expect(initials("Tanvir Ahmed")).toBe("TA");
    expect(initials("")).toBe("?");
  });

  it("formats a plain number", () => {
    expect(formatNumber(1234)).toContain("1,234");
  });
});
