import Image from "next/image";

export function ArchBand({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 900 950" preserveAspectRatio="none" className={`flip-rtl ${className}`} aria-hidden>
      <defs>
        <linearGradient id="hp-band" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#292563" />
          <stop offset="0.38" stopColor="#7e288b" />
          <stop offset="0.72" stopColor="#dc2f98" />
          <stop offset="0.86" stopColor="#fc329b" />
          <stop offset="1" stopColor="#fb0001" />
        </linearGradient>
      </defs>
      <path d="M0 0H900C590 95 412 400 412 950H0Z" fill="url(#hp-band)" />
    </svg>
  );
}

export function Emblem({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <Image src="/brand/emblem.png" alt="" width={size} height={size} className={`rounded-[7px] ${className}`} priority />
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <>
      <Image src="/brand/logo-light.png" alt="EF Hult Prize" width={1392} height={950} className={`dark:hidden ${className}`} priority />
      <Image src="/brand/logo-dark.png" alt="EF Hult Prize" width={1392} height={950} className={`hidden dark:block ${className}`} priority />
    </>
  );
}

export function Wordmark({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <Emblem size={30} />
      <span className="font-bold text-[15px] leading-none">{name}</span>
    </span>
  );
}
