"use client"

import { useAuth } from '../../context/AuthContext';
import { useRouter } from 'next/navigation';
import Link from "@/app/components/app-link";
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';


export default function ContactsPage() {
    const { lang } = useAuth() as {
        user?: unknown;
        isAuthenticated?: boolean;
        lang?: Record<string, string> | null;
        updateLang?: (lang: string) => void;
    };

    return (
        <div className="flex flex-col justify-center items-center gap-3 pt-3 pb-24 lg:pb-3">
            <div className="w-full max-w-4xl flex items-center">
                <Link href="/about" className="cursor-pointer w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,padding,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 px-3 lg:px-0 cursor-pointer"><Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" /> {lang?.contacts} </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 w-full max-w-4xl items-cente justify-center gap-3 px-3 lg:px-0 transition-[padding] ease-[ease] duration-300">

                <a target="_blank" rel="noopener noreferrer" href="https://t.me/zypocc" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/zypo/logo.webp" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-blue-400 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/tg.png" alt="Telegram" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">Zypo</span>
                        <span className="text-zinc-300">@zypocc</span>
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://vk.com/ancial" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/zypo/logo.webp" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-blue-500 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/vk.png" alt="VK" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">Zypo</span>
                        <span className="text-zinc-300">@ancial</span>
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://max.ru/join/uv2IksDpcTpFQ3-AP7jn7rLkLUIFpTv8G6GczqLi7FE" className="relative group border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative shrink-0">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/logos/ancial.png" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-purple-700 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/max.png" alt="Max" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">Ancial</span>
                        <span className="text-zinc-300 text-xs">В Max нет тегов, поэтому канал приватный</span>
                    </div>
                    <div className="w-full h-full opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300 rounded-full bg-zinc-800 flex flex-col items-center justify-center text-center text-sm text-zinc-300 absolute top-0 left-0 p-3">
                        Одумайся, у нас же есть Telegram, зачем тебе Max?
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://t.me/ancialen" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/logos/ancial.png" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-blue-400 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/tg.png" alt="Telegram" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">Ancial English</span>
                        <span className="text-zinc-300">@ancialen</span>
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://x.com/zypo_cc" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/zypo/logo.webp" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-slate-900 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/x.png" alt="X" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">Zypo</span>
                        <span className="text-zinc-300">@zypo_cc</span>
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://t.me/ancialtoken" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/logos/ANCItoken.png" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-blue-400 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/tg.png" alt="Telegram" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">Ancial Token</span>
                        <span className="text-zinc-300">@ancialtoken</span>
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://t.me/zeniflow" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/logos/zeni.png" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-blue-400 shadow">
                            <AppImage skeleton={false} width={14} height={14} className="w-3.5 h-3.5" src="/img/socials/tg.png" alt="Telegram" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">ZeniFlow</span>
                        <span className="text-zinc-300">@zeniflow</span>
                    </div>
                </a>

                <a target="_blank" rel="noopener noreferrer" href="https://dzen.ru/znflw" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-900 rounded-full shadow relative">
                        <AppImage fill sizes="56px" className="absolute inset-0 h-full w-full rounded-full object-cover" src="/img/logos/zeni.png" alt="" />
                        <div className="w-5 h-5 absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-black shadow">
                            <Icon name="IC-dzen-logo" className="w-3.5 h-3.5 fill-white" />
                        </div>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">ZeniFlow</span>
                        <span className="text-zinc-300">@znflw</span>
                    </div>
                </a>

                <a target="_blank" href="mailto:contact@zypo.cc" className="border border-zinc-600/30 rounded-full p-1 bg-zinc-900 flex items-center hover:bg-zinc-800 transition-[background-color,box-shadow,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer hover:shadow-lg hover:shadow-blue-400/25 gap-1.5">
                    <div className="w-14 h-14 flex items-center justify-center bg-zinc-600 rounded-full shadow">
                        <Icon name="IC-email" className="w-10 h-10 fill-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold">{lang?.email}</span>
                        <span className="text-zinc-300">contact@zypo.cc</span>
                    </div>
                </a>

            </div>
        </div>
    );
}
