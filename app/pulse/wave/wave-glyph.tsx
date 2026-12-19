/**
 * Линейные иконки пресетов и настроений Вейва (24×24, штрих currentColor): единый набор вместо эмодзи,
 * которые выглядят по-разному на разных устройствах. Размер и цвет — классами (`h-6 w-6`, `text-amber-300`).
 */
const SMILE_EYES = <path d="M9 9.5h.01M15 9.5h.01" />;

const DANCE_BARS = (
  <>
    <rect x="3" y="9" width="3" height="6" rx="1.5" />
    <rect x="8" y="5.5" width="3" height="13" rx="1.5" />
    <rect x="13" y="3" width="3" height="18" rx="1.5" />
    <rect x="18" y="7.5" width="3" height="9" rx="1.5" />
  </>
);

const RAP_MIC = (
  <>
    <path d="M5 11a7 7 0 0 0 14 0M12 18v4m-3 0h6" fill="none" />
    <rect x="9" y="3" width="6" height="12" rx="3" />
  </>
);

const ENERGY_BOLT = <path d="M12.15 3.4Q13.4 1.9 13.3 4l-.35 5H19q1.35 0 .53 1.13L11.8 20.6q-1.08 1.48-.98-.35l.3-5.3H5.16q-1.48 0-.59-1.2Z" />;

const ROMANTIC_FLOWER = (
  <>
    <path d="M12 14c-3.5 0-5.5-2.2-5.5-5V6.2a.8.8 0 0 1 1.03-.76A8.3 8.3 0 0 1 10 6.7a9.5 9.5 0 0 1 1.43-2.22.75.75 0 0 1 1.14 0A9.5 9.5 0 0 1 14 6.7a8.3 8.3 0 0 1 2.47-1.26.8.8 0 0 1 1.03.76V9c0 2.8-2 5-5.5 5Z" />
    <path d="M12 14v7" fill="none" />
    <path d="M12 19.5c-2.9 0-5-1.47-5-4 2.9 0 5 1.47 5 4ZM12 19.5c2.9 0 5-1.47 5-4-2.9 0-5 1.47-5 4Z" />
  </>
);

const HOUSE_MARK = <path fillRule="evenodd" d="M10.85 3.85a1.8 1.8 0 0 1 2.3 0l6.15 5.12A2 2 0 0 1 20 10.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5a2 2 0 0 1 .7-1.53ZM9.5 18v-3.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V18Z" />;

const COMPASS = (
  <>
    <circle cx="12" cy="12" r="9" fill="none" />
    <path d="m15.46 8.17-2.04 5.25-5.25 2.04 2.04-5.25Z" />
  </>
);

const WORKOUT_WEIGHTS = (
  <>
    <path d="M8.25 12h7.5" fill="none" />
    <rect x="4.25" y="6.25" width="4" height="11.5" rx="1.5" />
    <rect x="15.75" y="6.25" width="4" height="11.5" rx="1.5" />
    <path d="M4.25 9H3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h1.25M19.75 9H21a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-1.25" />
  </>
);

const NIGHT_MOON = <path d="M19.8 15.15a8.6 8.6 0 1 1-10.95-10.95q.7-.16.6.57a8.05 8.05 0 0 0 9.78 9.78q.73-.1.57.6Z" />;

const ROCK_GUITAR = (
  <g transform="rotate(36 12 12)">
    <path d="M11 9.8V3.5a1 1 0 0 1 2 0v6.3" fill="none" />
    <path fillRule="evenodd" d="M10 10a2.1 2.1 0 0 0 4 0c2.4-.7 4.1.9 3.65 3.12-.2 1.02-.1 1.76.28 2.52C19.14 18.1 16.9 21 12 21s-7.14-2.9-5.93-5.36c.38-.76.48-1.5.28-2.52C5.9 10.9 7.6 9.3 10 10ZM12 13.75a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" />
  </g>
);

const PHONK_TAPE = (
  <path fillRule="evenodd" d="M5 5.5h14A2.5 2.5 0 0 1 21.5 8v8a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 16V8A2.5 2.5 0 0 1 5 5.5ZM8.1 9.5h7.8a2 2 0 0 1 0 4H8.1a2 2 0 0 1 0-4Z" />
);

function ChillHeadphones({ filled = false }: { filled?: boolean }) {
  return (
    <g stroke="currentColor">
      <path d="M4.25 14v-2.75a7.75 7.75 0 0 1 15.5 0V14" fill="none" />
      <rect x="4.25" y="12.75" width="4.75" height="7.75" rx="2" fill={filled ? 'currentColor' : 'none'} />
      <rect x="15" y="12.75" width="4.75" height="7.75" rx="2" fill={filled ? 'currentColor' : 'none'} />
    </g>
  );
}

const GLYPHS: Record<string, React.ReactNode> = {
  // пресеты
  morning: (<><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>),
  commute: (<path d="M3 20 9 4m6 0 6 16M12 5v2m0 4v2m0 4v3" />),
  workout: WORKOUT_WEIGHTS,
  focus: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>),
  evening: (<><path d="M5 17a7 7 0 0 1 14 0" /><path d="M3 20h18M12 5v2M5.6 9l1.4 1.4M18.4 9 17 10.4" /></>),
  night: NIGHT_MOON,
  // настроения
  happy: (<><circle cx="12" cy="12" r="9" />{SMILE_EYES}<path d="M8 14c1 2 2.5 3 4 3s3-1 4-3" /></>),
  sad: (<><circle cx="12" cy="12" r="9" />{SMILE_EYES}<path d="M8 16.5c1-1.8 2.5-2.5 4-2.5s3 .7 4 2.5" /></>),
  funny: (<><circle cx="12" cy="12" r="9" />{SMILE_EYES}<path d="M7.5 13h9a4.5 4.5 0 0 1-9 0z" /></>),
  energetic: ENERGY_BOLT,
  calm: (<path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M5 17h5a2 2 0 0 1 0 4" />),
  romantic: ROMANTIC_FLOWER,
  dark: (<><path d="M5 11a7 7 0 0 1 14 0c0 2-1 3-2 4v3H7v-3c-1-1-2-2-2-4z" /><path d="M9.5 11.5h.01M14.5 11.5h.01" /></>),
  aggressive: (<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z" />),
  dreamy: (<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1A4.5 4.5 0 0 1 17 18z" />),
  chill: <ChillHeadphones />,
  sexy: (<path d="M12 3 20 10l-8 11L4 10z" />),
  scary: (<><path d="M6 20V11a6 6 0 0 1 12 0v9l-2.5-2-2 2-1.5-2-1.5 2-2-2z" /><path d="M9.5 11h.01M14.5 11h.01" /></>),
  rap: RAP_MIC,
  dance: DANCE_BARS,
  phonk: PHONK_TAPE,
  rock: ROCK_GUITAR,
  electronic: (<path d="M2 12h4l2-7 4 14 4-14 2 7h4" />),
  house: HOUSE_MARK,
  lofi: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2" /><path d="M6 12a6 6 0 0 1 6-6m6 6a6 6 0 0 1-6 6" /></>),
  // язык и характер
  any: (<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>),
  instrumental: (<><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>),
  familiar: (<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />),
  balanced: (<path d="M12 4v16m-4 0h8M3 8h18M5 8l-3 6a3 3 0 0 0 6 0L5 8Zm14 0-3 6a3 3 0 0 0 6 0l-3-6Z" />),
  discover: COMPASS,
};

const SOLID: Record<string, React.ReactNode> = {
  morning: <><circle cx="12" cy="12" r="4.8" /><path d="M12 2.5v3m0 13v3m-9.5-9.5h3m13 0h3m-2.8-6.7-2 2m-9.4 9.4-2 2m0-13.4 2 2m9.4 9.4 2 2" stroke="currentColor" strokeWidth="2" /></>,
  commute: <path d="M2 21 8.5 3h2L8 21H2ZM22 21 15.5 3h-2L16 21h6ZM11 4h2v3h-2zm0 6h2v3h-2zm0 6h2v4h-2z" />,
  workout: <g stroke="currentColor">{WORKOUT_WEIGHTS}</g>,
  focus: <><path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z" /><circle cx="12" cy="12" r="3.3" /></>,
  evening: <path d="M5 17a7 7 0 1 1 14 0H5Zm-2 2h18v2H3zm8-16h2v3h-2zM3 8l1.5-1.5 2.3 2.3L5.3 10.3zm14.2.8 2.3-2.3L21 8l-2.3 2.3z" />,
  night: <g stroke="currentColor">{NIGHT_MOON}</g>,
  happy: <path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM9 8a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 9 8Zm6 0a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 15 8Zm-8 5a5 5 0 0 0 10 0h-2a3 3 0 0 1-6 0H7Z" />,
  funny: <path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM9 8a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 9 8Zm6 0a1.2 1.2 0 1 0 0 2.4A1.2 1.2 0 0 0 15 8Zm-8.5 5a5.5 5.5 0 0 0 11 0h-11Z" />,
  energetic: <g stroke="currentColor">{ENERGY_BOLT}</g>,
  calm: <path d="M3 7.5h11.5a1.25 1.25 0 1 0-1.25-1.25H11A3.5 3.5 0 1 1 14.5 9.75H3a1.125 1.125 0 0 1 0-2.25Zm0 4h15a3.5 3.5 0 1 1-3.5 3.5h2.25A1.25 1.25 0 1 0 18 13.75H3a1.125 1.125 0 0 1 0-2.25Zm2 4h5a3.5 3.5 0 1 1-3.5 3.5h2.25A1.25 1.25 0 1 0 10 17.75H5a1.125 1.125 0 1 1 0-2.25Z" />,
  romantic: <g stroke="currentColor">{ROMANTIC_FLOWER}</g>,
  dreamy: <path d="M7.2 19a4.7 4.7 0 0 1-.7-9.3A6 6 0 0 1 18 9a5 5 0 0 1-1 10H7.2Z" />,
  chill: <ChillHeadphones filled />,
  balanced: <path d="M11 3h2v3.5h7.5a1 1 0 0 1 0 2h-1.1L23 14h-8l3.6-5.5H13V19h3a1 1 0 1 1 0 2H8a1 1 0 1 1 0-2h3V8.5H5.4L9 14H1l3.6-5.5H3.5a1 1 0 1 1 0-2H11V3ZM1 15h8a4.1 4.1 0 0 1-8 0Zm14 0h8a4.1 4.1 0 0 1-8 0Z" />,
  discover: <g stroke="currentColor">{COMPASS}</g>,
  rap: <g stroke="currentColor">{RAP_MIC}</g>,
  dance: <g stroke="currentColor">{DANCE_BARS}</g>,
  house: <g stroke="currentColor">{HOUSE_MARK}</g>,
  lofi: <path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3v2a5 5 0 0 0-5 5H5a7 7 0 0 1 7-7Zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM19 12a7 7 0 0 1-7 7v-2a5 5 0 0 0 5-5h2Z" />,
  phonk: <g stroke="currentColor">{PHONK_TAPE}</g>,
  rock: <g stroke="currentColor">{ROCK_GUITAR}</g>,
  electronic: <path d="M2 10.8h3.2l2.9-7.4 3.8 12.2 4-12.2 2.9 7.4H22v2.4h-4.9l-1-3-4.2 10.4-4-10.4-1.1 3H2v-2.4Z" />,
};

export default function WaveGlyph({ className, name, filled = false }: { className?: string; name: string; filled?: boolean }) {
  const solid = filled ? SOLID[name] : null;
  const glyph = solid || GLYPHS[name];
  if (!glyph) return null;
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'} stroke={solid ? 'none' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {glyph}
    </svg>
  );
}
