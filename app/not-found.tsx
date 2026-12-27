"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./context/AuthContext";
import { useRegisterNotFoundPage } from "./lib/not-found-state";
import Link from "@/app/components/app-link";

export default function NotFound() {
  useRegisterNotFoundPage();
  const { lang } = useAuth() as { lang?: Record<string, string> | null };
  const router = useRouter();
  const timerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const timeouts = [
      setTimeout(() => {
        if (timerRef.current) timerRef.current.textContent = lang?.pagenotfoundtimer2 ?? null;
      }, 1000),
      setTimeout(() => {
        if (timerRef.current) timerRef.current.textContent = lang?.pagenotfoundtimer1 ?? null;
      }, 2000),
      setTimeout(() => {
        if (timerRef.current) timerRef.current.textContent = lang?.pagenotfoundredirecting ?? null;
      }, 3000),
      setTimeout(() => {
        if (timerRef.current) timerRef.current.textContent = lang?.pagenotfounderror ?? null;
      }, 4500),
      setTimeout(() => {
        if (timerRef.current) timerRef.current.textContent = lang?.pagenotfoundwhy ?? null;
      }, 6500),
      setTimeout(() => {
        //router.push("/");
      }, 3000),
    ];

    return () => {
      timeouts.forEach((id) => clearTimeout(id));
    };
  }, [lang?.pagenotfounderror, lang?.pagenotfoundtimer1, lang?.pagenotfoundtimer2, lang?.pagenotfoundredirecting, lang?.pagenotfoundhome, lang?.pagenotfoundwhy, router]);

  return (
    <div className="home-route flex isolate h-[100dvh] max-h-[100dvh] min-h-[100dvh] w-full flex-col items-center justify-center">
      <style jsx global>{`
        @font-face {
          font-family: 'NauryzRedKedsWeather';
          src: url('/fonts/NauryzRedKeds.woff2') format('woff2');
          font-display: swap;
        }

        .cutetext {
          font-family: 'NauryzRedKedsWeather', sans-serif;
          font-style: normal;
          font-weight: 700;
          line-height: 100%;
          margin-top: 0.75rem;
        }
      `}</style>
      <video
        id="videobackground"
        autoPlay
        muted

        preload="none"
        playsInline
        className="z-[1] absolute inset-0 w-full h-full object-cover opacity-50 transition ease-[ease] duration-300 pointer-events-none select-none"
        src="/img/backgrounds/404.webm"
      />
      <span className="z-10 text-[128px] font-bold cutetext">404</span>
      <span className="z-10 text-3xl font-bold text-white">{lang?.pagenotfound}</span>
      <span className="hidden z-10 text-xl text-zinc-300">{lang?.pagenotfoundredir}</span>
      <span ref={timerRef} className="hidden z-10 text-lg text-zinc-400">
        {lang?.pagenotfoundtimer3}
      </span>
      <Link href="/" className="glass-panel [--glass-alpha:0] [--glass-sat:2] z-10 px-3 py-2.5 hover:[--glass-tint:var(--color-zinc-800)] hover:[--glass-alpha:1] mt-3 border border-zinc-600/30 rounded-3xl transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 cursor-pointer active:scale-95">{lang?.gotohome}</Link>
    </div>
  );
}