export default function FeedPostSkeleton() {
  return (
    <div className="loading-skeleton border border-zinc-600/30 p-3 transition ease-[ease] duration-300 rounded-3xl bg-zinc-900 flex flex-col w-full shadow gap-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full shadow animate-pulse bg-zinc-700 shrink-0" />
        <div className="h-10 flex flex-col justify-between py-0.5">
          <span className="bg-zinc-700 animate-pulse rounded-full h-4 w-28" />
          <span className="bg-zinc-700 animate-pulse rounded-full h-3 w-16" />
        </div>
      </div>
      <div className="bg-zinc-700 animate-pulse h-8 w-32 rounded-full" />
      <div className="bg-zinc-700 animate-pulse h-6 w-64 rounded-full" />
      <div className="animate-pulse bg-zinc-700 h-5 w-56 rounded-full" />
    </div>
  );
}
