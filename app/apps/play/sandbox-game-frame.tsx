/** Third-party games always have an opaque origin. Do not pass account data into this frame. */
export default function SandboxGameFrame({ title, url }: { title: string; url: string }) {
  return (
    <iframe
      title={title}
      src={url}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      allowFullScreen
      className="min-h-[65dvh] w-full rounded-3xl border border-zinc-600/30 bg-black"
    />
  );
}
