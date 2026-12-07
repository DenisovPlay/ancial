import type { LegalDoc } from './types';

export const WALLET_EN: LegalDoc = {
  slug: 'wallet-en',
  lang: 'en',
  title: 'Wallet Terms',
  summary: 'anci tokens, top-ups, transfers, withdrawals, merchants',
  version: '1.1',
  effective: 'Version of 7 December 2026. Applies alongside the Terms of Service.',
  intro: [
    'These Wallet Terms supplement the [[/about/legal/terms|Terms of Service]] and govern the Zypo Wallet and anci tokens. Inquiries go to contact@zypo.cc with the subject [Wallet]. Russian version: [[/about/legal/wallet|Условия Кошелька]].',
  ],
  sections: [
    {
      id: 'tokens',
      title: '1. Nature of anci tokens',
      blocks: [
        '1.1. anci are closed-loop internal accounting credits used exclusively within Zypo services for peer-to-peer transfers, supporting creators and paying Zypo merchants.',
        '1.2. anci tokens are NOT legal tender, fiat currency, e-money, bank deposits, securities, commodities or crypto-assets (including under EU MiCA or U.S. federal/state securities and money-transmitter rules). They pay no interest and are not insured by FDIC, SIPC, EU deposit guarantee schemes or any government authority.',
        '1.3. Tokens are recorded in the User\'s Wallet accounts. A User may hold multiple Wallet accounts.',
      ],
    },
    {
      id: 'topup',
      title: '2. Top-ups and payment processing',
      blocks: [
        '2.1. Wallet accounts are topped up via third-party payment service providers shown at checkout. Payment methods, payable amount, credited anci tokens, fees and limits are clearly displayed before confirmation.',
        '2.2. Tokens are credited once payment confirmation is received from the payment partner. Unpaid orders may be cancelled.',
        '2.3. If payment succeeded but tokens were not credited, email contact@zypo.cc with [Wallet] and your order number.',
      ],
    },
    {
      id: 'transfers',
      title: '3. Peer-to-peer transfers',
      blocks: [
        '3.1. Tokens can be transferred to other Zypo users by username, email, phone or payment QR code. Recipient, amount and any fee are displayed prior to confirmation.',
        '3.2. Executed transfers are final and irreversible; erroneous transfers can only be returned with the recipient\'s consent.',
      ],
    },
    {
      id: 'withdraw',
      title: '4. Payouts and taxes',
      blocks: [
        '4.1. Payouts/withdrawals are available via methods listed in the Wallet subject to eligibility checks (verified account, minimum threshold and limits). You are responsible for accurate payout details.',
        '4.2. Fees, timelines and limits appear before submission. Payout requests may be declined where fraud, abuse or a violation of these Terms is detected, in which case tokens are returned to your Wallet account pending review.',
        '4.3. Users are solely responsible for reporting and paying any taxes applicable to funds received under local law.',
      ],
    },
    {
      id: 'merchants',
      title: '5. Merchants',
      blocks: [
        '5.1. A Merchant is a user or community accepting anci tokens for goods or digital services via Zypo Wallet.',
        '5.2. Merchants are solely responsible for the legality, accurate description, delivery and statutory consumer warranties of what they offer. ZeniFlow is not a party to transactions between buyer and Merchant.',
        '5.3. Merchant status may be declined or revoked upon rule violations, fraud indicators or repeated buyer complaints.',
      ],
    },
    {
      id: 'prohibited',
      title: '6. Prohibited financial conduct & AML/Sanctions',
      blocks: [
        {
          list: [
            'buying or selling illegal goods, services or prohibited content;',
            'money laundering, terrorist financing, fraud, stolen card/payment funding, or evading EU, UK, U.S. (OFAC) or other applicable sanctions;',
            'artificially inflating activity or exploiting promotions to harvest tokens;',
            'funding a Wallet with another person\'s payment instrument without their authorisation.',
          ],
        },
      ],
    },
    {
      id: 'freeze',
      title: '7. Holds, account closure and disputes',
      blocks: [
        '7.1. Wallet operations may be temporarily placed on hold during fraud, chargeback, AML/sanctions checks or upon a binding order from competent authorities. Contact contact@zypo.cc with [Wallet] for review.',
        '7.2. Please withdraw or transfer tokens before deleting your account — once deleted, Wallet accounts and remaining balances cannot be restored.',
        '7.3. Wallet transaction history remains accessible inside your Wallet prior to account deletion and is retained solely as required by financial record-keeping laws.',
      ],
    },
  ],
};
