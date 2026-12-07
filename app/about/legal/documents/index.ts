import { ACCOUNT_DELETION_EN } from './account-deletion-en.ts';
import { ACCOUNT_DELETION_RU } from './account-deletion-ru.ts';
import { CONSENT_RU } from './consent-ru.ts';
import { COOKIES_EN } from './cookies-en.ts';
import { COOKIES_RU } from './cookies-ru.ts';
import { DMCA_EN } from './dmca-en.ts';
import { DSA_EN } from './dsa-en.ts';
import { PRIVACY_EN } from './privacy-en.ts';
import { PRIVACY_RU } from './privacy-ru.ts';
import { PULSE_RULES_EN } from './pulse-rules-en.ts';
import { PULSE_RULES_RU } from './pulse-rules-ru.ts';
import { RECOMMENDATIONS_EN } from './recommendations-en.ts';
import { RECOMMENDATIONS_RU } from './recommendations-ru.ts';
import { RULES_RU } from './rules-ru.ts';
import { TERMS_EN } from './terms-en.ts';
import type { LegalDoc } from './types.ts';
import { WALLET_EN } from './wallet-en.ts';
import { WALLET_RU } from './wallet-ru.ts';

/** Тексты документов по slug — только для серверной страницы документа (в клиентский бандл не попадают). */
export const LEGAL_DOCS: Record<string, LegalDoc> = Object.fromEntries(
  [
    RULES_RU,
    PRIVACY_RU,
    CONSENT_RU,
    PULSE_RULES_RU,
    WALLET_RU,
    RECOMMENDATIONS_RU,
    COOKIES_RU,
    ACCOUNT_DELETION_RU,
    TERMS_EN,
    PRIVACY_EN,
    COOKIES_EN,
    PULSE_RULES_EN,
    WALLET_EN,
    RECOMMENDATIONS_EN,
    ACCOUNT_DELETION_EN,
    DMCA_EN,
    DSA_EN,
  ].map((doc) => [doc.slug, doc]),
);
