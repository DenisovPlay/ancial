'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';

import BrandLoader from '../../../components/brand-loader';
import ErrorState from '../../../components/error-state';
import Icon from '../../../components/svg-icon';
import Modal from '../../../components/modal';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import { cn } from '../../../lib/cn';
import CommunityChannelEditor from './community-channel-editor';
import CommunityModeration from './community-moderation';
import CommunityRoleEditor from './community-role-editor';
import CommunitySettingsEditor from './community-settings-editor';
import { Button, SCREEN_TRANSITION, rowClass, useIsDesktop, useScreenSlide } from './community-ui';
import {
  canCommunity,
  visibleManagementTabs,
  type CommunityAuditEntry,
  type CommunityLinkRequest,
  type CommunityManagementTab,
  type CommunityMember,
  type CommunityRoleList,
  type CommunityStructure,
} from '../lib/community-types';
import { communityErrorText } from '../lib/community-error';
import { communityAuditActionLabel, formatCommunityAuditDate } from '../lib/community-presentation';
import type { SocialLink } from '../../../lib/social-links';

type Props = {
  communityId: number;
  communityDescription: string;
  communityLink: string;
  communityName: string;
  communitySocials?: SocialLink[];
  initialTab?: CommunityManagementTab;
  isOpen: boolean;
  onClose: () => void;
  onCommunitySaved: (nextLink: string) => Promise<void>;
  onStructureChanged: () => Promise<void>;
  structure: CommunityStructure | null;
  structureFailed: boolean;
};

type ManagementView = 'overview' | 'create_channel' | 'edit_channel' | 'categories' | 'channel_permissions' | 'create_role' | 'edit_role';

const TAB_ICONS: Record<CommunityManagementTab, { bg: string; fill: string; icon: string }> = {
  community: { icon: 'IC-groups', bg: 'bg-purple-500/10', fill: 'fill-purple-500' },
  channels: { icon: 'IC-chats', bg: 'bg-blue-500/10', fill: 'fill-blue-500' },
  roles: { icon: 'IC-crown', bg: 'bg-amber-500/10', fill: 'fill-amber-500' },
  members: { icon: 'IC-user', bg: 'bg-emerald-500/10', fill: 'fill-emerald-500' },
  link_requests: { icon: 'IC-link', bg: 'bg-pink-500/10', fill: 'fill-pink-500' },
  audit: { icon: 'IC-history-all', bg: 'bg-zinc-500/10', fill: 'fill-zinc-400' },
};

const VIEW_TITLE_KEYS: Record<Exclude<ManagementView, 'overview'>, string> = {
  create_channel: 'community_create_channel',
  edit_channel: 'community_edit_channel',
  categories: 'community_categories',
  channel_permissions: 'community_channel_permissions',
  create_role: 'community_create_role',
  edit_role: 'community_edit_role',
};

export default function CommunityManageModal({ communityDescription, communityId, communityLink, communityName, communitySocials = [], initialTab = 'community', isOpen, onClose, onCommunitySaved, onStructureChanged, structure, structureFailed }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const isDesktop = useIsDesktop();
  const slide = useScreenSlide();
  const permissions = structure?.permissions;
  const tabs = useMemo(() => permissions ? visibleManagementTabs(permissions) : [], [permissions]);
  const hasManagementTabs = tabs.length > 0;
  const [activeTab, setActiveTab] = useState<CommunityManagementTab>(initialTab);
  const [roles, setRoles] = useState<CommunityRoleList | null>(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [linkRequests, setLinkRequests] = useState<CommunityLinkRequest[]>([]);
  const [audit, setAudit] = useState<CommunityAuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [managementView, setManagementView] = useState<ManagementView>('overview');
  // Сначала главный экран со списком разделов (как в настройках), раздел открывается поверх него.
  const [mobileSection, setMobileSection] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const contentScrollRef = useRef<HTMLDivElement>(null);
  // Скелетон — только при первой загрузке; при обновлении после действия список остаётся на месте (без сброса прокрутки и состояния).
  const hasLoadedRef = useRef(false);

  const loadManagement = useCallback(async () => {
    if (!hasManagementTabs || !permissions) return;
    if (!hasLoadedRef.current) setLoading(true);
    try {
      const [nextRoles, nextMembers, nextLinks, nextAudit] = await Promise.all([
        canCommunity(permissions, 'manage_roles') || canCommunity(permissions, 'manage_channels') || canCommunity(permissions, 'manage_members') ? AncialAPI.communityRoles(communityId) : Promise.resolve(null),
        canCommunity(permissions, 'manage_members') || canCommunity(permissions, 'manage_roles') ? AncialAPI.communityMembers(communityId) : Promise.resolve({ members: [] }),
        canCommunity(permissions, 'manage_channels') ? AncialAPI.communityLinkRequests(communityId) : Promise.resolve({ requests: [] }),
        canCommunity(permissions, 'view_audit_log') ? AncialAPI.communityAudit(communityId) : Promise.resolve({ entries: [], has_more: false }),
      ]);
      setRoles(nextRoles);
      setMembers(nextMembers.members);
      setLinkRequests(nextLinks.requests);
      setAudit(nextAudit.entries);
      hasLoadedRef.current = true;
    } catch (error) {
      console.error('Community management loading failed', error);
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    } finally {
      setLoading(false);
    }
  }, [communityId, hasManagementTabs, lang, permissions, showNote]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => void loadManagement(), 0);
    return () => clearTimeout(timer);
  }, [isOpen, loadManagement]);

  useEffect(() => {
    if (tabs.includes(activeTab)) return;
    const timer = setTimeout(() => setActiveTab(tabs[0] ?? 'channels'), 0);
    return () => clearTimeout(timer);
  }, [activeTab, tabs]);

  const scrollTop = () => {
    const el = contentScrollRef.current;
    const target = isDesktop ? el : el?.parentElement;
    if (target) target.scrollTop = 0;
  };

  const selectTab = (tab: CommunityManagementTab) => {
    setDirection(1);
    setActiveTab(tab);
    setManagementView('overview');
    setMobileSection(true);
    scrollTop();
  };

  const openView = useCallback((view: ManagementView) => {
    setDirection(view === 'overview' ? -1 : 1);
    setManagementView(view);
    scrollTop();
  }, []);

  const resolvedActiveTab = tabs.includes(activeTab) ? activeTab : tabs[0] ?? null;
  const showSection = isDesktop || mobileSection;

  const closeManagement = useCallback(() => {
    setManagementView('overview');
    setMobileSection(false);
    setActiveTab(initialTab);
    onClose();
  }, [initialTab, onClose]);

  const refreshAll = useCallback(async () => {
    await Promise.all([onStructureChanged(), loadManagement()]);
  }, [loadManagement, onStructureChanged]);

  const resolveLinkRequest = async (requestId: number, action: 'approve' | 'reject') => {
    try {
      await AncialAPI.mutateCommunityLinkRequest({ community_id: communityId, request_id: requestId, action });
      await refreshAll();
    } catch (error) {
      console.error('Community link request failed', error);
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    }
  };

  const tabLabel = (tab: CommunityManagementTab) => lang?.[`community_tab_${tab}`] || tab;

  const modalTitle = hasManagementTabs && managementView !== 'overview'
    ? (lang?.[VIEW_TITLE_KEYS[managementView]] || '')
    : showSection && !isDesktop && resolvedActiveTab
      ? tabLabel(resolvedActiveTab)
      : (lang?.community_management || '');

  const handleBack = hasManagementTabs && managementView !== 'overview'
    ? () => openView('overview')
    : hasManagementTabs && !isDesktop && mobileSection
      ? () => { setDirection(-1); setMobileSection(false); scrollTop(); }
      : undefined;

  const emptyText = (text?: string) => <p className="py-10 text-center text-sm text-zinc-500">{text || '—'}</p>;

  const sectionContent = (
    <>
      {loading && resolvedActiveTab !== 'community' ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-3xl bg-zinc-800/60" style={{ animationDelay: `${i * 100}ms` }} />
          ))}
        </div>
      ) : null}
      {resolvedActiveTab === 'community' ? (
        <CommunitySettingsEditor
          key={`${communityId}:${communityLink}:${communityName}:${communityDescription}:${JSON.stringify(communitySocials)}`}
          communityId={communityId}
          description={communityDescription}
          link={communityLink}
          name={communityName}
          socials={communitySocials}
          onSaved={onCommunitySaved}
        />
      ) : null}
      {!loading && resolvedActiveTab === 'channels' && structure ? (
        <CommunityChannelEditor communityId={communityId} onChanged={refreshAll} onOpenView={openView} roles={roles?.roles ?? []} structure={structure} view={managementView} />
      ) : null}
      {!loading && resolvedActiveTab === 'roles' && roles ? (
        <CommunityRoleEditor communityId={communityId} onChanged={refreshAll} onOpenView={openView} roleList={roles} view={managementView} />
      ) : null}
      {!loading && resolvedActiveTab === 'members' && structure ? (
        <CommunityModeration
          actorIsOwner={roles?.is_owner ?? structure.is_owner === true}
          actorPosition={roles?.highest_role_position ?? structure.highest_role_position}
          communityId={communityId}
          members={members}
          onChanged={refreshAll}
          permissions={structure.permissions}
          roles={roles?.roles ?? []}
        />
      ) : null}
      {!loading && resolvedActiveTab === 'link_requests' ? (
        <div className="flex flex-col gap-3">
          {linkRequests.length === 0 ? emptyText(lang?.community_link_requests_empty) : null}
          {linkRequests.map((request) => (
            <div key={request.id} className={cn(rowClass, 'flex-col !items-stretch !gap-0')}>
              <p className="font-semibold text-zinc-100">{request.title}</p>
              <p className="text-xs text-zinc-500">@{request.username}</p>
              {request.message ? <p className="mt-2 text-sm text-zinc-300">{request.message}</p> : null}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Button size="sm" onClick={() => void resolveLinkRequest(request.id, 'approve')} className="!bg-green-600/20 !text-green-400 hover:!bg-green-600 hover:!text-white">{lang?.approve}</Button>
                <Button size="sm" variant="danger" onClick={() => void resolveLinkRequest(request.id, 'reject')}>{lang?.reject}</Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {!loading && resolvedActiveTab === 'audit' ? (
        <div className="flex flex-col gap-3">
          {audit.length === 0 ? emptyText(lang?.community_audit_empty) : null}
          {audit.map((entry) => (
            <div key={entry.id} className={cn(rowClass, 'flex-col !items-stretch !gap-0')}>
              <p className="text-sm font-semibold text-zinc-100">{communityAuditActionLabel(entry.action, lang)}</p>
              <p className="mt-0.5 text-xs text-zinc-500">@{entry.username} · {formatCommunityAuditDate(entry.created_at, lang?.langname)}</p>
              {entry.reason ? <p className="mt-1.5 text-sm text-zinc-300">{entry.reason}</p> : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );

  const mainMenu = (
    <div className="rounded-3xl flex flex-col border border-zinc-600/30 bg-zinc-900 overflow-hidden">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          className="group flex w-full cursor-pointer items-center gap-1.5 p-1.5 text-left transition-[background-color,border-radius,outline-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800/60 active:scale-95 active:rounded-3xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-400"
          onClick={() => selectTab(tab)}
        >
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', TAB_ICONS[tab].bg)}>
            <Icon name={TAB_ICONS[tab].icon} className={cn('h-6 w-6', TAB_ICONS[tab].fill)} />
          </span>
          <span className="min-w-0 flex-grow truncate text-lg">{tabLabel(tab)}</span>
          <Icon name="IC-chevron-right" className="mr-1.5 h-6 w-6 shrink-0 fill-zinc-500 group-hover:fill-zinc-600" />
        </button>
      ))}
    </div>
  );

  // Ключ без managementView: редакторы хранят выбранную роль/канал в своём состоянии и не должны пересоздаваться при открытии формы.
  const screenKey = showSection ? String(resolvedActiveTab) : 'menu';

  const screen = (
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <m.div
        key={screenKey}
        custom={direction}
        variants={{
          enter: (dir: number) => ({ opacity: 0, x: slide * dir }),
          center: { opacity: 1, x: 0 },
          exit: (dir: number) => ({ opacity: 0, x: -slide * dir * 0.5 }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
        transition={SCREEN_TRANSITION}
      >
        {showSection ? sectionContent : mainMenu}
      </m.div>
    </AnimatePresence>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeManagement}
      title={modalTitle}
      closeLabel={lang?.close || lang?.cancel || 'Закрыть'}
      width={isDesktop ? 'lg' : 'md'}
      panelClassName={isDesktop && hasManagementTabs ? 'h-[640px]' : undefined}
      bodyClassName={isDesktop && hasManagementTabs ? 'flex min-h-0 flex-1 !overflow-hidden !p-0' : undefined}
      onBack={handleBack}
      backLabel={lang?.back || 'Назад'}
    >
      {!hasManagementTabs ? (
        structure ? (
          <ErrorState variant="inline" title={lang?.community_permission_error || 'Недостаточно прав'} />
        ) : structureFailed ? (
          <ErrorState
            variant="inline"
            title={lang?.community_load_error}
            onRetry={() => void onStructureChanged()}
          />
        ) : (
          <div className="flex min-h-32 items-center justify-center">
            <BrandLoader size="sm" />
          </div>
        )
      ) : isDesktop ? (
        <>
          <aside className="flex w-60 shrink-0 flex-col gap-1.5 overflow-y-auto border-r border-zinc-600/30 px-3 pb-3 pt-16">
            {tabs.map((tab) => {
              const active = resolvedActiveTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => selectTab(tab)}
                  className={cn(
                    'relative cursor-pointer rounded-full px-3 py-2 text-left duration-300 active:scale-95',
                    active ? 'text-white' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100',
                  )}
                >
                  {active ? (
                    <m.span layoutId="community-tab-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-full bg-purple-600" />
                  ) : null}
                  <span className="relative flex items-center gap-3">
                    <Icon name={TAB_ICONS[tab].icon} className={cn('h-6 w-6 shrink-0 duration-300', active ? 'fill-white' : 'fill-zinc-500')} />
                    {tabLabel(tab)}
                  </span>
                </button>
              );
            })}
          </aside>
          <div ref={contentScrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pt-16">
            <div className="px-3 pb-3">{screen}</div>
          </div>
        </>
      ) : (
        <div ref={contentScrollRef}>{screen}</div>
      )}
    </Modal>
  );
}
