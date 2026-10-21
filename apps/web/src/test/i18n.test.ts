import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import { bn } from "../i18n/bn";

describe("translation dictionaries", () => {
  it("has the same keys in English and Bangla", () => {
    const englishKeys = Object.keys(en).sort();
    const banglaKeys = Object.keys(bn).sort();
    expect(banglaKeys).toEqual(englishKeys);
  });

  it("has no empty translation values", () => {
    for (const [key, value] of Object.entries(en)) {
      expect(typeof value, key).toBe("string");
      expect(value.trim().length, key).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(bn)) {
      expect(typeof value, key).toBe("string");
      expect(value.trim().length, key).toBeGreaterThan(0);
    }
  });

  it("uses Bangla script for the Bangla values", () => {
    const banglaValues = Object.values(bn);
    const withBanglaScript = banglaValues.filter((value) => /[\u0980-\u09FF]/.test(value));
    expect(withBanglaScript.length).toBeGreaterThan(banglaValues.length / 2);
  });

  it("translates the tuition vocabulary", () => {
    expect(bn["circular.title"]).toBe("টিউশন সার্কুলার");
    expect(bn["public.salary"]).toBe("মাসিক সম্মানী");
    expect(bn["fee.list"]).toBe("মিডিয়া ফি");
    expect(bn["placement.list"]).toBe("টিউশন নিশ্চিতকরণ");
    expect(bn["application.list"]).toBe("আবেদন");
  });

  it("keeps the English product name in both dictionaries", () => {
    expect(en["app.name"]).toBe("TuitionBondhu");
    expect(bn["app.name"]).toBe("টিউশনবন্ধু");
  });
});
