import type { LegalDoc } from './types';

export const PULSE_RULES_EN: LegalDoc = {
  slug: 'pulse-rules-en',
  lang: 'en',
  title: 'Pulse Publishing Rules',
  summary: 'Music uploads, copyright, moderation and sanctions',
  version: '3.1',
  effective: 'Version of 7 December 2026. Applies alongside the Terms of Service.',
  intro: [
    'These rules supplement the [[/about/legal/terms|Terms of Service]] and govern uploading and publishing audio in Pulse. For U.S. DMCA and EU copyright notices, see the [[/about/legal/dmca|DMCA & Copyright Policy]]. Russian version: [[/about/legal/pulse-rules|Правила публикации в Pulse]].',
  ],
  sections: [
    {
      id: 'general',
      title: '1. General principles',
      blocks: [
        '1.1. Pulse is a hosting platform where users upload and share music. ZeniFlow acts as an online hosting intermediary (under 17 U.S.C. § 512, EU DSA Art. 6, and Art. 1253.1 of the Russian Civil Code): we do not pre-select or pre-screen tracks before publication, and act promptly upon valid notices.',
        '1.2. By uploading a track, album, cover artwork or lyrics, you represent and warrant that:',
        {
          list: [
            'you own all copyright, master recording and publishing rights, or hold valid authorisation to distribute the work publicly;',
            'the upload does not violate applicable law or third-party rights;',
            'you consent to making the work available for streaming and playback features in Pulse.',
          ],
        },
      ],
    },
    {
      id: 'upload',
      title: '2. Technical requirements and metadata',
      blocks: [
        '2.1. Supported format: MP3 up to 10 MB per track, bitrate up to 320 kbps; up to 10 tracks per album. Corrupted or misleading files are rejected.',
        '2.2. Track title, artist names, genre, cover art and age marking must be accurate. Tracks with explicit lyrics or adult themes (18+) must carry the "E" explicit mark.',
      ],
    },
    {
      id: 'editing',
      title: '3. Editing and takedown',
      blocks: [
        '3.1. Uploaders can edit metadata (title, artists, cover, genre, synced lyrics) and delete their tracks or albums anytime via Creators.',
        '3.2. The Administration may restrict or remove content upon a valid copyright/DMCA notice, a binding authority/court order, or a violation of these Rules.',
      ],
    },
    {
      id: 'prohibited',
      title: '4. Prohibited uploads',
      blocks: [
        'In addition to Section 3 of the [[/about/legal/terms|Terms of Service]], the following may not be uploaded to Pulse:',
        {
          list: [
            'unlicensed copyrighted music, samples, stems or re-uploads of someone else\'s track under your own name;',
            'CSAM/CSEA, non-consensual sexual content or pornography;',
            'incitement to violence, terrorism, hate speech or promotion of illegal drugs and self-harm;',
            '18+ / explicit audio lacking the mandatory "E" explicit mark;',
            'duplicate track spam, SEO-stuffed titles or malicious files.',
          ],
        },
      ],
    },
    {
      id: 'copyright',
      title: '5. Copyright and DMCA compliance',
      blocks: [
        '5.1. Rights holders should follow the full takedown procedure in our [[/about/legal/dmca|DMCA & Copyright Policy]] and email contact@zypo.cc with [DMCA] or [Copyright].',
        '5.2. Valid copyright claims targeting Pulse tracks are acted upon within 24 hours of receipt. The uploader is notified with instructions to submit a counter-notice ([Appeal]) where infringement is disputed.',
        '5.3. Notice and moderation records are retained for up to 3 years.',
      ],
    },
    {
      id: 'sanctions',
      title: '6. Repeat infringer and enforcement scale',
      blocks: [
        'Confirmed violations follow an escalating enforcement ladder (severe violations such as CSAM or terrorism result in immediate permanent termination):',
        {
          table: {
            head: ['Offence', 'Measure'],
            rows: [
              ['First confirmed violation', 'Removal of material and formal warning'],
              ['Second confirmed violation', 'Removal of material and 7-day Pulse upload suspension'],
              ['Third / repeat infringements', 'Permanent revocation of Pulse upload access and account termination for repeat copyright infringers'],
            ],
          },
        },
        'Decisions may be appealed via contact@zypo.cc with the subject [Appeal] within 30 days (or 6 months for EU/EEA users under [[/about/legal/dsa|EU Digital Services Act Notice]]). Human review completes within 5 business days.',
      ],
    },
    {
      id: 'contacts',
      title: '7. Contact subjects',
      blocks: [
        {
          table: {
            head: ['Subject for contact@zypo.cc', 'When'],
            rows: [
              ['[DMCA] / [Copyright]', 'Copyright takedown or counter-notice'],
              ['[Illegal Content] / [Child Safety]', 'Illegal material or child safety concern'],
              ['[Content Complaint]', 'Other Pulse rule violations'],
              ['[Appeal]', 'Appealing a removal or upload restriction'],
            ],
          },
        },
      ],
    },
  ],
};
