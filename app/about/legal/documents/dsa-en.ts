import type { LegalDoc } from './types';

export const DSA_EN: LegalDoc = {
  slug: 'dsa',
  lang: 'en',
  title: 'EU Digital Services Act Notice',
  summary: 'Single point of contact, Notice & Action, appeals and safety',
  version: '1.0',
  effective: 'Version of 7 December 2026, effective upon publication.',
  intro: [
    'This notice sets out ZeniFlow\'s transparency and compliance disclosures under Regulation (EU) 2022/2065 (the EU Digital Services Act, "DSA") and applicable child-safety and online safety rules for users located in the European Union / EEA and the United Kingdom.',
  ],
  sections: [
    {
      id: 'contacts',
      title: '1. Single Point of Contact (DSA Art. 11 & 12)',
      blocks: [
        {
          list: [
            'Authorities (EU Member State authorities, European Commission, European Board for Digital Services — Art. 11): contact@zypo.cc with the subject [DSA].',
            'Users & Recipients of the Service (Art. 12): contact@zypo.cc with [DSA], [Illegal Content], [Content Complaint] or [Appeal], or via in-app "Report" actions.',
            'Languages of communication: English and Russian.',
          ],
        },
      ],
    },
    {
      id: 'notice-action',
      title: '2. Notice and Action Mechanism (DSA Art. 16)',
      blocks: [
        'Any person or entity may notify ZeniFlow of content on Zypo believed to be illegal under EU or Member State law. Use the in-app "Report" button on posts, comments, tracks or communities, or email contact@zypo.cc with [Illegal Content] or [DSA] and include:',
        {
          list: [
            'a sufficiently substantiated explanation of why you allege the content is illegal;',
            'a clear indication of the exact electronic location, such as the specific https://zypo.cc URL(s);',
            'your name and email address (optional for CSAM/critical safety reports, required to receive updates);',
            'a statement confirming your good-faith belief that the information and allegations are accurate and complete.',
          ],
        },
        'We send an acknowledgement of receipt without undue delay where contact details are provided and notify you of our reasoned decision once reviewed.',
      ],
    },
    {
      id: 'appeals',
      title: '3. Statement of Reasons, Appeals & Out-of-Court Disputes (DSA Art. 17, 20, 21)',
      blocks: [
        '3.1. When we remove content, restrict visibility, suspend a Wallet or disable an account because content is illegal or breaches our [[/about/legal/terms|Terms of Service]], we provide a clear Statement of Reasons explaining the facts, legal/contractual basis and redress options.',
        '3.2. Internal Complaint-Handling (Art. 20): EU/EEA users may appeal any moderation decision free of charge within 6 months of being notified by emailing contact@zypo.cc with the subject [Appeal]. Decisions are not left solely to automated tools and receive timely human review within 5 business days.',
        '3.3. Out-of-Court Dispute Settlement (Art. 21): EU users also have the right to select any certified out-of-court dispute settlement body in the EU to resolve disputes that could not be settled internally.',
      ],
    },
    {
      id: 'algorithms',
      title: '4. Recommender Systems & Advertising Transparency (DSA Art. 26 & 27)',
      blocks: [
        'Zypo does not display targeted behavioral advertising inside user feeds based on profiling or special categories of data. Full disclosure of our recommender systems (Pulse "For You", "Similar", Feed "Explore") and non-profiled alternatives (chronological Following feed, "Top", "New") appears in [[/about/legal/recommendations-en|Recommendation Systems Rules]].',
      ],
    },
    {
      id: 'safety',
      title: '5. Protection of Minors & Child Safety Standards (CSAE / CSAM Zero Tolerance)',
      blocks: [
        'ZeniFlow strictly prohibits Child Sexual Abuse Material (CSAM) and Child Sexual Exploitation and Abuse (CSEA), grooming, sextortion or child endangerment anywhere on Zypo (Feed, Chats, Calls, Communities, Pulse). Violations lead to immediate permanent termination, preservation of evidence and mandatory reporting to competent child-protection and law-enforcement authorities.',
        'To report child safety concerns immediately, email contact@zypo.cc with the subject [Child Safety] or use the in-app report menu. For age requirements and parental controls, see [[/about/legal/terms|Terms of Service]] and [[/about/legal/privacy-en|Privacy Policy]].',
      ],
    },
  ],
};
