'use client';

import Modal from '../../components/modal';
import type { FormEvent, MouseEvent } from 'react';
import type { WalletAccount } from '../../lib/api-v2';
import Icon from '../../components/svg-icon';
import { LoadingButton } from '../../components/loading-button';
import { CloseAccountSlider } from './close-account-slider';

interface ProductsAccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Record<string, string> | null;
  accounts: WalletAccount[];
  productsView: 'list' | 'confirm_delete' | 'create';
  setProductsView: (v: 'list' | 'confirm_delete' | 'create') => void;
  createAccountTitle: string;
  setCreateAccountTitle: (v: string) => void;
  createAccountError: string | null;
  createAccountLoading: boolean;
  accountToDelete: WalletAccount | null;
  deleteAccountError: string | null;
  deleteAccountLoading: boolean;
  handleTopage: (path: string) => void;
  handleCreateAccount: (e: FormEvent) => void;
  handleDeleteAccountClick: (e: MouseEvent, acc: WalletAccount) => void;
  handleConfirmDeleteAccount: () => void | Promise<void>;
}

/**
 * Модалка «Мои продукты» (список счетов / создание / закрытие) — вынесена из
 * wallet-content дословно; состояние остаётся в WalletContent.
 */
export function ProductsAccountsModal({
  isOpen,
  onClose,
  lang,
  accounts,
  productsView,
  setProductsView,
  createAccountTitle,
  setCreateAccountTitle,
  createAccountError,
  createAccountLoading,
  accountToDelete,
  deleteAccountError,
  deleteAccountLoading,
  handleTopage,
  handleCreateAccount,
  handleDeleteAccountClick,
  handleConfirmDeleteAccount,
}: ProductsAccountsModalProps) {
  return (
    <>

      {/* 1. MODAL: Products/Accounts (Мои счета) */}
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        width="sm"
        showHeader={true}
        title={productsView === 'list' ? (lang?.my_prod || 'Мои продукты') : productsView === 'create' ? (lang?.t_account || 'Новый счёт') : (lang?.closeaccount || 'Закрыть счёт')}
        bodyClassName="max-h-96 p-0"
        onBack={productsView !== 'list' ? () => setProductsView('list') : undefined}
        backLabel={lang?.back || 'Назад'}
      >
        <div className="glass-panel [--glass-alpha:0] [--glass-blur:16px]">
          {productsView === 'list' && (
            <div className="flex flex-col gap-3">
              {accounts.map((acc) => (
                <div key={acc.id} className="border border-zinc-600/30 shadow relative flex rounded-3xl p-3 flex-grow text-zinc-100 bg-zinc-900 hover:bg-zinc-700 transition-colors ease-[ease] duration-300 cursor-pointer justify-center">
                  <div className="flex flex-col flex-grow">
                    <span className="text-lg">{acc.name} <span className="text-sm">({acc.id})</span></span>
                    <span className="text-2xl font-extrabold">
                      {acc.balance}{' '}
                      <Icon name="IC-anci" className="w-6 h-6 lg:w-8 lg:h-8 inline fill-purple-500 -mt-1.5" />
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteAccountClick(e, acc)}
                    className="flex items-center px-1.5 transition ease-[ease] duration-300 rounded-3xl cursor-pointer"
                  >
                    <Icon name="IC-times" className="fill-white w-8 h-8" />
                  </button>
                </div>
              ))}
              <div className="flex gap-3 sticky bottom-0">
                <button
                  type="button"
                  onClick={() => setProductsView('create')}
                  className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] shadow border border-zinc-600/30 active:scale-95 shadow relative flex rounded-3xl p-2 flex-grow text-zinc-100 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 cursor-pointer justify-center"
                >
                  <div className="flex flex-col flex-grow text-left">
                    <span className="text-lg lg:text-2xl font-extrabold">{lang?.t_account || 'Товарный счёт'}</span>
                    <span className="text-xs lg:text-lg">{lang?.t_account_desc || 'Откройте новый счёт'}</span>
                  </div>
                  <div className="flex items-center px-1.5 transition ease-[ease] duration-300">
                    <Icon name="IC-plus-circle" className="fill-white w-10 h-10" />
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => { onClose(); handleTopage('/wallet/merchant'); }}
                  className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] shadow border border-zinc-600/30 active:scale-95 shadow relative flex rounded-3xl p-2 flex-grow text-zinc-100 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 cursor-pointer justify-center"
                >
                  <div className="flex flex-col flex-grow text-left">
                    <span className="text-lg lg:text-2xl font-extrabold">{lang?.merchant || 'Мерчант'}</span>
                    <span className="text-xs lg:text-lg">{lang?.merchant_desc || 'Подключение сайтов'}</span>
                  </div>
                  <div className="flex items-center px-1.5 transition ease-[ease] duration-300">
                    <Icon name="IC-plus-circle" className="fill-white w-10 h-10" />
                  </div>
                </button>
              </div>
            </div>
          )}

          {productsView === 'confirm_delete' && accountToDelete && (
            <div className="flex flex-col gap-3 text-zinc-100">
              <p className="text-base text-zinc-300">
                {lang?.want_to_close_account || 'Вы хотите закрыть счет'} <span className="font-bold text-white">{accountToDelete.name}</span> <span className="font-mono text-zinc-400">({accountToDelete.id})</span>?
              </p>
              <p className="text-xs text-zinc-400">
                {lang?.closed_accounts_notice || 'Закрытые счета нельзя будет восстановить. Убедитесь, что на счете отсутствуют средства, иначе они будут списаны безвозвратно.'}
              </p>
              {deleteAccountError && (
                <p className="text-red-500 text-sm font-semibold">{deleteAccountError}</p>
              )}
              <CloseAccountSlider
                key={accountToDelete.id}
                label={lang?.close_account_slide || 'Сдвиньте, чтобы закрыть'}
                actionLabel={lang?.closeaccount || 'Закрыть счёт'}
                keyboardHint={lang?.close_account_slide_keyboard || 'Для подтверждения нажмите дважды. Escape отменяет действие.'}
                confirmLabel={lang?.close_account_slide_confirm || 'Нажмите ещё раз'}
                releaseLabel={lang?.close_account_slide_release || 'Отпустите, чтобы закрыть'}
                loading={deleteAccountLoading}
                onConfirm={handleConfirmDeleteAccount}
              />
            </div>
          )}

          {productsView === 'create' && (
            <form onSubmit={handleCreateAccount} className="flex flex-col gap-3 text-zinc-100">
              <div className="flex flex-col w-full text-left">
                <span className="text-zinc-400 pl-4 z-20">{lang?.accountname || 'Название счёта'}</span>
                <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                  <input
                    type="text"
                    value={createAccountTitle}
                    onChange={(e) => setCreateAccountTitle(e.target.value)}
                    placeholder={lang?.eg_personal_account || "Например: Личный счёт"}
                    maxLength={50}
                    className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
                  />
                </div>
              </div>
              {createAccountError && (
                <p className="text-red-500 text-sm font-semibold">{createAccountError}</p>
              )}
              <LoadingButton
                type="submit"
                loading={createAccountLoading}
                className="enabled:cursor-pointer enabled:active:scale-95 w-full flex items-center justify-center gap-3 px-4 py-3 text-base transition-[background-color,color,scale,transform] ease-[ease] duration-300 bg-purple-700 hover:bg-purple-600 disabled:bg-purple-800/50 disabled:text-zinc-400 text-zinc-100 rounded-full shadow font-bold"
              >
                {lang?.createaccount || 'Создать счёт'}
              </LoadingButton>
            </form>
          )}
        </div>
      </Modal>
    </>
  );
}
