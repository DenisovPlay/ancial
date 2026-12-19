import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import type { WavePick } from './wave-picks';

// Static artwork from the supplied 24-theme SVG set. No gallery HTML, scripts,
// or remote assets are carried over.
export const WAVE_PICK_ICONS: Readonly<Record<string, {
  color: string;
  light: string;
  dark: string;
  outline: ReactNode;
  filled: ReactNode;
}>> = {
  'character:familiar': {
    color: '#F03D9C',
    light: '#FF8DC7',
    dark: '#B31D6E',
    outline: (<>
      <path d="M51 82 C36 72 22 59 24 42 C25 29 36 22 46 27 C51 29 53 33 54 36 C56 30 62 21 72 21 C82 21 88 30 85 43 C82 59 66 72 51 82 Z" />
      <circle cx="80" cy="18" r="5" />
    </>),
    filled: (<>
      <path d="M51 82 C36 72 22 59 24 42 C25 29 36 22 46 27 C51 29 53 33 54 36 C56 30 62 21 72 21 C82 21 88 30 85 43 C82 59 66 72 51 82 Z" />
      <circle cx="80" cy="18" r="5" />
    </>),
  },
  'character:discover': {
    color: '#3CE0B8',
    light: '#84FFE0',
    dark: '#1F9B82',
    outline: (<>
      <path d="M84 18 L63 50 L74 78 L48 62 L24 78 L36 48 L22 30 L50 36 Z" />
      <path d="M82 60 L87 65 L82 70 L77 65 Z" />
    </>),
    filled: (<>
      <path d="M84 18 L63 50 L74 78 L48 62 L24 78 L36 48 L22 30 L50 36 Z" />
      <path d="M82 60 L87 65 L82 70 L77 65 Z" />
    </>),
  },
  'character:balanced': {
    color: '#6B84B5',
    light: '#A9BEE5',
    dark: '#41567D',
    outline: (<>
      <path d="M23 56 C21 37 36 21 56 22 C63 22 69 25 73 29 C65 30 57 36 53 45 C48 56 40 62 29 63 C26 62 24 59 23 56 Z" />
      <circle cx="45.2" cy="37" r="4" />
      <path d="M84 44 C86 64 71 81 50 81 C42 81 36 78 31 73 C40 72 48 65 53 55 C58 45 66 39 77 38 C80 39 83 41 84 44 Z" />
      <circle cx="65.2" cy="63" r="4" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M23 56 C21 37 36 21 56 22 C63 22 69 25 73 29 C65 30 57 36 53 45 C48 56 40 62 29 63 C26 62 24 59 23 56 Z M41 37 A4.2 4.2 0 1 0 49.4 37 A4.2 4.2 0 1 0 41 37 Z" />
      <path fillRule="evenodd" d="M84 44 C86 64 71 81 50 81 C42 81 36 78 31 73 C40 72 48 65 53 55 C58 45 66 39 77 38 C80 39 83 41 84 44 Z M61 63 A4.2 4.2 0 1 0 69.4 63 A4.2 4.2 0 1 0 61 63 Z" />
    </>),
  },
  'genre:Russian Rap': {
    color: '#3CE0B8',
    light: '#84FFE0',
    dark: '#1F9B82',
    outline: (<>
      <path d="M26 24 L82 18 L66 40 L84 40 L54 64 L85 60 L32 84 L22 62 L52 50 L24 50 L36 36 Z" />
    </>),
    filled: (<>
      <path d="M26 24 L82 18 L66 40 L84 40 L54 64 L85 60 L32 84 L22 62 L52 50 L24 50 L36 36 Z" />
    </>),
  },
  'preset:morning': {
    color: '#FFB248',
    light: '#FFE09E',
    dark: '#C97914',
    outline: (<>
      <path d="M25 63 C25 46 39 36 56 36 C71 36 81 45 83 59 Z" />
      <path d="M21 71 Q54 65 86 69 L85 79 Q53 74 22 80 Z" />
      <path d="M31 32 L26 20 L38 20 L39 30 Z" />
      <path d="M51 28 L55 15 L65 18 L59 30 Z" />
      <path d="M72 34 L82 23 L87 30 L76 40 Z" />
    </>),
    filled: (<>
      <path d="M25 63 C25 46 39 36 56 36 C71 36 81 45 83 59 Z" />
      <path d="M21 71 Q54 65 86 69 L85 79 Q53 74 22 80 Z" />
      <path d="M31 32 L26 20 L38 20 L39 30 Z" />
      <path d="M51 28 L55 15 L65 18 L59 30 Z" />
      <path d="M72 34 L82 23 L87 30 L76 40 Z" />
    </>),
  },
  'genre:Dance': {
    color: '#F58B34',
    light: '#FFC178',
    dark: '#B85A0E',
    outline: (<>
      <circle cx="71" cy="24" r="6.5" />
      <path d="M24 27 Q43 27 59 33 Q67 36 74 44 L86 43 L83 53 Q69 53 60 44 L29 53 Z" />
      <path d="M57 42 Q76 52 84 78 L66 83 Q61 63 51 54 Z" />
      <path d="M47 47 Q43 68 35 84 L21 77 Q33 61 39 45 Z" />
    </>),
    filled: (<>
      <circle cx="71" cy="24" r="6.5" />
      <path d="M24 27 Q43 27 59 33 Q67 36 74 44 L86 43 L83 53 Q69 53 60 44 L29 53 Z" />
      <path d="M57 42 Q76 52 84 78 L66 83 Q61 63 51 54 Z" />
      <path d="M47 47 Q43 68 35 84 L21 77 Q33 61 39 45 Z" />
    </>),
  },
  'mood:energetic': {
    color: '#6B84B5',
    light: '#A9BEE5',
    dark: '#41567D',
    outline: (<>
      <path d="M28 21 L59 19 C78 19 86 30 84 44 C82 58 70 64 56 64 L54 71 Q64 74 71 83 L24 83 Q33 74 34 61 L27 32 Z" />
      <rect x="47.5" y="30.5" width="9" height="22" rx="4.5" transform="rotate(4 52 41.5)" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M28 21 L59 19 C78 19 86 30 84 44 C82 58 70 64 56 64 L54 71 Q64 74 71 83 L24 83 Q33 74 34 61 L27 32 Z M52 30 A4.5 4.5 0 0 1 56.5 34.5 L55.5 48.5 A4.5 4.5 0 0 1 46.5 48.5 L47.5 34.5 A4.5 4.5 0 0 1 52 30 Z" />
    </>),
  },
  'genre:Rap': {
    color: '#34D4AD',
    light: '#7BF7D8',
    dark: '#1B8F72',
    outline: (<>
      <path d="M24 22 L46 21 L54 36 L67 19 L85 26 L69 48 L86 68 L74 82 L64 76 L58 84 L51 64 L40 83 L26 76 L32 66 L22 62 L38 46 Z" />
    </>),
    filled: (<>
      <path d="M24 22 L46 21 L54 36 L67 19 L85 26 L69 48 L86 68 L74 82 L64 76 L58 84 L51 64 L40 83 L26 76 L32 66 L22 62 L38 46 Z" />
    </>),
  },
  'mood:funny': {
    color: '#FFD13B',
    light: '#FFEE99',
    dark: '#C4920B',
    outline: (<>
      <path d="M23 51 C22 30 39 18 59 20 C78 22 88 36 85 56 C82 74 66 84 48 82 C31 80 24 67 23 51 Z" />
      <circle cx="42" cy="42" r="4.5" />
      <path d="M61 42 L73 38" />
      <path d="M36 56 Q55 69 74 52" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M23 51 C22 30 39 18 59 20 C78 22 88 36 85 56 C82 74 66 84 48 82 C31 80 24 67 23 51 Z M37 42 A5 5 0 1 0 47 42 A5 5 0 1 0 37 42 Z M61 39 L73 35 A3.5 3.5 0 0 1 75 41.5 L63 45.5 A3.5 3.5 0 0 1 61 39 Z M36 56 Q55 68 74 52 Q70 72 52 72 Q39 71 36 56 Z" />
    </>),
  },
  'preset:focus': {
    color: '#5E84D4',
    light: '#A3BEFA',
    dark: '#32539B',
    outline: (<>
      <path d="M21 55 Q46 18 87 43 Q62 84 21 55 Z" />
      <circle cx="54" cy="50" r="12" />
      <circle cx="54" cy="50" r="4.5" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M21 55 Q46 18 87 43 Q62 84 21 55 Z M41 50 A13 13 0 1 0 67 50 A13 13 0 1 0 41 50 Z" />
      <circle cx="54" cy="50" r="6" />
    </>),
  },
  'mood:chill': {
    color: '#6EC4A7',
    light: '#B0EAD6',
    dark: '#388269',
    outline: (<>
      <path d="M23 68 C20 55 31 44 45 45 C49 36 60 32 70 38 C79 43 87 53 84 65 C82 76 68 80 51 80 C34 80 25 76 23 68 Z" />
      <circle cx="66" cy="23" r="6" />
    </>),
    filled: (<>
      <path d="M23 68 C20 55 31 44 45 45 C49 36 60 32 70 38 C79 43 87 53 84 65 C82 76 68 80 51 80 C34 80 25 76 23 68 Z" />
      <circle cx="66" cy="23" r="6" />
    </>),
  },
  'preset:night': {
    color: '#836FFF',
    light: '#C3B8FF',
    dark: '#4D3AC2',
    outline: (<>
      <path d="M58 19 C36 22 22 41 25 61 C28 79 48 87 67 80 C76 77 83 70 86 62 C72 68 55 64 49 50 C44 38 48 26 58 19 Z" />
      <path d="M72 22 L76 31 L85 33 L76 38 L74 47 L69 39 L60 37 L69 32 Z" />
    </>),
    filled: (<>
      <path d="M58 19 C36 22 22 41 25 61 C28 79 48 87 67 80 C76 77 83 70 86 62 C72 68 55 64 49 50 C44 38 48 26 58 19 Z" />
      <path d="M72 22 L76 31 L85 33 L76 38 L74 47 L69 39 L60 37 L69 32 Z" />
    </>),
  },
  'genre:Phonk': {
    color: '#C942F5',
    light: '#EB9EFF',
    dark: '#851BA8',
    outline: (<>
      <path d="M22 30 L38 45 L56 18 L66 44 L86 24 L82 64 L54 68 L62 56 L38 66 L78 73 L74 83 L24 76 Z" />
    </>),
    filled: (<>
      <path d="M22 30 L38 45 L56 18 L66 44 L86 24 L82 64 L54 68 L62 56 L38 66 L78 73 L74 83 L24 76 Z" />
    </>),
  },
  'preset:commute': {
    color: '#4DA6E8',
    light: '#9DD2FF',
    dark: '#246BA3',
    outline: (<>
      <path d="M22 82 C25 60 44 50 56 38 C64 30 67 24 68 18 L82 18 C82 29 76 41 66 53 C56 64 46 72 45 82 Z" />
      <path d="M67 29 L62 39" />
      <path d="M51 54 L42 66" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M22 82 C25 60 44 50 56 38 C64 30 67 24 68 18 L82 18 C82 29 76 41 66 53 C56 64 46 72 45 82 Z M63 32 A2.8 2.8 0 0 1 67 32 L64 40 A2.8 2.8 0 0 1 59 38 Z M48 53 A3.5 3.5 0 0 1 53 56 L45 68 A3.5 3.5 0 0 1 39 64 Z" />
    </>),
  },
  'mood:calm': {
    color: '#7D9FC9',
    light: '#BED3EE',
    dark: '#48678C',
    outline: (<>
      <path d="M66 19 C78 36 86 52 79 69 C72 84 52 86 38 77 C24 68 21 51 31 38 C40 27 54 25 66 19 Z" />
      <path d="M35 61 Q53 68 71 58" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M66 19 C78 36 86 52 79 69 C72 84 52 86 38 77 C24 68 21 51 31 38 C40 27 54 25 66 19 Z M34 59 Q53 66 72 56 Q74 60 71 63 Q52 72 34 65 Q31 62 34 59 Z" />
    </>),
  },
  'genre:Rock': {
    color: '#F05252',
    light: '#FF9C9C',
    dark: '#AB2424',
    outline: (<>
      <path d="M27 78 L23 48 L36 19 L49 24 L42 46 L52 44 L55 56 L66 53 L71 21 L85 26 L77 65 C75 77 64 84 49 84 C36 84 29 82 27 78 Z" />
    </>),
    filled: (<>
      <path d="M27 78 L23 48 L36 19 L49 24 L42 46 L52 44 L55 56 L66 53 L71 21 L85 26 L77 65 C75 77 64 84 49 84 C36 84 29 82 27 78 Z" />
    </>),
  },
  'mood:dreamy': {
    color: '#B484FF',
    light: '#DDC4FF',
    dark: '#7344C2',
    outline: (<>
      <path d="M27 70 C20 58 26 42 40 39 C44 26 60 22 71 32 C81 40 81 55 71 61 C63 65 55 61 52 54 C59 54 64 49 62 43 C60 36 51 35 46 42 C41 49 41 61 51 67 C60 72 72 70 78 65 C74 79 56 85 41 81 C34 79 30 75 27 70 Z" />
      <circle cx="77" cy="24" r="5" />
      <circle cx="86" cy="36" r="3.2" />
    </>),
    filled: (<>
      <path d="M27 70 C20 58 26 42 40 39 C44 26 60 22 71 32 C81 40 81 55 71 61 C63 65 55 61 52 54 C59 54 64 49 62 43 C60 36 51 35 46 42 C41 49 41 61 51 67 C60 72 72 70 78 65 C74 79 56 85 41 81 C34 79 30 75 27 70 Z" />
      <circle cx="77" cy="24" r="5" />
      <circle cx="86" cy="36" r="3.2" />
    </>),
  },
  'preset:workout': {
    color: '#637AA8',
    light: '#A2B6DC',
    dark: '#394D70',
    outline: (<>
      <circle cx="52" cy="24" r="6" />
      <path d="M23 32 L36 22 L43 32 L38 38 L52 38 L66 35 L66 26 L81 26 L84 44 L61 48 L67 57 C79 62 85 72 85 83 L63 83 C62 72 57 65 51 65 C44 65 40 73 39 83 L22 83 C22 70 30 58 43 53 L39 48 L21 44 Z" />
    </>),
    filled: (<>
      <circle cx="52" cy="24" r="6" />
      <path d="M23 32 L36 22 L43 32 L38 38 L52 38 L66 35 L66 26 L81 26 L84 44 L61 48 L67 57 C79 62 85 72 85 83 L63 83 C62 72 57 65 51 65 C44 65 40 73 39 83 L22 83 C22 70 30 58 43 53 L39 48 L21 44 Z" />
    </>),
  },
  'genre:House': {
    color: '#FF5FA2',
    light: '#FFADD0',
    dark: '#C22769',
    outline: (<>
      <path d="M21 50 L54 18 L86 43 L77 48 L80 82 L27 82 L31 53 Z" />
      <circle cx="55" cy="61" r="11" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M21 50 L54 18 L86 43 L77 48 L80 82 L27 82 L31 53 Z M43 61 A12 12 0 1 0 67 61 A12 12 0 1 0 43 61 Z" />
    </>),
  },
  'mood:happy': {
    color: '#FF9436',
    light: '#FFC88F',
    dark: '#C25B0A',
    outline: (<>
      <path d="M51 20 C59 17 65 26 65 34 C73 29 84 31 84 41 C84 49 76 54 71 57 C79 61 81 73 72 78 C64 82 57 76 54 71 C49 80 37 83 31 75 C25 68 30 59 34 55 C24 52 19 42 26 34 C32 27 42 32 45 36 C44 28 45 22 51 20 Z" />
      <circle cx="80" cy="21" r="5" />
    </>),
    filled: (<>
      <path d="M51 20 C59 17 65 26 65 34 C73 29 84 31 84 41 C84 49 76 54 71 57 C79 61 81 73 72 78 C64 82 57 76 54 71 C49 80 37 83 31 75 C25 68 30 59 34 55 C24 52 19 42 26 34 C32 27 42 32 45 36 C44 28 45 22 51 20 Z" />
      <circle cx="80" cy="21" r="5" />
    </>),
  },
  'genre:Lo-Fi': {
    color: '#D98C6C',
    light: '#F5C1AB',
    dark: '#995439',
    outline: (<>
      <path d="M25 41 L69 38 L66 70 C63 79 55 83 45 83 C32 83 24 75 24 62 Z" />
      <path d="M68 47 C77 46 83 50 82 56 C81 62 74 65 66 64" />
      <path d="M42 31 C38 25 48 22 44 16" />
      <path d="M57 31 C53 25 62 22 59 17" />
    </>),
    filled: (<>
      <path fillRule="evenodd" d="M25 41 L69 38 C78 38 85 45 84 55 C83 65 76 70 66 70 C63 79 55 83 45 83 C32 83 24 75 24 62 Z M68 48 L67 61 C72 61 76 58 76 54 C76 50 73 48 68 48 Z" />
      <path d="M40 31 C36 25 46 21 43 16 C40 12 48 12 50 17 C53 23 44 26 47 31 Z" />
      <path d="M55 31 C52 25 60 22 58 17 C56 14 63 14 65 18 C67 23 59 26 62 31 Z" />
    </>),
  },
  'preset:evening': {
    color: '#E86A7D',
    light: '#FFB0BC',
    dark: '#A8394B',
    outline: (<>
      <path d="M28 57 C28 38 43 26 59 27 C74 28 83 39 83 55 Z" />
      <path d="M22 65 Q54 58 86 64 L85 73 Q53 67 23 74 Z" />
      <path d="M35 79 Q55 75 74 78" />
    </>),
    filled: (<>
      <path d="M28 57 C28 38 43 26 59 27 C74 28 83 39 83 55 Z" />
      <path d="M22 65 Q54 58 86 64 L85 73 Q53 67 23 74 Z" />
      <path d="M35 79 Q55 75 74 78 L73 84 Q55 81 36 84 Z" />
    </>),
  },
  'mood:romantic': {
    color: '#EE3E9C',
    light: '#FF91CC',
    dark: '#B31D6E',
    outline: (<>
      <path d="M51 39 C46 25 32 19 25 29 C19 37 25 49 36 53 C25 60 22 73 31 80 C39 85 50 77 54 67 C60 77 72 82 79 73 C86 64 81 52 70 49 C80 43 83 28 73 22 C65 17 55 27 51 39 Z" />
      <circle cx="84" cy="20" r="4.5" />
    </>),
    filled: (<>
      <path d="M51 39 C46 25 32 19 25 29 C19 37 25 49 36 53 C25 60 22 73 31 80 C39 85 50 77 54 67 C60 77 72 82 79 73 C86 64 81 52 70 49 C80 43 83 28 73 22 C65 17 55 27 51 39 Z" />
      <circle cx="84" cy="20" r="4.5" />
    </>),
  },
  'genre:Electronic': {
    color: '#2EE0D6',
    light: '#94FFF8',
    dark: '#13948D',
    outline: (<>
      <path d="M22 68 L36 32 L49 52 L60 20 L71 42 L84 22 L76 62 L62 42 L51 74 L39 54 L28 80 Z" />
      <circle cx="82" cy="74" r="6" />
    </>),
    filled: (<>
      <path d="M22 68 L36 32 L49 52 L60 20 L71 42 L84 22 L76 62 L62 42 L51 74 L39 54 L28 80 Z" />
      <circle cx="82" cy="74" r="6" />
    </>),
  },
};

const FILTER_BOUNDS = { x: '-50%', y: '-40%', width: '180%', height: '180%', colorInterpolationFilters: 'sRGB' } as const;

function gradientId(prefix: string, key: string) {
  return `${prefix}-gradient-${key.replace(/[^a-z0-9]/gi, '-')}`;
}

// The original gallery effects are the same for every category. Keep a single
// pair of filter definitions per reel, even though it shows three loop copies.
export function WavePickIconDefs({ prefix }: { prefix: string }) {
  return (
    <svg width="0" height="0" className="pointer-events-none absolute" aria-hidden="true">
      <defs>
        {Object.entries(WAVE_PICK_ICONS).map(([key, { dark, color, light }]) => (
          <linearGradient key={key} id={gradientId(prefix, key)} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={dark} />
            <stop offset="45%" stopColor={color} />
            <stop offset="100%" stopColor={light} />
          </linearGradient>
        ))}
        <filter id={`${prefix}-filled`} {...FILTER_BOUNDS}>
          <feOffset in="SourceGraphic" dx="-11" dy="-4" result="o1" />
          <feGaussianBlur in="o1" stdDeviation="3.5 1.8" result="b1" />
          <feColorMatrix in="b1" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.28 0" result="t1" />

          <feOffset in="SourceGraphic" dx="-6" dy="-2" result="o2" />
          <feGaussianBlur in="o2" stdDeviation="2.2 1.0" result="b2" />
          <feColorMatrix in="b2" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.48 0" result="t2" />

          <feOffset in="SourceGraphic" dx="-2.5" dy="-0.8" result="o3" />
          <feGaussianBlur in="o3" stdDeviation="1.0 0.5" result="b3" />
          <feColorMatrix in="b3" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.65 0" result="t3" />

          <feOffset in="SourceAlpha" dx="-2" dy="-1.5" result="rimShift" />
          <feComposite in="SourceAlpha" in2="rimShift" operator="out" result="rimMask" />
          <feFlood floodColor="#FFFFFF" floodOpacity="0.55" result="rimFlood" />
          <feComposite in="rimFlood" in2="rimMask" operator="in" result="rimLight" />
          <feMerge>
            <feMergeNode in="t1" />
            <feMergeNode in="t2" />
            <feMergeNode in="t3" />
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="rimLight" />
          </feMerge>
        </filter>

        <filter id={`${prefix}-outline`} {...FILTER_BOUNDS}>
          <feOffset in="SourceGraphic" dx="-5" dy="-2" result="o1" />
          <feGaussianBlur in="o1" stdDeviation="1.8 0.9" result="b1" />
          <feColorMatrix in="b1" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.35 0" result="t1" />
          <feMerge>
            <feMergeNode in="t1" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}

export function WavePickIcon({ pick, selected, prefix }: { pick: WavePick; selected: boolean; prefix: string }) {
  const key = `${pick.kind}:${pick.value}`;
  const icon = WAVE_PICK_ICONS[key];
  if (!icon) return null;

  const size = 'size-14 overflow-visible lg:size-16';
  const transition = 'transition-opacity duration-300 ease-out motion-reduce:transition-none';

  return (
    <span
      aria-hidden
      className={cn(
        'relative block origin-bottom transition-transform duration-300 ease-out motion-reduce:transition-none',
        selected ? 'scale-[1.25]' : 'scale-100',
      )}
    >
      <svg
        viewBox="0 0 100 100"
        className={cn(size, 'block', transition, selected && 'opacity-0')}
      >
        <g
          fill="none"
          stroke={icon.color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${prefix}-outline)`}
        >
          {icon.outline}
        </g>
      </svg>
      <svg
        viewBox="0 0 100 100"
        className={cn(size, 'absolute inset-0', transition, !selected && 'opacity-0')}
      >
        <g fill={`url(#${gradientId(prefix, key)})`} filter={`url(#${prefix}-filled)`}>{icon.filled}</g>
      </svg>
    </span>
  );
}
