"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Crown, Lightbulb, Globe2, Plus, ShieldCheck, Trash2, Users, ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, Field, Input, Notice, Select, Textarea } from "./ui";
import { useOnline } from "./connection-banner";
import { SecretField } from "./secret-field";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/dict";
import { BATU, OTHER, collegesFor, experienceIds, universities } from "@/lib/form/options";
import { DESCRIPTION_MAX, emptyMember, validateRegistration, type FieldErrors, type Member, type RegistrationInput } from "@/lib/form/schema";
import { supabaseBrowser } from "@/lib/supabase/client";

const DRAFT_KEY = "hp-registration-draft";

type Draft = { key: string; data: RegistrationInput; queued?: boolean };

const blank = (min: number): RegistrationInput => ({
  members: Array.from({ length: Math.max(min, 1) }, emptyMember),
  experience: "",
  projectName: "",
  description: "",
  sdg: null,
  eligibility: false,
});

function readDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function writeDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {}
}

function isDirty(d: RegistrationInput) {
  return d.projectName || d.description || d.experience || d.sdg || d.members.some((m) => Object.values(m).some(Boolean));
}

export function RegistrationForm({
  min, max, formOpen, canRegister, configured, isAdmin,
}: { min: number; max: number; formOpen: boolean; canRegister: boolean; configured: boolean; isAdmin: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const online = useOnline();
  const [data, setData] = useState<RegistrationInput>(() => blank(min));
  const [key, setKey] = useState<string>("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [queued, setQueued] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);
  const [accountPending, setAccountPending] = useState(false);
  const sendingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const allowed = isAdmin || (formOpen && canRegister);

  useEffect(() => {
    const d = readDraft();
    if (d && d.data?.members?.length) {
      setData(d.data);
      setKey(d.key);
      setQueued(!!d.queued);
      if (isDirty(d.data)) setNotice(d.queued ? t.form.queued : t.form.draftRestored);
    } else setKey(crypto.randomUUID());
    supabaseBrowser().rpc("log_event", { p_type: "registration_page_opened", p_meta: {} });
    const r = () => router.refresh();
    window.addEventListener("hp:settings", r);
    return () => window.removeEventListener("hp:settings", r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!key) return;
    writeDraft(isDirty(data) || queued ? { key, data, queued } : null);
  }, [data, key, queued]);

  useEffect(() => {
    setData((d) => {
      if (d.members.length >= min) return d;
      return { ...d, members: [...d.members, ...Array.from({ length: min - d.members.length }, emptyMember)] };
    });
  }, [min]);

  const errText = useCallback(
    (code?: string) => {
      if (!code) return undefined;
      const e = t.form.errors as Record<string, string>;
      if (code === "tooLong") return fmt(e.tooLong, { n: DESCRIPTION_MAX });
      if (code === "teamSize") return fmt(e.teamSize, { min, max });
      return e[code] ?? e.required;
    },
    [t, min, max],
  );

  const send = useCallback(
    async (payload: RegistrationInput, k: string) => {
      if (sendingRef.current) return;
      sendingRef.current = true;
      setSending(true);
      setSubmitError(undefined);
      try {
        const res = await fetch("/api/registrations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: k, data: payload }),
        });
        const json = await res.json().catch(() => ({ ok: false, error: "generic" }));
        if (json.ok) {
          writeDraft(null);
          setQueued(false);
          setNotice(undefined);
          setSuccess(json.registrationId);
          setIssued(json.credentials ?? null);
          setAccountPending(!!json.accountPending);
          setData(blank(min));
          setKey(crypto.randomUUID());
          setErrors({});
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          if (json.fields) setErrors(json.fields);
          setSubmitError(errText(json.error) ?? (t.form.errors as Record<string, string>).generic);
          setQueued(false);
        }
      } catch {
        if (!navigator.onLine) {
          setQueued(true);
          setNotice(t.form.queued);
        } else setSubmitError(t.form.errors.generic);
      } finally {
        sendingRef.current = false;
        setSending(false);
      }
    },
    [min, errText, t],
  );

  useEffect(() => {
    if (online && queued && key && !sendingRef.current) {
      setNotice(t.form.resumed);
      send(data, key);
    }
  }, [online, queued, key, data, send, t.form.resumed]);

  const setMember = (i: number, patch: Partial<Member>) =>
    setData((d) => ({ ...d, members: d.members.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));

  const clearErr = (path: string) =>
    setErrors((e) => {
      if (!(path in e)) return e;
      const n = { ...e };
      delete n[path];
      return n;
    });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = validateRegistration(data, min, max);
    setErrors(v);
    if (Object.keys(v).length) {
      setSubmitError(t.form.fixErrors);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid='true'], [data-invalid='true']")?.focus());
      return;
    }
    setSubmitError(undefined);
    setConfirming(true);
  };

  const confirmSend = () => {
    setConfirming(false);
    if (!navigator.onLine) {
      setQueued(true);
      setNotice(t.form.queued);
      return;
    }
    send(data, key);
  };

  const uniName = (id: string) => universities.find((u) => u.id === id)?.[locale] ?? "";

  if (success) {
    return (
      <div className="max-w-3xl">
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="rounded-2xl border border-line bg-surface px-6 py-12 sm:px-10 text-center">
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
            className="mx-auto size-16 rounded-full bg-ok grid place-items-center"
          >
            <svg viewBox="0 0 24 24" className="size-9 text-white" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <motion.path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} initial={{ strokeDasharray: 1, strokeDashoffset: 1 }} animate={{ strokeDashoffset: 0 }} transition={{ duration: 0.35, delay: 0.15 }} />
            </svg>
          </motion.div>
          <h2 className="mt-5 text-[24px] font-bold">{t.form.successTitle}</h2>
          <p className="mt-2 text-ink-2 leading-7 max-w-[46ch] mx-auto">{fmt(t.form.successBody, { id: success })}</p>
          {issued && (
            <div className="mt-6 max-w-md mx-auto text-start flex flex-col gap-3">
              <p className="text-[14px] text-ink-2 leading-6">{t.creds.successLead}</p>
              <SecretField label={t.creds.username} value={issued.username} />
              <SecretField label={t.creds.password} value={issued.password} secret />
              <p className="text-[13px] text-ink-3">{t.creds.note}</p>
            </div>
          )}
          {accountPending && <div className="mt-6 max-w-md mx-auto text-start"><Notice tone="warn" title={t.creds.pendingTitle}>{fmt(t.creds.pendingBody, { n: "1" })}</Notice></div>}
          <div className="mt-8">
            <Button size="lg" onClick={() => { setSuccess(null); setIssued(null); setAccountPending(false); }}>{t.form.another}</Button>
          </div>
        </motion.div>
      </div>
    );
  }

  const minMembers = Math.max(min - 1, 0);

  return (
    <div className="max-w-3xl">
      <header className="rounded-2xl overflow-hidden bg-[#292563] text-white relative">
        <div className="absolute inset-y-0 end-0 w-1.5 bg-brand-gradient" aria-hidden />
        <div className="px-6 sm:px-8 py-7">
          <p className="text-[13px] font-semibold text-white/75">{t.form.badge}</p>
          <h1 className="mt-2 text-[24px] sm:text-[30px] font-bold leading-tight">{t.form.title}</h1>
          <p className="mt-3 text-white/85 leading-7 max-w-[62ch]">{fmt(t.form.lead, { min, max })}</p>
        </div>
      </header>

      <div className="mt-4 flex gap-3 rounded-2xl border border-line px-5 py-4">
        <Crown className="size-5 text-accent shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">{t.form.leaderOnlyTitle}</p>
          <p className="text-[14px] text-ink-2 leading-6">{t.form.leaderOnlyBody}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {!configured && <Notice tone="warn">{t.form.notConfigured}</Notice>}
        {!isAdmin && !formOpen && <Notice tone="danger">{t.form.closed}</Notice>}
        {!isAdmin && formOpen && !canRegister && <Notice tone="danger">{t.form.noPermission}</Notice>}
        {notice && (
          <Notice
            tone={queued ? "warn" : "brand"}
            action={
              !queued && (
                <button
                  type="button"
                  onClick={() => {
                    setData(blank(min));
                    setErrors({});
                    setNotice(undefined);
                    setKey(crypto.randomUUID());
                  }}
                  className="text-[13px] font-semibold text-brand hover:underline shrink-0"
                >
                  {t.form.discardDraft}
                </button>
              )
            }
          >
            {notice}
          </Notice>
        )}
      </div>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-10">
        <fieldset disabled={!allowed || sending || queued} className="contents">
          <Section n={1} title={t.form.s1} lead={t.form.s1Lead}>
            <MemberCard
              index={0}
              member={data.members[0]}
              errors={errors}
              errText={errText}
              onChange={(p) => setMember(0, p)}
              clearErr={clearErr}
              title={t.form.leader}
              tag={t.form.leaderTag}
              icon={<Crown className="size-[18px] text-accent" />}
            />
          </Section>

          <Section
            n={2}
            title={t.form.s2}
            lead={fmt(t.form.s2Lead, { min, max, minMembers })}
            aside={
              <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line text-[13px] font-semibold text-ink-2">
                <Users className="size-4 text-accent" />
                <span className="num">{fmt(t.form.count, { n: data.members.length, max })}</span>
              </span>
            }
          >
            {errors.team && <p className="text-[13px] text-danger -mt-2 mb-3">{errText(errors.team)}</p>}
            <div className="flex flex-col gap-4">
              <AnimatePresence initial={false}>
                {data.members.slice(1).map((m, j) => {
                  const i = j + 1;
                  const required = i < min;
                  return (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <MemberCard
                        index={i}
                        member={m}
                        errors={errors}
                        errText={errText}
                        onChange={(p) => setMember(i, p)}
                        clearErr={clearErr}
                        title={fmt(t.form.member, { n: i + 1 })}
                        tag={required ? t.form.requiredTag : t.form.optionalTag}
                        tagTone={required ? "warn" : "neutral"}
                        onRemove={
                          !required && i === data.members.length - 1
                            ? () => setData((d) => ({ ...d, members: d.members.slice(0, -1) }))
                            : undefined
                        }
                      />
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {data.members.length < max && (
                <button
                  type="button"
                  onClick={() => setData((d) => ({ ...d, members: [...d.members, emptyMember()] }))}
                  className="flex items-center justify-center gap-2 h-14 rounded-2xl border-2 border-dashed border-line-strong text-[15px] font-semibold text-brand hover:border-accent hover:bg-brand-soft transition-colors"
                >
                  <Plus className="size-5" />
                  {t.form.addMember}
                  <span className="num text-[13px] text-ink-3 font-normal">{fmt(t.form.remaining, { n: max - data.members.length })}</span>
                </button>
              )}
            </div>
          </Section>

          <Section n={3} title={t.form.s3}>
            <ChoiceGroup
              name="experience"
              label={t.form.s3q}
              error={errText(errors.experience)}
              value={data.experience}
              onChange={(v) => {
                setData((d) => ({ ...d, experience: v }));
                clearErr("experience");
              }}
              options={experienceIds.map((id) => ({ value: id, label: t.experience[id] }))}
            />
          </Section>

          <Section n={4} title={t.form.s4} lead={t.form.s4Lead} icon={<Lightbulb className="size-5 text-accent" />}>
            <div className="flex flex-col gap-5">
              <Field label={t.form.projectName} htmlFor="projectName" required error={errText(errors.projectName)}>
                <Input
                  id="projectName"
                  placeholder={t.form.projectNamePh}
                  value={data.projectName}
                  maxLength={120}
                  invalid={!!errors.projectName}
                  onChange={(e) => {
                    setData((d) => ({ ...d, projectName: e.target.value }));
                    clearErr("projectName");
                  }}
                />
              </Field>
              <Field label={t.form.description} htmlFor="description" required error={errText(errors.description)}>
                <Textarea
                  id="description"
                  placeholder={t.form.descriptionPh}
                  value={data.description}
                  maxLength={DESCRIPTION_MAX}
                  invalid={!!errors.description}
                  onChange={(e) => {
                    setData((d) => ({ ...d, description: e.target.value }));
                    clearErr("description");
                  }}
                />
                <p className={`num text-[13px] text-end ${data.description.length >= DESCRIPTION_MAX ? "text-danger" : data.description.length > DESCRIPTION_MAX * 0.9 ? "text-warn" : "text-ink-3"}`} dir="ltr" aria-live="polite">
                  {data.description.length} / {DESCRIPTION_MAX}
                </p>
              </Field>
            </div>
          </Section>

          <Section n={5} title={t.form.s5} icon={<Globe2 className="size-5 text-accent" />}>
            <ChoiceGroup
              name="sdg"
              label={t.form.s5q}
              error={errText(errors.sdg)}
              value={data.sdg ? String(data.sdg) : ""}
              onChange={(v) => {
                setData((d) => ({ ...d, sdg: Number(v) }));
                clearErr("sdg");
              }}
              numbered
              columns
              options={t.sdgs.map((label, i) => ({ value: String(i + 1), label }))}
            />
          </Section>

          <section className={`rounded-2xl border-2 px-5 sm:px-6 py-5 ${errors.eligibility ? "border-danger" : "border-accent/35"} bg-brand-soft`}>
            <h2 className="flex items-center gap-2 text-[18px] font-bold">
              <ShieldCheck className="size-5 text-accent" />
              {t.form.eligibilityTitle}
            </h2>
            <div className="mt-3" data-invalid={errors.eligibility ? "true" : undefined}>
              <Checkbox
                checked={data.eligibility}
                invalid={!!errors.eligibility}
                onChange={(v) => {
                  setData((d) => ({ ...d, eligibility: v }));
                  clearErr("eligibility");
                }}
                label={<>{fmt(t.form.eligibility, { min, max })} <span className="text-danger">*</span></>}
              />
              {errors.eligibility && <p className="mt-2 text-[13px] text-danger">{errText(errors.eligibility)}</p>}
            </div>
          </section>
        </fieldset>

        <div className="rounded-2xl border border-line px-5 sm:px-6 py-5 flex flex-col gap-4">
          <p className="text-[14px] text-ink-2 leading-6">{t.form.submitNote}</p>
          {submitError && <Notice tone="danger">{submitError}</Notice>}
          <Button type="submit" size="lg" loading={sending} disabled={!allowed || queued || !configured} className="w-full sm:w-auto sm:self-end">
            {sending ? t.form.submitting : t.form.submit}
            {!sending && <ArrowLeft className="size-[18px] ltr:rotate-180" />}
          </Button>
        </div>
      </form>

      <AnimatePresence>
        {confirming && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="fixed inset-0 z-50 grid place-items-center bg-black/45 px-4" onClick={() => setConfirming(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-solid border border-line p-6 shadow-xl"
            >
              <h2 id="confirm-title" className="text-[20px] font-bold">{t.form.confirmTitle}</h2>
              <p className="mt-2 text-ink-2 leading-7">{fmt(t.form.confirmBody, { project: data.projectName, n: data.members.length })}</p>
              <ul className="mt-3 text-[14px] text-ink-2 flex flex-col gap-1">
                {data.members.map((m, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="truncate">{m.firstName} {m.lastName}</span>
                    <span className="text-ink-3 truncate">{uniName(m.university) || m.universityOther}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <Button variant="outline" onClick={() => setConfirming(false)}>{t.form.review}</Button>
                <Button onClick={confirmSend} autoFocus>{t.form.confirmBtn}</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Section({ n, title, lead, aside, icon, children }: { n: number; title: string; lead?: string; aside?: React.ReactNode; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-[20px] sm:text-[22px] font-bold">
          <span className="num size-9 shrink-0 rounded-full bg-[#292563] text-white grid place-items-center text-[15px]">{n}</span>
          {icon}
          {title}
        </h2>
        {aside}
      </div>
      {lead && <p className="mt-2 text-[14.5px] text-ink-2 leading-7 max-w-[68ch]">{lead}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function MemberCard({
  index, member, errors, errText, onChange, clearErr, title, tag, tagTone = "brand", icon, onRemove,
}: {
  index: number;
  member: Member;
  errors: FieldErrors;
  errText: (c?: string) => string | undefined;
  onChange: (p: Partial<Member>) => void;
  clearErr: (p: string) => void;
  title: string;
  tag: string;
  tagTone?: "brand" | "warn" | "neutral";
  icon?: React.ReactNode;
  onRemove?: () => void;
}) {
  const { t, locale } = useI18n();
  const p = `members.${index}.`;
  const id = (f: string) => `m${index}-${f}`;
  const err = (f: string) => errText(errors[p + f]);
  const upd = (f: keyof Member) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    onChange({ [f]: e.target.value } as Partial<Member>);
    clearErr(p + f);
  };
  const colleges = collegesFor(member.university);
  const tagCls = { brand: "bg-brand-soft text-brand border-accent/30", warn: "bg-warn-soft text-warn border-warn/30", neutral: "bg-surface-2 text-ink-2 border-line" }[tagTone];

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3 pb-4 mb-5 border-b border-line">
        {icon}
        <h3 className="text-[17px] font-bold">{title}</h3>
        <span className={`h-7 px-3 inline-flex items-center rounded-full border text-[12.5px] font-semibold ${tagCls}`}>{tag}</span>
        {onRemove && (
          <button type="button" onClick={onRemove} className="ms-auto inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[13px] font-semibold text-ink-3 hover:text-danger hover:bg-danger-soft">
            <Trash2 className="size-4" />
            {t.form.removeMember}
          </button>
        )}
      </div>
      <div className="grid sm:grid-cols-2 gap-x-4 gap-y-5">
        <Field label={t.form.firstName} htmlFor={id("first")} required error={err("firstName")}>
          <Input id={id("first")} autoComplete={index === 0 ? "given-name" : "off"} placeholder={t.form.firstName} value={member.firstName} onChange={upd("firstName")} invalid={!!errors[p + "firstName"]} maxLength={60} />
        </Field>
        <Field label={t.form.lastName} htmlFor={id("last")} required error={err("lastName")}>
          <Input id={id("last")} autoComplete={index === 0 ? "family-name" : "off"} placeholder={t.form.lastName} value={member.lastName} onChange={upd("lastName")} invalid={!!errors[p + "lastName"]} maxLength={60} />
        </Field>
        <Field label={t.form.email} htmlFor={id("email")} required error={err("email")}>
          <Input id={id("email")} type="email" inputMode="email" dir="ltr" placeholder="student@university.edu.eg" value={member.email} onChange={upd("email")} invalid={!!errors[p + "email"]} maxLength={160} />
        </Field>
        <Field label={t.form.phone} htmlFor={id("phone")} required error={err("phone")}>
          <Input id={id("phone")} type="tel" inputMode="tel" dir="ltr" placeholder="+20 100 000 0000" value={member.phone} onChange={upd("phone")} invalid={!!errors[p + "phone"]} maxLength={30} />
        </Field>
        <Field label={t.form.university} htmlFor={id("uni")} required error={err("university")}>
          <Select
            id={id("uni")}
            value={member.university}
            invalid={!!errors[p + "university"]}
            onChange={(e) => {
              onChange({ university: e.target.value, college: "", collegeOther: "", universityOther: "", department: "", academicId: "" });
              clearErr(p + "university");
            }}
          >
            <option value="">{t.form.universityPh}</option>
            {universities.map((u) => <option key={u.id} value={u.id}>{u[locale]}</option>)}
          </Select>
        </Field>
        <Field label={t.form.college} htmlFor={id("college")} required error={err("college")}>
          <Select id={id("college")} value={member.college} disabled={!member.university} invalid={!!errors[p + "college"]} onChange={upd("college")}>
            <option value="">{member.university ? t.form.collegePh : t.form.collegeFirst}</option>
            {colleges.map((c) => <option key={c.id} value={c.id}>{c[locale]}</option>)}
          </Select>
        </Field>
        {member.university === OTHER && (
          <Field label={t.form.universityOther} htmlFor={id("uniOther")} required error={err("universityOther")}>
            <Input id={id("uniOther")} value={member.universityOther} onChange={upd("universityOther")} invalid={!!errors[p + "universityOther"]} maxLength={120} />
          </Field>
        )}
        {member.college === OTHER && (
          <Field label={t.form.collegeOther} htmlFor={id("colOther")} required error={err("collegeOther")} className={member.university === OTHER ? "" : "sm:col-start-2"}>
            <Input id={id("colOther")} value={member.collegeOther} onChange={upd("collegeOther")} invalid={!!errors[p + "collegeOther"]} maxLength={120} />
          </Field>
        )}
        {member.university === BATU && (
          <>
            <Field label={t.form.department} htmlFor={id("dept")} required error={err("department")}>
              <Input id={id("dept")} value={member.department} onChange={upd("department")} invalid={!!errors[p + "department"]} maxLength={80} />
            </Field>
            <Field label={t.form.academicId} htmlFor={id("acad")} required error={err("academicId")}>
              <Input id={id("acad")} inputMode="numeric" dir="ltr" value={member.academicId} onChange={upd("academicId")} invalid={!!errors[p + "academicId"]} maxLength={20} />
            </Field>
          </>
        )}
      </div>
    </div>
  );
}

function ChoiceGroup({
  name, label, options, value, onChange, error, numbered, columns,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  error?: string;
  numbered?: boolean;
  columns?: boolean;
}) {
  return (
    <fieldset data-invalid={error ? "true" : undefined} tabIndex={error ? -1 : undefined}>
      <legend className="text-[15px] font-semibold mb-3">
        {label} <span className="text-danger" aria-hidden>*</span>
      </legend>
      <div className={`grid gap-2.5 ${columns ? "sm:grid-cols-2" : ""}`}>
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              className={`flex items-center gap-3 min-h-14 px-4 py-3 rounded-xl border cursor-pointer transition-colors duration-150 ${checked ? "border-accent bg-brand-soft" : error ? "border-danger/50" : "border-line hover:border-line-strong hover:bg-surface"}`}
            >
              <input type="radio" name={name} value={o.value} checked={checked} onChange={() => onChange(o.value)} className="size-5 shrink-0 accent-[var(--accent)]" />
              {numbered && <span className="num size-8 shrink-0 rounded-lg bg-[#292563] text-white grid place-items-center text-[14px] font-bold">{o.value}</span>}
              <span className={`text-[15px] leading-6 ${checked ? "font-semibold text-ink" : "text-ink"}`}>{o.label}</span>
            </label>
          );
        })}
      </div>
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
    </fieldset>
  );
}

