import type { LegalDoc } from './types';

export const DMCA_EN: LegalDoc = {
  slug: 'dmca',
  lang: 'en',
  title: 'DMCA & Copyright Policy',
  summary: 'US DMCA takedowns, counter-notices and repeat infringers',
  version: '1.0',
  effective: 'Version of 7 December 2026, effective upon publication.',
  intro: [
    'ZeniFlow respects intellectual property rights and responds expeditiously to claims of copyright infringement under the U.S. Digital Millennium Copyright Act, 17 U.S.C. § 512 ("DMCA"), as well as equivalent EU and international copyright laws. This policy covers content hosted across Feed, Communities and Pulse.',
    { note: 'For U.S. DMCA Safe Harbor notices and counter-notices, email contact@zypo.cc with the subject [DMCA] (or [Copyright]).' },
  ],
  sections: [
    {
      id: 'agent',
      title: '1. Designated Copyright Agent',
      blocks: [
        'Written notifications of claimed infringement under 17 U.S.C. § 512(c)(3) must be submitted to our Designated Copyright Contact:',
        {
          list: [
            'Recipient: Designated Copyright Agent — ZeniFlow (Zypo)',
            'Email: contact@zypo.cc (subject: [DMCA])',
            'Website: https://zypo.cc/about/legal/dmca',
          ],
        },
        'Note: Please only submit copyright notices or counter-notices to this channel. Other inquiries will not be processed under this Policy.',
      ],
    },
    {
      id: 'notice',
      title: '2. Elements of a DMCA Takedown Notice (17 U.S.C. § 512(c)(3))',
      blocks: [
        'To be legally effective, your written notification must include substantially all of the following:',
        {
          list: [
            'A physical or electronic signature of a person authorised to act on behalf of the owner of an exclusive right allegedly infringed.',
            'Identification of the copyrighted work claimed to have been infringed (or a representative list if multiple works are covered).',
            'Identification of the material claimed to be infringing and information reasonably sufficient to permit us to locate it — include the exact https://zypo.cc URL (track, post or community link).',
            'Information reasonably sufficient to permit us to contact you, such as your full name, postal address, telephone number and email address.',
            'A statement that you have a good-faith belief that use of the material in the manner complained of is not authorised by the copyright owner, its agent or the law.',
            'A statement that the information in the notification is accurate, and under penalty of perjury, that you are the owner or authorised to act on behalf of the owner.',
          ],
        },
        'Upon receipt of a complete and valid notice, we act expeditiously (within 24 hours for Pulse audio tracks and up to 72 hours for other content) to remove or disable access to the identified material and notify the uploader.',
      ],
    },
    {
      id: 'counter',
      title: '3. Counter-Notification Procedure (17 U.S.C. § 512(g))',
      blocks: [
        'If your content was removed or disabled due to mistake or misidentification, you may submit a written Counter-Notice to contact@zypo.cc with the subject [DMCA] or [Appeal] containing:',
        {
          list: [
            'Your physical or electronic signature.',
            'Identification of the material removed/disabled and the exact Zypo URL where it appeared before removal.',
            'A statement under penalty of perjury that you have a good-faith belief the material was removed or disabled as a result of mistake or misidentification.',
            'Your full name, postal address, telephone number and a statement that you consent to the jurisdiction of the Federal District Court for the judicial district in which your address is located (or, if outside the United States, any judicial district in which ZeniFlow may be found), and that you will accept service of process from the person who submitted the original DMCA notification or their agent.',
          ],
        },
        'We forward valid counter-notices to the original claimant. Unless the claimant notifies us within 10 to 14 business days that they have filed a court action seeking a restraining order, we may restore the removed content.',
      ],
    },
    {
      id: 'repeat',
      title: '4. Repeat Infringer Policy (17 U.S.C. § 512(i))',
      blocks: [
        'In accordance with 17 U.S.C. § 512(i), ZeniFlow maintains and enforces a policy terminating user accounts that are repeat copyright infringers in appropriate circumstances:',
        {
          list: [
            'Confirmed infringement strikes are logged across your account for up to 3 years.',
            'In Pulse, three confirmed strikes result in permanent upload revocation and termination of repeat-infringer accounts (see [[/about/legal/pulse-rules-en|Pulse Publishing Rules]]).',
            'Flagrant infringement (such as impersonating an artist/label or uploading entire catalogues without rights) may lead to immediate permanent termination.',
          ],
        },
      ],
    },
    {
      id: 'misrep',
      title: '5. Misrepresentations (17 U.S.C. § 512(f))',
      blocks: [
        'Please note that under 17 U.S.C. § 512(f), any person who knowingly materially misrepresents that material or activity is infringing, or that it was removed by mistake or misidentification, may be subject to liability for damages, including costs and attorneys\' fees.',
      ],
    },
  ],
};
