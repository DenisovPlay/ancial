'use client';

import Link from "@/app/components/app-link";
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useMemo, Suspense } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI, getApiMessage, type WalletMerchantDetails, type WalletMerchantOrder } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache.ts';
import AppImage from '../../../components/app-image';
import Icon from '../../../components/svg-icon';
import BrandLoader from '../../../components/brand-loader';
import ErrorState from '../../../components/error-state';
import { Switch } from '../../../components/switch';

function MerchantField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex flex-col w-full text-left">
      <span className="text-zinc-400 pl-4 z-20">{label}</span>
      <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
        <input
          type="text"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 text-white placeholder-zinc-600"
        />
      </div>
    </div>
  );
}

function AboutContentInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, isAuthenticated, isLoading: authLoading } = useAuth();
  const { showNote } = useNotification();

  const merchantId = useMemo(() => {
    const id = searchParams.get('id');
    return id ? parseInt(id, 10) : 0;
  }, [searchParams]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [merchant, setMerchant] = useState<WalletMerchantDetails | null>(null);
  const [totalPayments, setTotalPayments] = useState(0);
  const [totalEarned, setTotalEarned] = useState(0);
  const [orders, setOrders] = useState<WalletMerchantOrder[]>([]);

  const [img, setImg] = useState('');
  const [description, setDescription] = useState('');
  const [sUrl, setSUrl] = useState('');
  const [eUrl, setEUrl] = useState('');
  const [cUrl, setCUrl] = useState('');
  const [feePaid, setFeePaid] = useState<'buyer' | 'merchant'>('buyer');

  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadData = async (showLoading = false) => {
    if (!merchantId) {
      setError(lang?.invalid_merchant_id || 'Некорректный идентификатор мерчанта');
      setLoading(false);
      return;
    }
    if (showLoading && !merchant) setLoading(true);
    try {
      const res = await AncialAPI.getMerchantInfo(merchantId);
      if (res && res.merchant) {
        setMerchant(res.merchant);
        setTotalPayments(res.stats.total_payments || 0);
        setTotalEarned(res.stats.total_earned || 0);
        setOrders(res.orders || []);

        setImg(res.merchant.img || '');
        setDescription(res.merchant.description || '');
        setSUrl(res.merchant.s_url || '');
        setEUrl(res.merchant.e_url || '');
        setCUrl(res.merchant.c_url || '');
        setFeePaid(res.merchant.fee_paid || 'buyer');
        setError(null);

        cache.set(`wallet_merchant_detail_cache_${merchantId}`, res, { category: 'wallet', subcategory: 'merchant_details' });
      } else {
        if (!merchant) setError(lang?.merchant_not_found || 'Мерчант не найден');
      }
    } catch (err) {
      if (!merchant) setError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_loading_merchant_settings || 'Ошибка загрузки настроек мерчанта'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push(`/login?backurl=/wallet/merchant/about?id=${merchantId}`);
      return;
    }

    const cacheKey = `wallet_merchant_detail_cache_${merchantId}`;
    const parsed = cache.get<{
      merchant?: WalletMerchantDetails;
      stats?: { total_payments?: number | string; total_earned?: number | string };
      orders?: WalletMerchantOrder[];
    }>(cacheKey, { category: 'wallet', subcategory: 'merchant_details' });
    let hasCache = false;
    if (parsed && parsed.merchant) {
      // SWR-гидратация из кэша до ответа API — сеттлеры здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMerchant(parsed.merchant);
      if (parsed.stats) {
        setTotalPayments(Number(parsed.stats.total_payments) || 0);
        setTotalEarned(Number(parsed.stats.total_earned) || 0);
      }
      if (parsed.orders) setOrders(parsed.orders);
      setImg(parsed.merchant.img || '');
      setDescription(parsed.merchant.description || '');
      setSUrl(parsed.merchant.s_url || '');
      setEUrl(parsed.merchant.e_url || '');
      setCUrl(parsed.merchant.c_url || '');
      setFeePaid(parsed.merchant.fee_paid || 'buyer');
      hasCache = true;
      setLoading(false);
    }

    loadData(!hasCache);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-загрузка: повторный запуск при пересоздании loadData недопустим
  }, [authLoading, isAuthenticated, merchantId]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveLoading(true);
    setSaveError(null);

    try {
      const res = await AncialAPI.updateMerchant(merchantId, {
        img,
        description,
        s_url: sUrl,
        e_url: eUrl,
        c_url: cUrl,
        fee_paid: feePaid
      });

      if (res && res.success) {
        showNote({
          content: lang?.settings_saved_successfully || 'Настройки успешно сохранены!',
          type: 'success',
          time: 3
        });
        if (merchant) {
          setMerchant({
            ...merchant,
            img,
            description,
            s_url: sUrl,
            e_url: eUrl,
            c_url: cUrl,
            fee_paid: feePaid
          });
        }
      } else {
        setSaveError(getApiMessage(res.message, lang, lang?.failed_to_update_settings || 'Не удалось обновить настройки'));
      }
    } catch (err) {
      setSaveError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_updating_settings || 'Ошибка обновления настроек'));
    } finally {
      setSaveLoading(false);
    }
  };

  const handleWithdrawClick = () => {
    showNote({
      content: lang?.withdrawals_in_development || 'Вывод средств находится в разработке. Обратитесь в техподдержку.',
      type: 'info',
      time: 5
    });
  };

  const getOrderStatusBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return (
          <span className="border border-zinc-600/30 bg-green-500/25 text-green-500 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_paid || 'Оплачен'}
          </span>
        );
      case 'created':
        return (
          <span className="border border-zinc-600/30 bg-amber-500/25 text-amber-500 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_created || 'Создан'}
          </span>
        );
      case 'pending':
        return (
          <span className="border border-zinc-600/30 bg-amber-500/25 text-amber-500 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_pending || 'Ожидание'}
          </span>
        );
      case 'finished':
        return (
          <span className="border border-zinc-600/30 bg-zinc-500/25 text-zinc-400 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_finished || 'Выплачен'}
          </span>
        );
      case 'cancelled':
        return (
          <span className="border border-zinc-600/30 bg-red-500/25 text-red-500 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_cancelled || 'Отменен'}
          </span>
        );
      case 'failed':
        return (
          <span className="border border-zinc-600/30 bg-red-500/25 text-red-500 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_failed || 'Ошибка'}
          </span>
        );
      case 'refunded':
        return (
          <span className="border border-zinc-600/30 bg-blue-500/25 text-blue-500 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_refunded || 'Возвращён'}
          </span>
        );
      default:
        return (
          <span className="border border-zinc-600/30 bg-zinc-500/25 text-zinc-400 px-3 py-1.5 text-xs rounded-full shrink-0">
            {lang?.status_unknown || 'Неизвестен'}
          </span>
        );
    }
  };

  if (loading && !merchant) {
    return (
      <div className="flex flex-col w-full items-center justify-start min-h-screen pb-24 lg:pb-6 gap-3 bg-gradient-to-b from-lime-800/50 lg:from-black to-black via-black text-white">
        <div className="w-full max-w-screen-2xl h-14 flex items-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
          <div className="h-8 w-44 bg-zinc-800/70 rounded-full animate-pulse" />
        </div>

        <div className="w-full max-w-screen-2xl px-3 lg:px-0 grid grid-cols-1 lg:grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-zinc-800/70 border border-zinc-600/30 rounded-3xl p-3 h-20 animate-pulse" />
          ))}
        </div>

        <div className="w-full max-w-screen-2xl px-3 lg:px-0 grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-zinc-800/70 border border-zinc-600/30 rounded-3xl p-3 h-96 animate-pulse" />
          <div className="bg-zinc-800/70 border border-zinc-600/30 rounded-3xl p-3 h-96 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !merchant) {
    return (
      <ErrorState
        variant="page"
        title={error || (lang?.error_loading_merchant || 'Ошибка загрузки мерчанта')}
        actionHref="/wallet/merchant"
        actionLabel={lang?.back_to_merchants || 'Назад к мерчантам'}
      />
    );
  }

  const callbackStatus = merchant.c_url ? (lang?.callback_connected || 'Callback подключён') : '';

  return (
    <div className="flex flex-col w-full items-center justify-start min-h-screen pb-24 lg:pb-6 gap-3 bg-gradient-to-b from-lime-800/50 lg:from-black to-black via-black text-white">
      {/* Header */}
      <div className="w-full max-w-screen-2xl h-14 flex items-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
        <Link
          href="/wallet/merchant"
          className="w-fit text-2xl lg:text-3xl font-extralight hover:text-zinc-300 transition-[color,font-size,line-height,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer min-w-0"
        >
          <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline shrink-0" />
          <span className="truncate">{merchant.name}</span>
        </Link>
      </div>

      {/* Stats Widgets */}
      <div className="w-full max-w-screen-2xl px-3 lg:px-0 grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="flex items-center gap-3 w-full p-3 border border-zinc-600/30 bg-zinc-800/70 rounded-3xl text-left shadow">
          <AppImage
            width={56}
            height={56}
            fallbackSrc="/img/placeholders/user.png"
            src={merchant.img || '/img/placeholders/user.png'}
            className="rounded-full h-14 w-14 object-cover shrink-0 border border-zinc-600/30"
            alt={merchant.name}
          />
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-base lg:text-lg font-bold text-white truncate">{merchant.name}</span>
            <div className="flex items-center gap-3 text-zinc-400 text-xs">
              <span className="shrink-0">ID: {merchant.id}</span>
              {callbackStatus && (
                <>
                  <div className="rounded-full h-1 w-1 bg-zinc-500 shrink-0" />
                  <span className="truncate">{callbackStatus}</span>
                </>
              )}
            </div>
          </div>
          {merchant.status === 1 ? (
            <span className="border border-zinc-600/30 bg-green-500/25 text-green-500 px-3 py-1.5 text-xs rounded-full shrink-0">
              {lang?.active || 'Активен'}
            </span>
          ) : (
            <span className="border border-zinc-600/30 bg-red-500/25 text-red-500 px-3 py-1.5 text-xs rounded-full shrink-0">
              {lang?.inactive || 'Неактивен'}
            </span>
          )}
        </div>

        <div className="bg-zinc-800/70 border border-zinc-600/30 shadow rounded-3xl p-3 flex flex-col justify-center gap-3 text-left">
          <div className="text-2xl lg:text-3xl font-bold text-white">{totalPayments}</div>
          <span className="text-zinc-400 text-sm">{lang?.total_payments || 'Всего платежей'}</span>
        </div>

        <div className="bg-zinc-800/70 border border-zinc-600/30 shadow rounded-3xl p-3 flex items-center gap-3 text-left">
          <div className="flex flex-col min-w-0 flex-1 gap-3">
            <div className="text-2xl lg:text-3xl font-bold text-white truncate">{totalEarned} ₽</div>
            <span className="text-zinc-400 text-sm">{lang?.available_for_withdrawal || 'Доступно для вывода'}</span>
          </div>
          <button
            type="button"
            onClick={handleWithdrawClick}
            className="border border-zinc-600/30 cursor-pointer shrink-0 flex items-center justify-center px-4 py-2 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full shadow font-medium"
          >
            {lang?.withdraw || 'Вывести'}
          </button>
        </div>
      </div>

      {/* Settings Form + Operations List */}
      <div className="w-full max-w-screen-2xl px-3 lg:px-0 grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
        {/* Left Side: Settings Form */}
        <div className="flex flex-col gap-3 w-full">
          <span className="text-2xl lg:text-3xl font-bold text-white text-left">{lang?.settings || 'Настройки'}</span>

          <form onSubmit={handleSaveSettings} className="flex flex-col gap-3 w-full text-left bg-zinc-800/70 border border-zinc-600/30 p-3 rounded-3xl">
            <MerchantField
              label={lang?.image_label || 'Изображение'}
              value={img}
              onChange={setImg}
              placeholder={lang?.avatar_url_placeholder || 'URL аватара'}
            />

            <MerchantField
              label={lang?.description_label || 'Описание'}
              value={description}
              onChange={setDescription}
              placeholder={lang?.merchant_description_placeholder || 'Описание мерчанта'}
            />

            <MerchantField
              label={lang?.success_url || 'URL успешной оплаты'}
              value={sUrl}
              onChange={setSUrl}
              placeholder="https://..."
            />

            <MerchantField
              label={lang?.error_url || 'URL неуспешной оплаты'}
              value={eUrl}
              onChange={setEUrl}
              placeholder="https://..."
            />

            <MerchantField
              label="CallBack URL"
              value={cUrl}
              onChange={setCUrl}
              placeholder="https://..."
            />

            {/* Fee Paid Switcher */}
            <div className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm">
              <span className="text-zinc-400">{lang?.fee_paid_by || 'Комиссию платит:'}</span>
              <div className="flex items-center gap-3">
                <span className={`font-medium transition-colors duration-300 ${feePaid === 'buyer' ? 'text-white' : 'text-zinc-500'}`}>{lang?.buyer || 'Покупатель'}</span>
                <Switch
                  checked={feePaid === 'merchant'}
                  onChange={(checked) => setFeePaid(checked ? 'merchant' : 'buyer')}
                  tone="green"
                  offTone="purple"
                  ariaLabel={lang?.fee_paid_by || 'Комиссию платит'}
                />
                <span className={`font-medium transition-colors duration-300 ${feePaid === 'merchant' ? 'text-white' : 'text-zinc-500'}`}>{lang?.merchant || 'Мерчант'}</span>
              </div>
            </div>

            {saveError && (
              <span className="text-red-500 text-sm font-medium text-center">
                {saveError}
              </span>
            )}

            <button
              type="submit"
              disabled={saveLoading}
              className="border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2.5 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 bg-purple-700 hover:bg-purple-600 text-zinc-100 rounded-full w-full shadow disabled:opacity-50 font-semibold"
            >
              {saveLoading ? (lang?.saving || 'Сохранение...') : (lang?.save || 'Сохранить')}
            </button>
          </form>
        </div>

        {/* Right Side: Orders List */}
        <div className="flex flex-col gap-3 w-full">
          <span className="text-2xl lg:text-3xl font-bold text-white text-left">{lang?.operations || 'Операции'}</span>

          <div className="flex flex-col w-full border border-zinc-600/30 bg-zinc-800/50 lg:bg-zinc-800/70 rounded-3xl overflow-hidden max-h-[600px] overflow-y-auto">
            {orders.length > 0 ? (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="w-full flex items-center gap-3 p-3 hover:bg-zinc-700/50 transition-colors ease-[ease] duration-300 text-left"
                >
                  <div className="flex flex-col min-w-0 flex-1 gap-3">
                    <span className="font-semibold text-white text-sm md:text-base truncate">
                      [#{order.id}] {order.order_hash}
                    </span>

                    <div className="flex flex-wrap items-center gap-3 text-zinc-400 text-xs">
                      <span>
                        {lang?.amount || 'Сумма:'} <span className="text-zinc-200 font-medium">{order.amount} ₽</span>
                      </span>
                      <div className="rounded-full h-1 w-1 bg-zinc-500" />
                      <span className="truncate">
                        {lang?.label || 'Лейбл:'} <span className="text-zinc-200 font-medium">{order.label || '—'}</span>
                      </span>
                      {order.description && (
                        <>
                          <div className="rounded-full h-1 w-1 bg-zinc-500" />
                          <span className="truncate">
                            {lang?.description_table || 'Описание:'} <span className="text-zinc-200 font-medium">{order.description}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {getOrderStatusBadge(order.status)}
                </div>
              ))
            ) : (
              <div className="text-center w-full p-6 flex flex-col gap-3 justify-center items-center">
                <AppImage skeleton={false} src="/img/load-placeholders/nothingfound.webp" width={224} height={224} className="h-48 w-auto" alt="" />
                <span className="text-sm text-zinc-300 font-medium">
                  {lang?.no_operations_for_merchant || 'Нет зарегистрированных операций по этому мерчанту.'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AboutContent() {
  return (
    <Suspense fallback={
      <div className="bg-black"><BrandLoader screen /></div>
    }>
      <AboutContentInner />
    </Suspense>
  );
}
