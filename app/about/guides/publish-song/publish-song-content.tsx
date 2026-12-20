'use client';

import Link from "@/app/components/app-link";
import { useAuth } from '../../../context/AuthContext';
import AppImage from '../../../components/app-image';
import Icon from '../../../components/svg-icon';

export default function GuidesPage() {
  const { lang } = useAuth();
  return (
    <div className="flex flex-col jusitify-center items-center gap-3 py-3">
        <div className="w-full max-w-4xl">
            <Link href="/about/guides" className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,padding,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 px-3 lg:px-0 cursor-pointer"><Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" /> {lang?.guides} </Link>
        </div>
        
        <div className="flex flex-col w-full max-w-4xl pb-64">
            <h1 className="w-full text-2xl text-zinc-100 px-3 lg:px-0 font-bold">Как опубликовать песню?</h1>
            
            <span className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3">В этом гайде рассмотрим 2 способа публикации песни. Первый - через плейлист &quot;Избранное&quot;, второй - через Creators в виде альбома/сингла.</span>
            
            <div className="px-3 pt-3 lg:px-0 w-full max-w-4xl">
                <div className="border border-zinc-600/30 p-3 bg-blue-500/25 text-blue-500 shadow rounded-3xl flex items-center w-full gap-3">
                    <Icon name="IC-warning" className="w-8 h-8 fill-blue-500" />
                    <span className="text-sm lg:text-base w-full">Ограничение - <b>10МБ</b> на трек, до 10-ти треков в альбоме.</span>
                </div>
            </div>
            
            <div className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3 flex flex-col">
                <span>Начнём с простой загрузки MP3 через &quot;Избранное&quot;, трек так же будет доступен для других пользователей и появится в Creators.</span>
                <span>1. Проверьте, есть ли у вас плейлист &quot;Избранное&quot;, если нет - добавьте 1 любой трек в избранное с помощью &quot;сердечка&quot;, плейлист &quot;Избранное&quot; создастся автоматически.</span>
                <span>2. Перейдите в плейлист &quot;Избранное&quot;.</span>
                <span>3. Нажмите кнопку &quot;Добавить&quot; и загрузите MP3 файл.</span>
                <div className="w-full">
                    <AppImage width={814} height={430} sizes="(max-width: 420px) 100vw, 384px" src="/img/guides/publish-song/pulse-add-track1.png" loading="lazy" className="inline w-full max-w-sm rounded-2xl shadow border border-zinc-600/30" alt="Guide step 1"/>
                    <AppImage width={1170} height={332} sizes="(max-width: 420px) 100vw, 384px" src="/img/guides/publish-song/pulse-add-track2.png" loading="lazy" className="inline w-full max-w-sm rounded-2xl shadow border border-zinc-600/30" alt="Guide step 2"/>
                </div>
                <span>4. Трек загружен, добавьте ему название, укажите артиста, загрузите обложку, выберите язык и наличие нецензурной лексики.<br/><b className="text-amber-500">Это желательно сделать, чтобы трек точно перешёл из статуса &quot;Не обработано&quot; в &quot;Доступно&quot;.</b><br/><b className="text-red-500">Если вдруг трек не появился - проверьте его в Creators, если он завис - удалите и загрузите снова.</b></span>
                <span>ПОЗДРАВЛЯЕМ! Трек успешно опубликован! Его могут слушать другие пользователи, он автоматически появится в Creators, где вы сможете выбрать жанр или привязать его к артисту, а так же в плейлисте &quot;Новое&quot;.</span>
            </div>
            
            <div className="w-full text-lg text-zinc-200 px-3 lg:px-0 pt-3 flex flex-col">
                <span>Теперь рассмотрим <b className="text-lime-500">Creators</b> для публикации альбома:</span>
                <span>1. <Link className="text-blue-500 hover:text-blue-600 cursor-pointer active:scale-95 transition-[color,scale,transform] ease-[ease] duration-300" href="/pulse/my">Откройте</Link> вашу страницу в Pulse.</span>
                <span>2. Найдите кнопку <Link className="text-blue-500 hover:text-blue-600 cursor-pointer active:scale-95 transition-[color,scale,transform] ease-[ease] duration-300" href="/creators/pulse/">&quot;Creators&quot;</Link> и нажмите на нее.</span>
                <AppImage width={768} height={332} sizes="(max-width: 420px) 100vw, 384px" src="/img/guides/publish-song/pulse-add-track3.png" loading="lazy" className="max-w-sm rounded-2xl shadow border border-zinc-600/30" alt="Guide step 3"/>
                <span>3. В верхнем меню выберите &quot;Альбомы&quot; и нажмите на &quot;плюсик&quot;.</span>
                <AppImage width={768} height={332} sizes="(max-width: 420px) 100vw, 384px" src="/img/guides/publish-song/pulse-add-track4.png" loading="lazy" className="max-w-sm rounded-2xl shadow border border-zinc-600/30" alt="Guide step 4"/>
                <span>4. Заполните данные: название, артист, обложка, язык, наличие нецензурной лексики, жанр.</span>
                <span>5. Загружайте треки по одному, если у MP3-файла есть метаданные - они будут автоматически заполнены.</span>
                <span>6. Проверьте информацию и опубликуйте альбом.</span>
                <span>После загрузки альбома он станет доступен для других пользователей, в разделе &quot;Creators&quot; можно будет привязать его к артисту.</span>
            </div>
        </div>
    </div>    
  );
}
