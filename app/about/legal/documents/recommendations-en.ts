import type { LegalDoc } from './types';

export const RECOMMENDATIONS_EN: LegalDoc = {
  slug: 'recommendations-en',
  lang: 'en',
  title: 'Recommendation Systems Rules',
  summary: 'How Pulse mixes and Feed Explore work (EU DSA Art. 27)',
  version: '1.1',
  effective: 'Version of 7 December 2026, effective upon publication.',
  intro: [
    'This notice discloses the main parameters of Zypo recommender systems in compliance with Article 27 of the EU Digital Services Act (Regulation (EU) 2022/2065) and applicable transparency laws. Russian version: [[/about/legal/recommendations|Правила применения рекомендательных технологий]].',
  ],
  sections: [
    {
      id: 'where',
      title: '1. Where recommendations are used',
      blocks: [
        {
          list: [
            'Pulse — "For You" mix: tracks matched to your listening preferences;',
            'Pulse — "Similar" shelf on track pages: tracks related to the current track;',
            'Feed — "Explore" tab: popular public posts ranked across Zypo.',
          ],
        },
        'All other sections do NOT use personalised profiling or algorithmic recommendation: your Following feed and profile/community pages appear in chronological publication order; Pulse "Top" and "New" rank purely by aggregate plays and upload date (identical for all users); editorial shelves ("Pulse Playlists", "We Love", genres) are curated manually by the Zypo team.',
      ],
    },
    {
      id: 'parameters',
      title: '2. Main parameters and signals',
      blocks: [
        {
          table: {
            head: ['Feature', 'Parameters & weight signals'],
            rows: [
              ['Pulse "For You"', 'Artists, genres and moods of tracks you liked; recent listening history inside Pulse (recently played tracks are rotated downward); overall track popularity'],
              ['Pulse "Similar"', 'Genre, mood and artist overlap with the currently opened track; overall track popularity'],
              ['Feed "Explore"', 'Aggregate post reaction rating and publication recency (not personalised to your profile)'],
            ],
          },
        },
        'We NEVER use cross-site tracking data, third-party ad profiles, precise geolocation, age or sensitive special-category data to rank content or recommendations.',
      ],
    },
    {
      id: 'control',
      title: '3. Non-profiled alternatives and how to influence recommendations',
      blocks: [
        'Under EU Digital Services Act Article 27(3), you always have instant access to non-profiled feeds without needing to opt in:',
        {
          list: [
            'use the chronological Following feed instead of "Explore", and Pulse "Top" / "New" / Search instead of "For You";',
            'unlike tracks in Pulse to remove those artists/genres from future "For You" matching;',
            'delete your account (see [[/about/legal/account-deletion-en|Account Deletion]]) to erase all listening history permanently.',
          ],
        },
        'Questions about our recommendation systems can be sent to contact@zypo.cc with [DSA] or [Personal Data].',
      ],
    },
  ],
};
