export const BATU = "batu";
export const OTHER = "other";

type Option = { id: string; ar: string; en: string };

export const universities: Option[] = [
  { id: BATU, ar: "جامعة برج العرب التكنولوجية", en: "Borg El Arab Technological University" },
  { id: "alexandria", ar: "جامعة الإسكندرية", en: "Alexandria University" },
  { id: "ejust", ar: "الجامعة المصرية اليابانية للعلوم والتكنولوجيا", en: "Egypt-Japan University of Science and Technology" },
  { id: "aast", ar: "الأكاديمية العربية للعلوم والتكنولوجيا والنقل البحري", en: "Arab Academy for Science, Technology & Maritime Transport" },
  { id: "pharos", ar: "جامعة فاروس", en: "Pharos University" },
  { id: "aiu", ar: "جامعة العلمين الدولية", en: "Alamein International University" },
  { id: "cairo", ar: "جامعة القاهرة", en: "Cairo University" },
  { id: "ainshams", ar: "جامعة عين شمس", en: "Ain Shams University" },
  { id: "helwan", ar: "جامعة حلوان", en: "Helwan University" },
  { id: "mansoura", ar: "جامعة المنصورة", en: "Mansoura University" },
  { id: "tanta", ar: "جامعة طنطا", en: "Tanta University" },
  { id: "damanhour", ar: "جامعة دمنهور", en: "Damanhour University" },
  { id: "kafrelsheikh", ar: "جامعة كفر الشيخ", en: "Kafrelsheikh University" },
  { id: "menoufia", ar: "جامعة المنوفية", en: "Menoufia University" },
  { id: "zagazig", ar: "جامعة الزقازيق", en: "Zagazig University" },
  { id: "assiut", ar: "جامعة أسيوط", en: "Assiut University" },
  { id: "azhar", ar: "جامعة الأزهر", en: "Al-Azhar University" },
  { id: OTHER, ar: "جامعة مصرية أخرى", en: "Another Egyptian university" },
];

export const batuColleges: Option[] = [
  { id: "industry_energy", ar: "كلية تكنولوجيا الصناعة والطاقة", en: "Faculty of Industry and Energy Technology" },
  { id: "health_sciences", ar: "كلية تكنولوجيا العلوم الصحية التطبيقية", en: "Faculty of Applied Health Sciences Technology" },
  { id: OTHER, ar: "كلية أخرى", en: "Another faculty" },
];

export const generalColleges: Option[] = [
  { id: "engineering", ar: "الهندسة", en: "Engineering" },
  { id: "computers", ar: "الحاسبات والمعلومات / الذكاء الاصطناعي", en: "Computers & Information / AI" },
  { id: "science", ar: "العلوم", en: "Science" },
  { id: "medicine", ar: "الطب", en: "Medicine" },
  { id: "pharmacy", ar: "الصيدلة", en: "Pharmacy" },
  { id: "dentistry", ar: "طب الأسنان", en: "Dentistry" },
  { id: "nursing", ar: "التمريض", en: "Nursing" },
  { id: "commerce", ar: "التجارة / إدارة الأعمال", en: "Commerce / Business" },
  { id: "economics", ar: "الاقتصاد والعلوم السياسية", en: "Economics & Political Science" },
  { id: "law", ar: "الحقوق", en: "Law" },
  { id: "arts", ar: "الآداب", en: "Arts" },
  { id: "languages", ar: "الألسن", en: "Al-Alsun (Languages)" },
  { id: "mass_comm", ar: "الإعلام", en: "Mass Communication" },
  { id: "education", ar: "التربية", en: "Education" },
  { id: "agriculture", ar: "الزراعة", en: "Agriculture" },
  { id: "fine_arts", ar: "الفنون الجميلة / الفنون التطبيقية", en: "Fine / Applied Arts" },
  { id: "tourism", ar: "السياحة والفنادق", en: "Tourism & Hotels" },
  { id: "technology", ar: "التكنولوجيا والتعليم", en: "Technology & Education" },
  { id: OTHER, ar: "كلية أخرى", en: "Another faculty" },
];

export const experienceIds = ["campus_volunteer", "past_participant", "first_time", "global_volunteer"] as const;

export function collegesFor(university: string) {
  if (!university) return [];
  return university === BATU ? batuColleges : generalColleges;
}

export function labelOf(list: Option[], id: string, other: string, locale: "ar" | "en") {
  if (id === OTHER) return other;
  return list.find((o) => o.id === id)?.[locale] ?? id;
}
