'use client';

import AppImage from '../../../components/app-image';
import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { AncialAPI, getApiMessage, type WalletAccount, type WalletTransaction } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache.ts';
import Modal from '../../../components/modal';
import { TransactionItem, TransactionDetailsModal } from '../../components/transaction-item';
import Icon from '../../../components/svg-icon';
import ErrorState from '../../../components/error-state';
import { LoadingButton } from '../../../components/loading-button';

/** Плоское сравнение WalletAccount по полям: cache.get()/API отдают новый объект каждый раз. */
function isSameAccount(a: WalletAccount | null, b: WalletAccount): boolean {
  if (!a) return false;
  return a.id === b.id && a.name === b.name && a.balance === b.balance && a.status === b.status;
}

interface AccountContentProps {
  accountId: number;
}

export default function AccountContent({ accountId }: AccountContentProps) {
  const router = useRouter();
  const { lang, isAuthenticated, isLoading: authLoading, user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentAccount, setCurrentAccount] = useState<WalletAccount | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const activeFilter = 'all';

  // Modals state
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [isCloseConfirmModalOpen, setIsCloseConfirmModalOpen] = useState(false);
  const [isTransactionDetailsModalOpen, setIsTransactionDetailsModalOpen] = useState(false);

  const [selectedTransaction, setSelectedTransaction] = useState<WalletTransaction | null>(null);

  // Form states - Topup
  const [topupAmount, setTopupAmount] = useState('');
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupError, setTopupError] = useState<string | null>(null);

  // Form states - Request / Receive
  const [receiveQrUrl, setReceiveQrUrl] = useState<string | null>(null);
  const [receiveLoading, setReceiveLoading] = useState(false);
  const [receiveError, setReceiveError] = useState<string | null>(null);

  // Close account loading
  const [closeLoading, setCloseLoading] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const strings = useMemo(() => {
    return {
      withdraw: lang?.withdraw || 'Вывести',
      send: lang?.wallet_transfer || 'Перевести',
      receive: lang?.receive || 'Запросить',
      deposit: lang?.deposit || 'Пополнить',
      active: lang?.active || 'Активен',
      history: lang?.history || 'История',
      system: lang?.system || 'Система',
      cancel: lang?.cancel || 'Отменить',
      closeaccount: lang?.closeaccountButton || 'Закрыть счёт',
      bankaccount: lang?.bankaccount || 'Счёт'
    };
  }, [lang]);

  const loadData = useCallback(async (showLoading = false) => {
    // currentAccount сознательно не читается здесь и не сидит в deps:
    // новый объект счёта пересоздавал loadData и перезапускал эффект загрузки
    // (цикл «Maximum update depth exceeded»). Наличие данных проверяется через
    // bail-out в setCurrentAccount ниже.
    if (showLoading) setLoading(true);
    try {
      const overview = await AncialAPI.getWalletOverview();
      const loadedAccounts = overview.accounts || [];

      const found = loadedAccounts.find(a => a.id === accountId);
      if (found) {
        // Функциональный апдейт: React bail-out'ит рендер, если вернули тот же стейт.
        setCurrentAccount((prev) => (isSameAccount(prev, found) ? prev : found));
        setError(null);
        cache.set(`wallet_account_cache_${accountId}`, found, { category: 'wallet', subcategory: 'accounts' });
      } else {
        setError((prevError) => prevError ?? (lang?.account_not_found_or_restricted || 'Счёт не найден или доступ ограничен'));
      }
    } catch (err: unknown) {
      setError((prevError) => prevError ?? getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_loading_account || 'Ошибка загрузки счёта'));
    } finally {
      setLoading(false);
    }
  }, [accountId, lang]);

  const loadTransactions = useCallback(async () => {
    try {
      const response = await AncialAPI.getTransactions({
        account_id: accountId,
        sort: activeFilter
      });
      const fetchedTrans = response.transactions || [];
      setTransactions(fetchedTrans);
      cache.set(`wallet_account_trans_cache_${accountId}`, fetchedTrans, { category: 'wallet', subcategory: 'transactions' });
    } catch (err: unknown) {
      console.error('Failed to load account transactions:', err);
    }
  }, [accountId, activeFilter]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      // Неавторизован — терминальное состояние, снимаем лоадер сразу.
      setLoading(false);
      setError(lang?.auth_required || 'Требуется авторизация');
      return;
    }

    const parsedAccount = cache.get<WalletAccount>(`wallet_account_cache_${accountId}`, { category: 'wallet', subcategory: 'accounts' });
    const parsedTrans = cache.get<WalletTransaction[]>(`wallet_account_trans_cache_${accountId}`, { category: 'wallet', subcategory: 'transactions' });
    let hasCache = false;

    // Guard от цикла: cache.get() парсит JSON и возвращает НОВЫЙ объект на каждый вызов.
    // Безусловный setCurrentAccount здесь давал новую ссылку → рендер → новый loadData
    // (deps [.., currentAccount, ..]) → повторный эффект → «Maximum update depth exceeded».
    if (parsedAccount && parsedAccount.id) {
      if (!isSameAccount(currentAccount, parsedAccount)) {
        setCurrentAccount(parsedAccount);
      }
      hasCache = true;
      setLoading(false);
    }

    if (Array.isArray(parsedTrans)) {
      setTransactions(parsedTrans);
    }

    loadData(!hasCache);
    loadTransactions();
  }, [authLoading, isAuthenticated, accountId, loadData, loadTransactions]);

  // Load QR code when receive modal opens
  useEffect(() => {
    if (isReceiveModalOpen) {
      const loadQR = async () => {
        setReceiveLoading(true);
        setReceiveError(null);
        try {
          const res = await AncialAPI.generateQRCode(accountId);
          setReceiveQrUrl(res.qr_url);
        } catch (err: unknown) {
          setReceiveError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_to_generate_qr || 'Не удалось сгенерировать QR-код'));
        } finally {
          setReceiveLoading(false);
        }
      };
      loadQR();
    } else {
      // Модалка закрыта — терминальный сброс QR.
      setReceiveQrUrl(null);
    }
  }, [isReceiveModalOpen, accountId, lang?.failed_to_generate_qr]);

  const handleTopage = (path: string) => {
    router.push(path);
  };


  // Quick Action - Topup submission
  const handleTopupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(topupAmount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setTopupError(lang?.enter_correct_amount || 'Укажите корректную сумму');
      return;
    }

    setTopupLoading(true);
    setTopupError(null);
    try {
      const res = await AncialAPI.createTopup(parsedAmount, accountId);
      if (res && res.order_hash) {
        router.push(`/pay/${res.order_hash}`);
      } else if (res && res.payment_url) {
        const relativeUrl = res.payment_url.startsWith('http')
          ? new URL(res.payment_url).pathname + new URL(res.payment_url).search
          : res.payment_url;
        router.push(relativeUrl);
      } else {
        setTopupError(lang?.failed_to_create_topup_invoice || 'Не удалось создать счет для пополнения');
      }
    } catch (err: unknown) {
      setTopupError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_creating_topup || 'Ошибка при создании пополнения'));
    } finally {
      setTopupLoading(false);
    }
  };

  // Quick Action - Close Account submission
  const handleCloseAccount = async () => {
    setCloseLoading(true);
    setCloseError(null);
    try {
      await AncialAPI.deleteAccount(accountId);
      setIsCloseConfirmModalOpen(false);
      // Redirect back to wallet dashboard
      router.push('/wallet');
    } catch (err: unknown) {
      setCloseError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_to_close_account || 'Не удалось закрыть счёт'));
    } finally {
      setCloseLoading(false);
    }
  };

  const ownedAccountIds = new Set([accountId]);


  if (loading && !currentAccount) {
    return (
      <div className="flex flex-col w-full items-center justify-start min-h-screen pb-3 lg:pb-6 gap-3 bg-gradient-to-b from-black to-black via-black text-white">
        <div className="w-full max-w-screen-2xl h-14 flex items-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
          <span className="w-fit text-3xl font-extralight flex items-center gap-1.5 cursor-pointer">
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {strings.bankaccount}
          </span>
        </div>

        <div className="flex max-w-screen-2xl flex-col lg:flex-row gap-3 w-full transition ease-[ease] duration-300">
          <div className="flex flex-col gap-3 w-full lg:w-fit transition-[width] ease-[ease] duration-300 shrink-0">
            <div className="px-6 lg:-mx-3 -my-3 py-3 flex flex-nowrap gap-3 justify-center items-center w-full overflow-x-auto viewport transition-[margin] ease-[ease] duration-300">
              <div className="shrink-0 p-3 flex flex-col border border-zinc-600/30 bg-zinc-800/70 rounded-3xl shadow-lg duration-300 w-48 lg:w-64 h-24 lg:h-32 animate-pulse">
                <div className="w-24 lg:w-32 h-6 lg:h-8 bg-zinc-700/60 rounded-full mb-3" />
                <div className="w-16 lg:w-24 h-4 bg-zinc-700/60 rounded-full" />
                <div className="flex-grow" />
                <div className="flex items-center gap-3">
                  <div className="w-8 h-4 bg-zinc-700/60 rounded-full" />
                  <div className="flex-grow" />
                  <div className="w-12 h-4 bg-zinc-700/60 rounded-full" />
                </div>
              </div>
            </div>

            <div className="sticky flex flex-col gap-3 w-full transition-[padding] ease-[ease] duration-300 shrink-0 lg:pt-0" style={{ zIndex: 98, top: '56px' }}>
              <div className="px-3 lg:px-0 flex flex-nowrap justify-start items-center gap-3 overflow-x-auto viewport w-full transition-[padding] ease-[ease] duration-300">
                <div className="h-9 w-32 bg-zinc-800/70 border border-zinc-600/30 rounded-3xl animate-pulse shrink-0" />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 w-full transition ease-[ease] duration-300 flex-grow">
            <div className="flex gap-3 items-center w-full transition-[padding] ease-[ease] duration-300 px-3 lg:px-0">
              <span className="text-xl lg:text-3xl font-bold text-white flex-grow shrink-0 transition-[font-size,line-height] ease-[ease] duration-300">{strings.history}</span>
            </div>

            <div className="flex flex-col items-center justify-center w-full border border-zinc-600/30 bg-zinc-800/50 lg:bg-zinc-800/70 rounded-3xl overflow-hidden transition-colors ease-[ease] duration-300 p-3 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center justify-between w-full animate-pulse py-1">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-zinc-700/60 rounded-full shrink-0" />
                    <div className="flex flex-col gap-1.5">
                      <div className="h-4 w-32 bg-zinc-700/60 rounded" />
                      <div className="h-3 w-20 bg-zinc-700/60 rounded" />
                    </div>
                  </div>
                  <div className="h-5 w-16 bg-zinc-700/60 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !currentAccount) {
    return (
      <ErrorState variant="page" title={error || (lang?.error_loading_account || 'Ошибка загрузки счёта')} actionHref="/wallet" actionLabel={lang?.back_to_wallet || 'Назад в кошелёк'} />
    );
  }

  return (
    <div className="flex flex-col w-full items-center justify-start min-h-screen pb-3 lg:pb-6 gap-3 bg-gradient-to-b from-black to-black via-black text-white">

      <div className="w-full max-w-screen-2xl h-14 flex items-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
        <Link
          href="/wallet"
          className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 cursor-pointer"
        >
          <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
          {strings.bankaccount}
        </Link>
      </div>

      <div className="flex max-w-screen-2xl flex-col lg:flex-row gap-3 w-full transition ease-[ease] duration-300">
        <div className="flex flex-col gap-3 w-full lg:w-fit transition-[width] ease-[ease] duration-300 shrink-0">
          <div className="px-6 lg:-mx-3 -my-3 py-3 flex flex-nowrap gap-3 justify-center items-center w-full overflow-x-auto viewport transition-[margin] ease-[ease] duration-300">
            <div className="shrink-0 p-3 flex flex-col border border-zinc-600/30 bg-zinc-800/70 rounded-3xl shadow-lg transition-[height,width] ease-[ease] duration-300 w-48 lg:w-64 h-24 lg:h-32">
              <span className="lg:font-black text-white text-xl lg:text-3xl">
                {currentAccount.balance}{' '}
                <Icon name="IC-anci" className="w-6 h-6 lg:w-8 lg:h-8 inline fill-purple-500 -mt-1.5" />
              </span>
              <span className="text-zinc-200 text-sm lg:text-lg">{currentAccount.name}</span>
              <div className="flex-grow"></div>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 text-white bg-zinc-800/80 border border-zinc-600/30 rounded-full text-xs">{currentAccount.id}</span>
                <div className="flex-grow"></div>
                <span className="px-1.5 py-0.5 bg-lime-500/25 text-lime-500 border border-zinc-600/30 rounded-full text-xs">{strings.active}</span>
              </div>
            </div>
          </div>

          <div className="sticky flex flex-col gap-3 w-full transition-[padding] ease-[ease] duration-300 shrink-0 lg:pt-0" style={{ zIndex: 98, top: '56px' }}>
            <div className="px-3 lg:px-0 flex flex-nowrap justify-start items-center gap-3 overflow-x-auto viewport w-full transition-[padding] ease-[ease] duration-300">
              <button onClick={() => setIsTopupModalOpen(true)} className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.7] [--glass-blur:16px] hidden shrink-0 items-center gap-3 text-zinc-300 hover:[--glass-tint:var(--color-zinc-800)] hover:[--glass-alpha:1] hover:text-white shadow rounded-3xl cursor-pointer py-1.5 px-3 transition-[backdrop-filter,background-color,color,scale,transform] ease-[ease] duration-300 active:scale-95">
                <Icon name="IC-topup" className="fill-white w-5 h-5 inline" /> {strings.deposit}
              </button>
              <button onClick={() => handleTopage(`/wallet/form?form=sendtouser&sender_id=${accountId}`)} className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.7] [--glass-blur:16px] hidden shrink-0 items-center gap-3 text-zinc-300 hover:[--glass-tint:var(--color-zinc-800)] hover:[--glass-alpha:1] hover:text-white shadow rounded-3xl cursor-pointer py-1.5 px-3 transition-[backdrop-filter,background-color,color,scale,transform] ease-[ease] duration-300 active:scale-95">
                <Icon name="IC-send" className="fill-white w-5 h-5 inline" /> {strings.send}
              </button>
              <button onClick={() => setIsReceiveModalOpen(true)} className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.7] [--glass-blur:16px] hidden shrink-0 items-center gap-3 text-zinc-300 hover:[--glass-tint:var(--color-zinc-800)] hover:[--glass-alpha:1] hover:text-white shadow rounded-3xl cursor-pointer py-1.5 px-3 transition-[backdrop-filter,background-color,color,scale,transform] ease-[ease] duration-300 active:scale-95">
                <Icon name="IC-send" className="fill-white w-5 h-5 inline rotate-180" /> {strings.receive}
              </button>
              <button onClick={() => setIsCloseConfirmModalOpen(true)} className="bg-red-500/25 shrink-0 flex items-center gap-3 text-red-500 hover:bg-red-700/40 shadow rounded-3xl cursor-pointer py-1.5 px-3 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 border border-zinc-600/30">
                <Icon name="IC-times" className="fill-red-500 w-5 h-5" />
                {strings.closeaccount}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 w-full transition ease-[ease] duration-300 flex-grow">
          <div className="flex gap-3 items-center w-full transition-[padding] ease-[ease] duration-300 px-3 lg:px-0">
            <span className="text-xl lg:text-3xl font-bold text-white flex-grow shrink-0 transition-[font-size,line-height] ease-[ease] duration-300">{strings.history}</span>
          </div>

          <div className="flex flex-col items-center justify-center w-full border border-zinc-600/30 bg-zinc-800/50 lg:bg-zinc-800/70 rounded-3xl overflow-hidden transition-colors ease-[ease] duration-300">
            {transactions.length > 0 ? (
              <div className="w-full">
                {transactions.map((trans, index) => (
                  <TransactionItem
                    key={trans.id}
                    trans={trans}
                    onClick={(t) => {
                      setSelectedTransaction(t);
                      setIsTransactionDetailsModalOpen(true);
                    }}
                    ownedIds={ownedAccountIds}
                    systemLabel={strings.system}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center w-full flex flex-col gap-0.5 justify-center items-center pb-3">
                <AppImage skeleton={false} src="/img/load-placeholders/nothingfound.webp" width={224} height={224} className="h-56 w-auto" alt="Empty" />
                <span className="text-base text-zinc-100 w-full text-center font-black">{lang?.too_empty || 'Слишком пусто...'}</span>
                <span className="text-sm text-zinc-300 w-full text-center font-medium">{lang?.maybe_filters_broken || 'Может фильтры сломались или ты ничего не переводил...'}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL 1: Пополнение (Deposit) */}
      <Modal isOpen={isTopupModalOpen} onClose={() => setIsTopupModalOpen(false)} title={lang?.deposit || "Пополнение"} width="sm">
        <form onSubmit={handleTopupSubmit} className="flex flex-col gap-3 text-zinc-100 text-left">

          <div className="flex flex-col w-full text-left">
            <span className="text-zinc-400 pl-4 z-20">{lang?.topup_amount_rub || 'Сумма пополнения (₽)'}</span>
            <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
              <input
                type="number"
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                placeholder={lang?.t_amm || "Сумма"}
                className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-4 text-white text-base"
                required
                min="10"
              />
            </div>
          </div>

          {topupError && <span className="text-red-500 text-sm text-center font-medium">{topupError}</span>}

          <LoadingButton
            type="submit"
            loading={topupLoading}
            loadingText={lang?.wait_loading || 'Подождите...'}
            className="border border-zinc-600/30 flex items-center justify-center gap-3 px-4 py-3 text-lg transition-[background-color,opacity] ease-[ease] duration-300 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow disabled:opacity-50"
          >
            {lang?.deposit || 'Пополнить'}
          </LoadingButton>
        </form>
      </Modal>

      {/* MODAL 2: Получить (Request / Receive) */}
      <Modal isOpen={isReceiveModalOpen} onClose={() => setIsReceiveModalOpen(false)} title={lang?.request_transfer || "Запросить перевод"} width="sm">
        <div className="flex flex-col gap-3 text-zinc-100">
          <div className="flex items-center gap-3 w-full">
            <div className="flex items-center justify-center p-3 bg-white rounded-3xl flex-col shadow border border-zinc-600/30 min-h-30 min-w-30">
              {receiveLoading ? (
                <Icon name="IC-loader" className="w-7 h-7 animate-spin fill-zinc-500" />
              ) : receiveQrUrl ? (
                <AppImage
                  src={receiveQrUrl}
                  width={96}
                  height={96}
                  unoptimized
                  loader={({ src }) => src}
                  className="w-24 h-24"
                  alt="Account QR Code"
                />
              ) : (
                <span className="text-xs text-zinc-500 text-center px-2">{lang?.qr_unavailable || 'QR недоступен'}</span>
              )}
            </div>
            {user && (
              <div className="flex flex-col flex-grow min-w-0">
                {user.username && <span className="font-semibold text-white">@{user.username}</span>}
                {user.phone && <span className="text-zinc-300 truncate">{user.phone}</span>}
                {user.email && <span className="text-zinc-400 truncate">{user.email}</span>}
              </div>
            )}
          </div>

          {receiveError && (
            <div className="rounded-3xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {receiveError}
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL 3: Закрытие счёта (Close account confirmation) */}
      <Modal isOpen={isCloseConfirmModalOpen} onClose={() => setIsCloseConfirmModalOpen(false)} title={lang?.close_account_title || "Закрытие счета"} width="sm">
        <div className="flex flex-col gap-3 text-zinc-100 text-left">
          <span className="text-zinc-300 text-base leading-relaxed">
            {lang?.are_you_sure_close_account || 'Вы действительно хотите закрыть этот счёт? Все средства должны быть выведены до закрытия счёта. Данное действие необратимо.'}
          </span>

          {closeError && <span className="text-red-500 text-sm font-medium text-center">{closeError}</span>}

          <div className="flex gap-3">
            <button
              onClick={handleCloseAccount}
              disabled={closeLoading}
              className="flex-1 flex items-center justify-center gap-3 px-4 py-3 text-base transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-red-600 hover:bg-red-500 text-zinc-100 rounded-3xl shadow cursor-pointer font-bold disabled:opacity-50"
            >
              {closeLoading ? (lang?.closing || 'Закрытие...') : (lang?.yes_close || 'Да, закрыть')}
            </button>
            <button
              onClick={() => setIsCloseConfirmModalOpen(false)}
              className="flex-1 flex items-center justify-center gap-3 px-4 py-3 text-base transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-3xl cursor-pointer font-semibold border border-zinc-700"
            >
              {lang?.cancel || 'Отмена'}
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL 4: Transaction Details (Детали операции) */}
      <TransactionDetailsModal
        transaction={selectedTransaction}
        isOpen={isTransactionDetailsModalOpen}
        onClose={() => setIsTransactionDetailsModalOpen(false)}
        ownedIds={ownedAccountIds}
        systemLabel={strings.system}
      />

      <div className="lg:hidden h-20" />
    </div>
  );
}
