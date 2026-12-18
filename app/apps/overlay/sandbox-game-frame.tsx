import { gameOverlayFrameClass } from './game-overlay-frame';

/** Third-party games always have an opaque origin. Do not pass account data into this frame. */
export default function SandboxGameFrame({ title, url }: { title: string; url: string }) {
  return (
    <iframe
      title={title}
      src={url}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      allowFullScreen
      className={gameOverlayFrameClass}
    />
  );
}
