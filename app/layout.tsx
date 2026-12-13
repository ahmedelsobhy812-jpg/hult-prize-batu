import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/cairo";
import "./globals.css";
import { getDict } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import { ConnectionBanner } from "@/components/connection-banner";
import { Toaster } from "@/components/toast";
import { Intro } from "@/components/intro";
import { introScript } from "@/lib/intro-script";
import { LangCurtain } from "@/components/lang-curtain";
import { NavigationProgress } from "@/components/navigation-progress";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return {
    title: { default: t.brand.name, template: `%s · ${t.brand.name}` },
    description: t.landing.lead,
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f2fb" },
    { media: "(prefers-color-scheme: dark)", color: "#05040b" },
  ],
};

const themeScript = `(function(){try{var m=document.cookie.match(/(?:^|; )theme=(light|dark|system)/);var t=m?m[1]:'system';if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getDict();
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      data-theme={theme === "dark" || theme === "light" ? theme : undefined}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + ";" + introScript }} />
      </head>
      <body className="min-h-dvh">
        <I18nProvider locale={locale}>
  <NavigationProgress />

  <div className="aurora" aria-hidden>
    <i />
    <span className="aurora-grain" />
  </div>

  <ConnectionBanner />
  {children}
  <Toaster />
  <LangCurtain />
  <Intro />
   </I18nProvider>
      </body>
    </html>
  );
}
