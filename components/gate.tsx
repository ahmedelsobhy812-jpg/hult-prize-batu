import { Clock3, Ban } from "lucide-react";
import { getDict } from "@/lib/i18n/server";
import { Wordmark } from "./brand";
import { LogoutButton } from "./logout-button";

export async function AccountGate({ status }: { status: "pending" | "disabled" }) {
  const { t } = await getDict();
  const Icon = status === "pending" ? Clock3 : Ban;
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="h-16 flex items-center px-4 sm:px-8"><Wordmark name={t.brand.name} /></header>
      <main className="flex-1 grid place-items-center px-4">
        <div className="max-w-md">
          <Icon className={`size-9 ${status === "pending" ? "text-warn" : "text-danger"}`} />
          <h1 className="mt-4 text-[26px] font-bold">{status === "pending" ? t.gate.pendingTitle : t.gate.disabledTitle}</h1>
          <p className="mt-2 text-ink-2 leading-7">{status === "pending" ? t.gate.pendingBody : t.gate.disabledBody}</p>
          <div className="mt-6"><LogoutButton /></div>
        </div>
      </main>
    </div>
  );
}
