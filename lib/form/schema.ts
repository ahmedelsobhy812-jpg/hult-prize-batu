import { z } from "zod";
import { BATU, OTHER, experienceIds } from "./options";

export const DESCRIPTION_MAX = 1500;

export function normalizePhone(v: string) {
  const d = v.replace(/[^\d+]/g, "").replace(/^\+?20/, "0").replace(/^00?20/, "0");
  const m = d.match(/^0?(1[0125]\d{8})$/);
  return m ? `+20${m[1]}` : null;
}

export const emptyMember = () => ({
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  university: "",
  universityOther: "",
  college: "",
  collegeOther: "",
  department: "",
  academicId: "",
});

export type Member = ReturnType<typeof emptyMember>;

export type RegistrationInput = {
  members: Member[];
  experience: string;
  projectName: string;
  description: string;
  sdg: number | null;
  eligibility: boolean;
};

export type FieldErrors = Record<string, string>;

const email = z.string().trim().email();

export function validateRegistration(input: RegistrationInput, min: number, max: number): FieldErrors {
  const e: FieldErrors = {};
  const req = (path: string, v: string, limit = 120) => {
    if (!v || !v.trim()) e[path] = "required";
    else if (v.trim().length > limit) e[path] = "tooLong";
  };
  if (input.members.length < min || input.members.length > max) e.team = "teamSize";
  const emails = new Map<string, number>();
  const phones = new Map<string, number>();
  input.members.forEach((m, i) => {
    const p = `members.${i}.`;
    req(p + "firstName", m.firstName, 60);
    req(p + "lastName", m.lastName, 60);
    if (!m.email.trim()) e[p + "email"] = "required";
    else if (!email.safeParse(m.email).success) e[p + "email"] = "email";
    else {
      const k = m.email.trim().toLowerCase();
      if (emails.has(k)) e[p + "email"] = "dupEmail";
      else emails.set(k, i);
    }
    if (!m.phone.trim()) e[p + "phone"] = "required";
    else {
      const n = normalizePhone(m.phone);
      if (!n) e[p + "phone"] = "phone";
      else if (phones.has(n)) e[p + "phone"] = "dupPhone";
      else phones.set(n, i);
    }
    req(p + "university", m.university);
    if (m.university === OTHER) req(p + "universityOther", m.universityOther);
    if (!m.university) e[p + "college"] = e[p + "college"] ?? "required";
    else {
      req(p + "college", m.college);
      if (m.college === OTHER) req(p + "collegeOther", m.collegeOther);
    }
    if (m.university === BATU) {
      req(p + "department", m.department, 80);
      if (!m.academicId.trim()) e[p + "academicId"] = "required";
      else if (!/^\d{3,20}$/.test(m.academicId.trim())) e[p + "academicId"] = "academicId";
    }
  });
  if (!experienceIds.includes(input.experience as (typeof experienceIds)[number])) e.experience = "required";
  req("projectName", input.projectName, 120);
  if (!input.description.trim()) e.description = "required";
  else if (input.description.length > DESCRIPTION_MAX) e.description = "tooLong";
  if (!input.sdg || input.sdg < 1 || input.sdg > 17) e.sdg = "required";
  if (!input.eligibility) e.eligibility = "eligibility";
  return e;
}

export const registrationShape = z.object({
  members: z.array(
    z.object({
      firstName: z.string().max(60),
      lastName: z.string().max(60),
      email: z.string().max(160),
      phone: z.string().max(30),
      university: z.string().max(40),
      universityOther: z.string().max(120),
      college: z.string().max(40),
      collegeOther: z.string().max(120),
      department: z.string().max(80),
      academicId: z.string().max(20),
    }),
  ).min(1).max(10),
  experience: z.string().max(40),
  projectName: z.string().max(120),
  description: z.string().max(DESCRIPTION_MAX),
  sdg: z.number().int().nullable(),
  eligibility: z.boolean(),
});
