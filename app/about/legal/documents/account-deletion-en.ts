import type { LegalDoc } from './types';

export const ACCOUNT_DELETION_EN: LegalDoc = {
  slug: 'account-deletion-en',
  lang: 'en',
  title: 'Account Deletion',
  summary: 'How to delete your account and what happens to your data',
  version: '1.0',
  effective: 'Version of 7 December 2026.',
  intro: [
    'This page explains how to exercise your right to erasure (GDPR Art. 17, CCPA/CPRA Right to Delete, and Google Play / Apple App Store account deletion requirements). Russian version: [[/about/legal/account-deletion|Удаление аккаунта]].',
  ],
  sections: [
    {
      id: 'how',
      title: '1. How to request deletion',
      blocks: [
        {
          list: [
            'Email contact@zypo.cc with the subject [Account Deletion] from the email address linked to your account, or include your username in the request.',
            'We may ask you to verify account ownership (for example via a one-time code sent to your linked email or phone) to prevent unauthorised deletion.',
            'Your account and associated personal data are erased within 30 calendar days after verification, and we confirm by email once completed.',
          ],
        },
      ],
    },
    {
      id: 'before',
      title: '2. Before deletion',
      blocks: [
        {
          list: [
            'withdraw or transfer any remaining anci tokens — Wallet accounts and balances cannot be recovered after deletion;',
            'save any materials you wish to keep: posts, messages and uploaded tracks will be permanently removed;',
            'if you created a community, transfer ownership to another member first, otherwise the community may be deleted.',
          ],
        },
      ],
    },
    {
      id: 'what',
      title: '3. What is deleted and what may be retained',
      blocks: [
        'Deleted across our systems: your profile, posts and comments, chat messages (removed for conversation participants as well), unsent message and post drafts, uploaded media and Pulse tracks, listening history, playlists, subscriptions, active sign-in sessions and Wallet accounts.',
        'Limited records we are legally required to keep (such as Wallet transaction accounting logs or active legal/safety/fraud records) are isolated and retained solely for the statutory period, after which they are permanently purged.',
        'Account deletion is permanent and irreversible.',
      ],
    },
    {
      id: 'more',
      title: '4. More information',
      blocks: [
        'For retention periods and your privacy rights under GDPR, UK GDPR and U.S. state laws, see our [[/about/legal/privacy-en|Privacy Policy]].',
      ],
    },
  ],
};
