import type { LegalDoc } from './types';

export const PRIVACY_EN: LegalDoc = {
  slug: 'privacy-en',
  lang: 'en',
  title: 'Privacy Policy',
  summary: 'What data we process, why and with whom we share it',
  version: '2.1',
  effective: 'Version of 7 December 2026, effective upon publication.',
  intro: [
    'Controller / Operator: ZeniFlow ("Operator", "we", "us"). This Privacy Policy explains how we collect, use, store and share personal data of users of zypo.cc and the Zypo mobile apps ("Services") in compliance with the EU/UK General Data Protection Regulation (GDPR / UK GDPR), applicable U.S. state privacy laws (including California CCPA/CPRA), and Russian Federal Law No. 152-FZ. Where Russian law requires localization in Russia, the [[/about/legal/privacy|Russian version]] also applies.',
    'Privacy & Data Protection contact (including GDPR/UK GDPR, EU Digital Services Act and U.S. state privacy requests): contact@zypo.cc with the subject [Privacy Rights] or [Personal Data].',
  ],
  sections: [
    {
      id: 'data',
      title: '1. Categories of data we collect',
      blocks: [
        {
          list: [
            'Account identifiers & profile: username, first and last name (as entered), email address, phone number, hashed password, profile photo and cover, bio, country.',
            'Sign-in, security & logs: session metadata (IP address, browser, device, OS, approximate country/region by IP, sign-in time), security event log, 2FA settings, passkey public keys (private keys stay on your device).',
            'Third-party authentication: Telegram ID and display name; Yandex ID email, phone and ID — limited to permissions you grant.',
            'User-generated content & drafts: posts, comments, reactions, chat messages and attachments, uploaded audio, lyrics and images, communities, subscriptions, friends; unsent message/post drafts synced between your devices and deleted once sent, published, cache-cleared or upon account deletion.',
            'Usage & playback: Pulse listening history, likes, playlists, bookmarks, configurable online presence status, Cinema viewing activity, and interaction telemetry for recommender features (see [[/about/legal/recommendations-en|Recommendation Systems Rules]]).',
            'Wallet & commercial records: internal anci token accounts, balances, transaction history, top-up and withdrawal requests (payout details provided for the chosen method).',
            'Calls: technical connection metadata (time, participants, IP addresses). Voice and video calls are never recorded.',
            'Device & notifications: push notification token, device model, OS, app preferences; in-account notification log (read notifications purged after 90 days); encrypted short-lived verification codes (max 5 minutes).',
            'Approximate/optional location: only if explicitly allowed on your device to fetch local weather. Coordinates are not saved to your profile.',
            'Cookies, local storage & optional analytics: see our [[/about/legal/cookies-en|Cookie Policy]]. Optional analytics scripts load only after explicit consent on the web.',
            'Support & moderation records: email correspondence, abuse/copyright reports and appeals.',
          ],
        },
        'We do not intentionally collect sensitive special-category personal data (race, religion, political opinions, health, biometric templates or sexual orientation). Passkey biometric unlocks are verified locally on your hardware and never sent to Zypo servers.',
      ],
    },
    {
      id: 'purposes',
      title: '2. Purposes and GDPR legal bases (Art. 6)',
      blocks: [
        'If you are in the EEA, UK or Switzerland, we process personal data only where a lawful basis under GDPR Art. 6(1) applies:',
        {
          table: {
            head: ['Purpose', 'Data categories', 'GDPR Legal Basis'],
            rows: [
              ['Providing core Services, accounts, Feed, Chats, Pulse and Wallet', 'Account, profile, content, Wallet, drafts', 'Contract performance (Art. 6(1)(b))'],
              ['Account security, 2FA/Passkeys, anti-spam and abuse/fraud prevention', 'IP logs, security log, phone/email verification', 'Legitimate interests (Art. 6(1)(f)) & Legal obligation (Art. 6(1)(c))'],
              ['Content moderation, DMCA/DSA notices, child safety & lawful authority orders', 'Reported content, moderation logs, billing/wallet logs', 'Legal obligation (Art. 6(1)(c)) & Legitimate interests (Art. 6(1)(f))'],
              ['Push notifications, optional weather location, third-party OAuth & optional web analytics', 'Push tokens, optional geolocation, Yandex Metrica cookies', 'Consent (Art. 6(1)(a)) — freely revocable at any time'],
              ['In-service feeds and non-cross-site recommendations', 'Likes, listening history, post ratings', 'Contract performance (Art. 6(1)(b)) / Legitimate interests (Art. 6(1)(f))'],
            ],
          },
        },
      ],
    },
    {
      id: 'sharing',
      title: '3. Recipients and international data transfers',
      blocks: [
        'We do not sell personal data or share it for third-party cross-context behavioral advertising. We share data only with service providers needed to operate Zypo:',
        {
          table: {
            head: ['Recipient', 'Purpose', 'Safeguards & Region'],
            rows: [
              ['Hosting & storage providers (incl. VK Cloud)', 'Hosting the Services and storing encrypted user media', 'Russian Federation; encrypted in transit and at rest'],
              ['Google LLC (Firebase Cloud Messaging), USA', 'Delivering opt-in push notifications', 'USA; user consent & EU Standard Contractual Clauses (SCCs) / DPF'],
              ['Yandex LLC', 'Opt-in visit statistics (Yandex Metrica) & optional Yandex ID sign-in', 'Only loaded/used upon user opt-in; cookies clearable/revocable'],
              ['Telegram FZ-LLC, UAE', 'Optional Telegram OAuth sign-in', 'Triggered only when you choose Sign in with Telegram'],
              ['Payment processors', 'Wallet top-ups and withdrawals', 'Order identifiers and chosen payout details only'],
              ['Competent public authorities', 'Compliance with binding court orders or statutory safety obligations', 'Strictly scoped to legal mandate'],
            ],
          },
        },
        'Where data is transferred from the EEA/UK/Switzerland to countries without an adequacy decision (such as Russia, the USA or the UAE), we rely on appropriate safeguards where required (including Standard Contractual Clauses), necessity to perform the contract requested by you, or your explicit consent where applicable (for example, enabling push notifications or choosing Telegram sign-in). Personal data of Russian citizens is stored in databases within the Russian Federation.',
      ],
    },
    {
      id: 'retention',
      title: '4. Data retention',
      blocks: [
        'Account data and user content are retained while your account is active and deleted within 30 days after confirmed account deletion (see [[/about/legal/account-deletion-en|Account Deletion]]), unless statutory retention obligations apply. Active session logs expire after sign-out or up to 60 days of inactivity; security logs up to 1 year; moderation and copyright/DSA records up to 3 years; Wallet financial records as mandated by tax/financial law; support correspondence up to 3 years.',
      ],
    },
    {
      id: 'rights',
      title: '5. Your rights (GDPR, UK GDPR & International)',
      blocks: [
        'Depending on where you live, you have the right to:',
        {
          list: [
            'Access & Information (GDPR Art. 15): confirm whether we process your data and obtain a copy.',
            'Rectification (GDPR Art. 16): edit inaccurate profile data directly in Settings or ask us to correct it.',
            'Erasure / Deletion (GDPR Art. 17): delete your account and associated data.',
            'Restriction & Objection (GDPR Art. 18 & 21): object to processing based on legitimate interests or request restricted processing.',
            'Data Portability (GDPR Art. 20): request your data in a structured, machine-readable format.',
            'Withdraw Consent (GDPR Art. 7(3)): turn off push notifications, revoke analytics cookies or withdraw consent at any time without affecting prior lawful processing.',
            'Lodge a Complaint: contact your local EEA Data Protection Authority (DPA), the UK Information Commissioner\'s Office (ICO), or Roskomnadzor where applicable.',
          ],
        },
        'Send privacy requests to contact@zypo.cc with the subject [Privacy Rights] or [Personal Data]. We respond within 1 month under GDPR (extendable by up to 2 months for complex requests), within 45 calendar days under U.S. state laws, and within 10 business days under Russian law.',
      ],
    },
    {
      id: 'us-privacy',
      title: '6. U.S. State Privacy Notice (CCPA / CPRA and similar state laws)',
      blocks: [
        'If you reside in California, Virginia, Colorado, Connecticut, Texas or another U.S. state with comprehensive privacy legislation:',
        {
          list: [
            'Categories collected: Identifiers (username, email, phone, IP address), Internet/network activity (in-app playback and interactions), Audio/visual content you upload, Approximate location (opt-in weather only), and Commercial records (Wallet token transactions).',
            'No Sale or Sharing: ZeniFlow has NOT sold personal information and does NOT "share" personal information for cross-context behavioral advertising within the meaning of the CCPA/CPRA, including personal information of minors.',
            'Sensitive Personal Information: used solely as strictly necessary to provide requested security/account services (never to infer characteristics).',
            'Your U.S. State Rights: Right to Know/Access, Right to Delete, Right to Correct inaccurate data, Right to Appeal a privacy refusal (subject [Appeal]), and Right to Non-Discrimination for exercising any privacy right.',
            'Global Privacy Control (GPC): our web platform automatically honors browser GPC signals by disabling optional analytics cookies without action required from you.',
          ],
        },
      ],
    },
    {
      id: 'app',
      title: '7. Mobile apps',
      blocks: [
        'The Zypo mobile apps request system permissions strictly on demand and function without them if declined: notifications (push), camera and microphone (calls, QR scanning), location (weather), background audio (Pulse). The apps store your auth token, offline page/image cache and offline audio tracks locally; clear them in Settings → Cache or by uninstalling the app. Optional third-party web analytics scripts (cookie banner / Yandex Metrica) are disabled in the native mobile app.',
      ],
    },
    {
      id: 'final',
      title: '8. Children and Policy updates',
      blocks: [
        'Zypo complies with the U.S. Children\'s Online Privacy Protection Act (COPPA): we do not knowingly collect personal information from children under 13 in the United States or under 13–16 where required by EU/UK/local law (14+ in the Russian Federation). If you believe a child under the minimum age provided personal data without required parental consent, email contact@zypo.cc with [Child Safety] and we will promptly delete the account and data. We may update this Policy from time to time; the effective date appears above.',
      ],
    },
  ],
};
