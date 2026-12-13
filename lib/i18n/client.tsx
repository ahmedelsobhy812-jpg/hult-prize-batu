"use client";

import { createContext, useContext } from "react";
import { dictionaries, type Dict, type Locale } from "./dict";

const Ctx = createContext<{ locale: Locale; t: Dict }>({ locale: "ar", t: dictionaries.ar });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, t: dictionaries[locale] }}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
