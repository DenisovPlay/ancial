"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";

import Icon from "../../components/svg-icon";
import { useAuth } from "../../context/AuthContext";
import { useAppearanceMotion } from "../../lib/use-appearance";
import { LEGAL_CATALOG } from "./documents/catalog";
import type { LegalLang } from "./documents/types";

type LangFilter = "all" | LegalLang;

function LegalLangFlag({ code }: { code: LegalLang }) {
  if (code === "ru") {
    return (
      <svg viewBox="0 0 24 24" className="w-full h-full block" aria-hidden="true">
        <rect width="24" height="8" y="0" fill="#FFFFFF" />
        <rect width="24" height="8" y="8" fill="#0039A6" />
        <rect width="24" height="8" y="16" fill="#D52B1E" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-full h-full block" aria-hidden="true">
      <rect width="24" height="24" fill="#012169" />
      <path d="M0 0L24 24M24 0L0 24" stroke="#FFFFFF" strokeWidth="4.8" />
      <path
        d="M0 1.1L12 13.1M12 10.9L24 22.9M24 -1.1L12 10.9M0 25.1L12 13.1"
        stroke="#C8102E"
        strokeWidth="1.6"
      />
      <path d="M12 0V24M0 12H24" stroke="#FFFFFF" strokeWidth="6.4" />
      <path d="M12 0V24M0 12H24" stroke="#C8102E" strokeWidth="3.6" />
    </svg>
  );
}

/** Список юридических документов: у каждого свой адрес /about/legal/<slug>. */
export default function LegalContent() {
  const { lang } = useAuth();
  const smooth = useAppearanceMotion().expand;
  const [filter, setFilter] = useState<LangFilter>("all");
  const docs = LEGAL_CATALOG.filter((doc) => filter === "all" || doc.lang === filter);

  return (
    <div className="flex flex-col items-center gap-3 pt-3 pb-24 lg:pb-3">
      <div className="w-full max-w-4xl flex sm:items-center flex-col sm:flex-row">
        <Link
          href="/about"
          className="w-fit text-3xl font-extralight hover:text-zinc-300 duration-300 active:scale-95 flex items-center gap-1.5 px-3 lg:px-0 cursor-pointer"
        >
          <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
          {lang?.documents || "Документы"}
        </Link>
        <div className="flex-grow"></div>
        <LayoutGroup id="legal-lang-filter">
          <div
            role="group"
            aria-label={lang?.legal_lang_filter || "Язык документов"}
            className="shrink-0 w-fit rounded-full bg-zinc-900/95 border border-zinc-600/30 p-1 duration-300 flex items-center mx-3 mt-3 sm:mt-0 sm:mx-0 sm:mr-3 lg:mr-0"
          >
            <button
              type="button"
              aria-label={lang?.legal_filter_all || "Все"}
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
              className="relative aspect-square h-10 w-10 p-2 lg:text-lg rounded-full duration-300 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              {filter === "all" && (
                <motion.span
                  layoutId="legal-lang-pill"
                  transition={smooth ? { type: "spring", stiffness: 450, damping: 35 } : { duration: 0 }}
                  className="absolute inset-0 rounded-full bg-zinc-800 border border-zinc-600/30"
                />
              )}
              <Icon name="IC-globe" className={`relative z-10 w-6 h-6 inline duration-300 ${filter === "all" ? "fill-white" : "fill-zinc-400 hover:fill-zinc-200"}`} />
            </button>
            <button
              type="button"
              aria-pressed={filter === "ru"}
              onClick={() => setFilter("ru")}
              className={`relative h-10 px-4 lg:text-lg rounded-full duration-300 flex items-center justify-center active:scale-95 cursor-pointer ${filter === "ru" ? "text-white" : "text-zinc-400 hover:text-zinc-200"}`}
            >
              {filter === "ru" && (
                <motion.span
                  layoutId="legal-lang-pill"
                  transition={smooth ? { type: "spring", stiffness: 450, damping: 35 } : { duration: 0 }}
                  className="absolute inset-0 rounded-full bg-zinc-800 border border-zinc-600/30"
                />
              )}
              <span className="relative z-10">Русский</span>
            </button>
            <button
              type="button"
              aria-pressed={filter === "en"}
              onClick={() => setFilter("en")}
              className={`relative h-10 px-4 lg:text-lg rounded-full duration-300 flex items-center justify-center active:scale-95 cursor-pointer ${filter === "en" ? "text-white" : "text-zinc-400 hover:text-zinc-200"}`}
            >
              {filter === "en" && (
                <motion.span
                  layoutId="legal-lang-pill"
                  transition={smooth ? { type: "spring", stiffness: 450, damping: 35 } : { duration: 0 }}
                  className="absolute inset-0 rounded-full bg-zinc-800 border border-zinc-600/30"
                />
              )}
              <span className="relative z-10">English</span>
            </button>
          </div>
        </LayoutGroup>
      </div>

      <div className="relative w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-3 px-3 lg:px-0">
        <AnimatePresence mode="popLayout" initial={false}>
          {docs.map((doc) => (
            <motion.div
              key={doc.slug}
              layout={smooth ? "position" : false}
              initial={smooth ? { opacity: 0, scale: 0.96 } : false}
              animate={{ opacity: 1, scale: 1 }}
              exit={smooth ? { opacity: 0, scale: 0.96 } : { opacity: 0 }}
              transition={{ duration: smooth ? 0.22 : 0, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              <Link
                href={`/about/legal/${doc.slug}`}
                className="h-full rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 flex items-center gap-3 hover:bg-zinc-800/60 active:scale-95 duration-300 cursor-pointer group"
              >
                <span className="relative w-12 h-12 shrink-0 rounded-full bg-zinc-800 flex items-center justify-center">
                  <Icon name="IC-file" className="w-6 h-6 stroke-white fill-transparent" />
                  <AnimatePresence initial={false}>
                    {filter === "all" ? (
                      // Флаг языка документа — круглым бейджем в углу иконки.
                      <motion.span
                        key="lang-badge"
                        role="img"
                        aria-label={doc.lang === "ru" ? "Русский" : "English"}
                        initial={smooth ? { opacity: 0, scale: 0.75 } : false}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={smooth ? { opacity: 0, scale: 0.75 } : { opacity: 0 }}
                        transition={{ duration: smooth ? 0.16 : 0 }}
                        className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full overflow-hidden border border-zinc-600/30 ring-2 ring-zinc-900 shadow bg-zinc-900"
                      >
                        <LegalLangFlag code={doc.lang} />
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </span>
                <span className="flex flex-col min-w-0 flex-grow">
                  <span className="font-semibold text-white">{doc.title}</span>
                  <span className="text-sm text-zinc-400">{doc.summary}</span>
                </span>
              </Link>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
