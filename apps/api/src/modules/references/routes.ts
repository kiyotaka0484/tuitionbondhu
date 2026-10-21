import { createRouter } from "../../lib/router.js";
import { prisma } from "../../lib/prisma.js";
import { ok } from "../../lib/response.js";
import { DIVISIONS, LOCALITIES } from "../locations/data.js";

const router = createRouter();

/**
 * Reference data used by the forms.
 *
 * The location list covers all eight divisions and all sixty four districts
 * with upazila level detail and locality hints for the larger cities. An
 * agency can restrict the areas it serves, which is applied on top of this
 * list by the tenant settings.
 */
router.get("/locations", async (req, res) => {
  const slug = req.headers["x-tenant-slug"];
  let serviceAreas: unknown = [];
  if (typeof slug === "string" && slug.length > 0) {
    const tenant = await prisma.tenant.findUnique({ where: { slug: slug.toLowerCase() } });
    if (tenant) serviceAreas = tenant.serviceAreas;
  }

  ok(res, {
    divisions: DIVISIONS.map((division) => ({
      en: division.en,
      bn: division.bn,
      districts: division.districts.map((district) => ({
        en: district.en,
        bn: district.bn,
        upazilas: district.upazilas.map((upazila) => upazila.en),
        localities: LOCALITIES[district.en] ?? [],
      })),
    })),
    localities: LOCALITIES,
    serviceAreas,
  });
});

router.get("/vocabulary", (_req, res) => {
  ok(res, {
    curricula: [
      { value: "BANGLA_MEDIUM", en: "Bangla medium", bn: "বাংলা মাধ্যম" },
      { value: "ENGLISH_VERSION", en: "English version", bn: "ইংরেজি ভার্সন" },
      { value: "ENGLISH_MEDIUM", en: "English medium", bn: "ইংরেজি মাধ্যম" },
      { value: "MADRASA", en: "Madrasa", bn: "মাদ্রাসা" },
      { value: "UNIVERSITY", en: "University", bn: "বিশ্ববিদ্যালয়" },
      { value: "OTHER", en: "Other", bn: "অন্যান্য" },
    ],
    teachingModes: [
      { value: "HOME", en: "Home tuition", bn: "বাসায় টিউশন" },
      { value: "ONLINE", en: "Online tuition", bn: "অনলাইন টিউশন" },
      { value: "HYBRID", en: "Hybrid", bn: "হাইব্রিড" },
    ],
    commonSubjects: [
      { en: "Mathematics", bn: "গণিত" },
      { en: "Physics", bn: "পদার্থবিজ্ঞান" },
      { en: "Chemistry", bn: "রসায়ন" },
      { en: "Biology", bn: "জীববিজ্ঞান" },
      { en: "English", bn: "ইংরেজি" },
      { en: "Bangla", bn: "বাংলা" },
      { en: "ICT", bn: "আইসিটি" },
      { en: "Higher Mathematics", bn: "উচ্চতর গণিত" },
      { en: "General Science", bn: "সাধারণ বিজ্ঞান" },
      { en: "Social Science", bn: "সমাজ বিজ্ঞান" },
    ],
    commonClassLevels: [
      { en: "Primary", bn: "প্রাথমিক" },
      { en: "Secondary", bn: "মাধ্যমিক" },
      { en: "SSC", bn: "এসএসসি" },
      { en: "HSC", bn: "এইচএসসি" },
      { en: "Admission Test", bn: "ভর্তি পরীক্ষা" },
      { en: "University", bn: "বিশ্ববিদ্যালয়" },
    ],
    terms: {
      tuition: { en: "Tuition", bn: "টিউশন" },
      circular: { en: "Tuition circular", bn: "টিউশন সার্কুলার" },
      homeTutor: { en: "Home tutor", bn: "হোম টিউটর" },
      guardian: { en: "Guardian", bn: "অভিভাবক" },
      student: { en: "Student", bn: "শিক্ষার্থী" },
      salary: { en: "Salary", bn: "সম্মানী" },
      agencyFee: { en: "Agency fee", bn: "মিডিয়া ফি" },
      application: { en: "Application", bn: "আবেদন" },
      placement: { en: "Placement", bn: "টিউশন নিশ্চিতকরণ" },
      onlineTuition: { en: "Online tuition", bn: "অনলাইন টিউশন" },
      homeTuition: { en: "Home tuition", bn: "বাসায় টিউশন" },
    },
  });
});

export default router;
