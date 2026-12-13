import "server-only";
import { createHmac } from "node:crypto";
import { normalizePhone, type RegistrationInput } from "./form/schema";
import { OTHER, collegesFor, experienceIds, labelOf, universities } from "./form/options";
import { dictionaries } from "./i18n/dict";

import { MAX_MEMBERS, MEMBER_FIELDS } from "./sheets-shared";

export const META_HEADERS = [
  "Registration ID", "Request ID", "Submitted At", "Created By User ID", "Created By Name", "Created By Role",
  "Registration Status", "Team Size", "Previous Experience", "Project Name", "Project Description", "Selected SDG",
  "Eligibility Confirmation",
] as const;

export const HEADERS: string[] = [
  ...META_HEADERS,
  ...Array.from({ length: MAX_MEMBERS }, (_, i) => MEMBER_FIELDS.map((f) => `${i === 0 ? "Leader" : `Member ${i + 1}`} ${f}`)).flat(),
  "Last Edited At", "Last Edited By",
];

export type SheetRecord = Record<string, string> & { _row: string };

export function isSheetsConfigured() {
  return Boolean(process.env.SHEETS_WEBAPP_URL && process.env.SHEETS_HMAC_SECRET);
}

export function toSheetFields(d: RegistrationInput) {
  const ar = dictionaries.ar;
  const f: Record<string, string> = {
    "Team Size": String(d.members.length),
    "Previous Experience": experienceIds.includes(d.experience as never) ? ar.experience[d.experience as keyof typeof ar.experience] : d.experience,
    "Project Name": d.projectName.trim(),
    "Project Description": d.description.trim(),
    "Selected SDG": d.sdg ? `${d.sdg} - ${ar.sdgs[d.sdg - 1]}` : "",
    "Eligibility Confirmation": d.eligibility ? "Confirmed" : "",
  };
  d.members.forEach((m, i) => {
    const p = i === 0 ? "Leader" : `Member ${i + 1}`;
    f[`${p} First Name`] = m.firstName.trim();
    f[`${p} Last Name`] = m.lastName.trim();
    f[`${p} Email`] = m.email.trim().toLowerCase();
    f[`${p} Phone`] = normalizePhone(m.phone) ?? m.phone.trim();
    f[`${p} University`] = m.university === OTHER ? m.universityOther.trim() : labelOf(universities, m.university, "", "ar");
    f[`${p} College`] = m.college === OTHER ? m.collegeOther.trim() : labelOf(collegesFor(m.university), m.college, "", "ar");
    f[`${p} Department`] = m.department.trim();
    f[`${p} Academic ID`] = m.academicId.trim();
  });
  return f;
}

type Ok<T> = { ok: true } & T;
type Fail = { ok: false; error: string };

export async function callSheets<T = Record<string, unknown>>(payload: Record<string, unknown>, timeoutMs = 25000): Promise<Ok<T> | Fail> {
  const url = process.env.SHEETS_WEBAPP_URL;
  const secret = process.env.SHEETS_HMAC_SECRET;
  if (!url || !secret) return { ok: false, error: "not_configured" };
  const body = JSON.stringify({ ...payload, headers: HEADERS });
  const ts = Date.now();
  const sig = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ payload: body, ts, sig }),
      redirect: "follow",
      cache: "no-store",
      signal: ctrl.signal,
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { ok: false, error: `bad_response_${res.status}` };
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === "AbortError" ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

export async function listRegistrations() {
  return callSheets<{ records: SheetRecord[] }>({ action: "list" });
}
