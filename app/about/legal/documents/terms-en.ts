import type { LegalDoc } from './types';

export const TERMS_EN: LegalDoc = {
  slug: 'terms',
  lang: 'en',
  title: 'Terms of Service',
  summary: 'How to use Zypo services',
  version: '2.1',
  effective: 'Version of 7 December 2026. Applies to new users upon acceptance and to existing users from 14 December 2026.',
  intro: [
    'These Terms of Service ("Terms") are a binding agreement between ZeniFlow ("Administration", "we", "us") and any person using Zypo at https://zypo.cc and in the Zypo mobile apps ("User", "you"). For users residing in the Russian Federation, the [[/about/legal/rules|Russian version]] prevails in case of discrepancies; for users in the EU/EEA, UK and the United States, mandatory local consumer and statutory protections under these Terms apply.',
    { note: 'Official correspondence — only via contact@zypo.cc. Put the subject tag in square brackets, e.g. [Content Complaint] or [DMCA]; see section 14 for the full list.' },
  ],
  sections: [
    {
      id: 'general',
      title: '1. General and eligibility',
      blocks: [
        '1.1. Zypo includes: Feed (posts), Communities, Chats and calls, Pulse (music), Cinema (video), Wallet (anci tokens), built-in apps and games, and the Zypo mobile apps.',
        '1.2. By creating an account or using Zypo, you accept these Terms, our [[/about/legal/privacy-en|Privacy Policy]], [[/about/legal/cookies-en|Cookie Policy]], and the service rules where applicable: [[/about/legal/pulse-rules-en|Pulse Publishing Rules]], [[/about/legal/wallet-en|Wallet Terms]], [[/about/legal/recommendations-en|Recommendation Systems Rules]], [[/about/legal/dmca|DMCA & Copyright Policy]], and [[/about/legal/dsa|EU Digital Services Act Notice]].',
        '1.3. We may update these Terms. Material changes take effect 7 calendar days after publication unless a longer notice is required by applicable law. Continued use after the effective date constitutes acceptance.',
        '1.4. Age requirements: you may register and use Zypo from age 13 in the United States and the United Kingdom, from age 14 in the Russian Federation, and in the EU/EEA from age 16 (or from age 13–15 where local law permits with verified parental consent). Users under 18 (or the age of majority in their jurisdiction) must use Zypo with parent or legal guardian permission. Certain content carries an explicit/18+ mark ("E") and is restricted to adults.',
        '1.5. Governing law: subject to Section 13, these Terms are governed by the laws of the Russian Federation; however, if you are a consumer habitually residing in the EU/EEA, the UK or a U.S. state, nothing in these Terms deprives you of the protection of mandatory consumer laws of your country or state of residence.',
      ],
    },
    {
      id: 'account',
      title: '2. Account and security',
      blocks: [
        '2.1. Registration requires a unique username, a password, and an email address and/or phone number. You can also sign up and sign in with Yandex ID or Telegram (where available).',
        '2.2. Two-factor authentication (authenticator app codes) and passkeys are available. Active sessions are listed under Security and can be terminated.',
        '2.3. The User must provide accurate data; not create accounts to evade bans; not share account access; keep passwords, codes and passkeys secret; and report compromises to contact@zypo.cc with the subject [Security].',
        '2.4. We may refuse registration, request email or phone verification if fraud or spam is suspected, and restrict or suspend accounts that violate these Terms.',
        '2.5. How to delete an account: see [[/about/legal/account-deletion-en|Account Deletion]] or email contact@zypo.cc with the subject [Account Deletion].',
      ],
    },
    {
      id: 'content',
      title: '3. User content and acceptable use',
      blocks: [
        '3.1. Everything the User publishes or sends (posts, comments, messages, images, audio, lyrics) is the User\'s content and the User\'s responsibility.',
        '3.2. By publishing content, the User confirms they hold all necessary rights and grants the Administration a worldwide, royalty-free, non-exclusive licence to host, store, process, reproduce, adapt technically (such as transcoding and thumbnails) and display it across Zypo services solely to operate, protect and improve the services for as long as the content remains published. The licence ends when the content is deleted, subject to reasonable backup cycles and copies we must retain by law.',
        '3.3. Strictly prohibited everywhere on Zypo: child sexual abuse material (CSAM) or child sexual exploitation and abuse (CSEA) in any form; non-consensual intimate imagery and pornography; violence, cruelty, terrorism, violent extremism, incitement of hatred or discrimination; promotion of self-harm, suicide or illegal drugs; threats, harassment, stalking, defamation and doxxing; fraud, phishing, malware, spam, coordinated inauthentic behaviour and unauthorised bots; content infringing intellectual property or privacy rights; and any other unlawful content under applicable law.',
        '3.4. Lawful discussion of public topics, politics or religion is permitted without insults, threats, harassment or incitement of violence.',
      ],
    },
    {
      id: 'feed',
      title: '4. Feed and communities',
      blocks: [
        'Posts are published on the User\'s own behalf or on behalf of a community where the User is a Creator or Editor. Creators appoint Editors and may set additional community rules; Creators and Editors are responsible for content they publish on behalf of the community. Communities may not impersonate authorities, brands or the Administration, be used for spam or fraud, or be sold without our permission. Posts are not pre-moderated; violating content is removed upon reports, and communities may be removed for serious or repeated violations.',
      ],
    },
    {
      id: 'chats',
      title: '5. Chats and calls',
      blocks: [
        'Messages are stored on Zypo servers to deliver them, keep chat history and sync devices; Users can delete their messages. We do not actively read private chats; messages may be reviewed only when investigating a user report about specific messages, enforcing zero-tolerance CSAM/safety protections, or responding to a valid legal order. Voice and video calls are not recorded by the Administration. Spam, fraudulent links, harassment, threats and illegal content are prohibited in chats and calls.',
      ],
    },
    {
      id: 'services',
      title: '6–8. Pulse, Cinema, Wallet',
      blocks: [
        'Music uploads are governed by the [[/about/legal/pulse-rules-en|Pulse Publishing Rules]]. Cinema shows films and series through third-party players; the Administration does not host the video files and is not responsible for their content or availability. anci tokens, top-ups, transfers, withdrawals and merchants are governed by the [[/about/legal/wallet-en|Wallet Terms]].',
      ],
    },
    {
      id: 'copyright',
      title: '9. Copyright and DMCA notices',
      blocks: [
        'We respect intellectual property and comply with the U.S. Digital Millennium Copyright Act (17 U.S.C. § 512) and equivalent EU/international laws. For full takedown, counter-notice and repeat-infringer procedures, see our [[/about/legal/dmca|DMCA & Copyright Policy]]. Rights holders may send notices to contact@zypo.cc with the subject [DMCA] or [Copyright]. Valid notices are acted upon expeditiously (within 24 hours for Pulse tracks and up to 72 hours elsewhere). Repeat infringers are terminated.',
      ],
    },
    {
      id: 'sanctions',
      title: '10. Prohibited actions and enforcement',
      blocks: [
        'Prohibited: evading bans with new accounts; unauthorised bots, scraping or automated harvesting of user data; selling accounts; impersonating the Administration or others; organising coordinated harassment; interfering with service infrastructure or security controls. Enforcement measures include content removal, feature limits, temporary suspension, permanent account termination and Wallet restriction. Severe violations (such as CSAM, terrorism or malware) lead to immediate termination and, where required by law, reporting to competent authorities.',
      ],
    },
    {
      id: 'moderation',
      title: '11. Moderation, notices and appeals',
      blocks: [
        'Report violations via the in-app "Report" action or email contact@zypo.cc with [Content Complaint], [Community Complaint], [Illegal Content], [Child Safety] or [DSA]. Users receive a clear explanation when content is removed or an account is restricted. Decisions may be appealed by emailing [Appeal] within 30 days (and for users in the EU/EEA, within 6 months under Article 20 of the [[/about/legal/dsa|EU Digital Services Act Notice]]); appeals receive human review within 5 business days.',
      ],
    },
    {
      id: 'data',
      title: '12. Personal data and recommendations',
      blocks: [
        'See our [[/about/legal/privacy-en|Privacy Policy]], [[/about/legal/cookies-en|Cookie Policy]] and [[/about/legal/recommendations-en|Recommendation Systems Rules]].',
      ],
    },
    {
      id: 'liability',
      title: '13. Disclaimers, limitation of liability and disputes',
      blocks: [
        '13.1. DISCLAIMER OF WARRANTIES: TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, ZYPO IS PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED OR STATUTORY, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICES WILL BE UNINTERRUPTED, ERROR-FREE OR SECURE.',
        '13.2. LIMITATION OF LIABILITY: TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE ADMINISTRATION SHALL NOT BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES, LOSS OF PROFITS, DATA OR GOODWILL, OR DAMAGES CAUSED BY OUTAGES, OTHER USERS, THIRD-PARTY SERVICES OR FORCE MAJEURE EVENTS. OUR AGGREGATE LIABILITY FOR ALL CLAIMS ARISING OUT OF THESE TERMS OR THE SERVICES SHALL NOT EXCEED THE GREATER OF THE AMOUNTS PAID BY YOU TO THE ADMINISTRATION IN THE 12 MONTHS PRECEDING THE CLAIM OR USD 100 (OR EQUIVALENT). NOTHING IN THESE TERMS EXCLUDES OR LIMITS LIABILITY THAT CANNOT BE EXCLUDED UNDER APPLICABLE LAW (INCLUDING FOR FRAUD, WILLFUL MISCONDUCT, GROSS NEGLIGENCE, DEATH OR PERSONAL INJURY, OR MANDATORY EU/UK CONSUMER RIGHTS).',
        '13.3. Severability and disputes: if any provision is held invalid, the remaining provisions stay in effect. Before formal proceedings, please contact us at contact@zypo.cc; we aim to resolve disputes within 30 calendar days. Consumers in the EU/EEA may also pursue out-of-court dispute resolution under the EU DSA or bring claims before the competent courts of their place of residence.',
      ],
    },
    {
      id: 'contacts',
      title: '14. Contacts and email subjects',
      blocks: [
        'All requests go to contact@zypo.cc. Russian subjects from the Russian version are also accepted.',
        {
          table: {
            head: ['Subject', 'When'],
            rows: [
              ['[Content Complaint]', 'content violating these Terms'],
              ['[Community Complaint]', 'violations in a community or by its Editors'],
              ['[Illegal Content]', 'illegal content, drugs, terrorism, threats'],
              ['[Child Safety]', 'CSAM/CSEA or child safety emergency reports'],
              ['[DMCA]', 'U.S. DMCA copyright takedown or counter-notice'],
              ['[Copyright]', 'general rights holder infringement notice'],
              ['[DSA]', 'EU Digital Services Act authority or user requests'],
              ['[Appeal]', 'appealing a removal, moderation decision or ban'],
              ['[Security]', 'account compromise, suspicious activity'],
              ['[Account Deletion]', 'deleting your account'],
              ['[Privacy Rights]', 'GDPR / UK GDPR / US state privacy requests'],
              ['[Personal Data]', 'requests about your data or withdrawing consent'],
              ['[Wallet]', 'top-ups, transfers, withdrawals, suspension'],
              ['[Clarification]', 'replying to an Administration request'],
            ],
          },
        },
      ],
    },
  ],
};
