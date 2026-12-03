'use client';

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import ConfirmDeleteModal from '../../../components/confirm-delete-modal';
import { Dropdown, DropdownItem } from '../../../components/navigation';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import {
  canManageCommunityMember,
  canManageCommunityRole,
  type CommunityMember,
  type CommunityPermissionMap,
  type CommunityRole,
} from '../lib/community-types';
import { communityErrorText } from '../lib/community-error';
import { communityRoleBadgeStyle, communityRoleLabel } from '../lib/community-presentation';
import AppImage from '../../../components/app-image';
import Icon from '../../../components/svg-icon';
import { normalizeAvatarUrl } from '../../../lib/avatar';
import { rowClass } from './community-ui';

type Props = {
  actorIsOwner: boolean;
  actorPosition: number | null;
  communityId: number;
  members: CommunityMember[];
  onChanged: () => Promise<void>;
  permissions: CommunityPermissionMap;
  roles: CommunityRole[];
};
/** Появление и исчезновение плашки роли у имени. */
const PILL_MOTION = {
  initial: { opacity: 0, scale: 0.85 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.85 },
  transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] },
} as const;

type PendingModeration = { action: 'ban' | 'kick'; userId: number };

const RoleDot = ({ color }: { color: string }) => (
  <span className="flex h-5 w-5 items-center justify-center"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} /></span>
);

/**
 * Смена содержимого меню. В покое блок имеет естественный размер (как у остальных дропдаунов, ничего не режется);
 * размер фиксируется только на время перехода: от прежнего к новому, затем возвращается к auto.
 */
function SwapSize({ children, forward, swapKey }: { children: ReactNode; forward: boolean; swapKey: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const prevSize = useRef<{ height: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const next = { height: el.offsetHeight, width: el.offsetWidth };
    const prev = prevSize.current;
    prevSize.current = next;
    if (!prev || (prev.width === next.width && prev.height === next.height)) return;
    el.style.overflow = 'hidden';
    const animation = el.animate(
      [
        { height: `${prev.height}px`, width: `${prev.width}px` },
        { height: `${next.height}px`, width: `${next.width}px` },
      ],
      { duration: 150, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
    );
    const release = () => { el.style.overflow = ''; };
    animation.onfinish = release;
    animation.oncancel = release;
  }, [swapKey]);

  return (
    <div ref={boxRef}>
      <motion.div
        key={swapKey}
        initial={{ opacity: 0, x: forward ? 12 : -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.12, ease: [0.32, 0.72, 0, 1] }}
        className="flex w-full flex-col gap-1"
      >
        {children}
      </motion.div>
    </div>
  );
}

export default function CommunityModeration({ actorIsOwner, actorPosition, communityId, members, onChanged, permissions, roles }: Props) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [pendingModeration, setPendingModeration] = useState<PendingModeration | null>(null);
  const [openActionsFor, setOpenActionsFor] = useState<number | null>(null);
  const [rolesMenuFor, setRolesMenuFor] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const canManageMembers = permissions.manage_members === true;
  const visibleMembers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter((member) => [member.fname, member.lname, member.username].filter(Boolean).join(' ').toLowerCase().includes(needle));
  }, [members, query]);
  const canManageRoles = permissions.manage_roles === true;

  const canAssignRole = (role: CommunityRole) => canManageRoles
    && role.system_key !== 'member'
    && canManageCommunityRole({ actorIsOwner, actorPosition, roleIsSystem: false, rolePosition: role.position })
    && Object.entries(role.permissions).every(([permission, enabled]) => !enabled || permissions[permission as keyof CommunityPermissionMap] === true);

  const moderate = async (action: 'mute' | 'unmute' | 'kick' | 'ban', userId: number) => {
    try {
      await AncialAPI.moderateCommunity({ community_id: communityId, action, user_id: userId, ...(action === 'mute' ? { duration_seconds: 3600 } : {}) });
      await onChanged();
      showNote({ content: lang?.community_saved || '', type: 'success', time: 4 });
    } catch (error) {
      console.error('Community moderation failed', error);
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    }
  };

  const confirmModeration = () => {
    const pending = pendingModeration;
    setPendingModeration(null);
    if (pending) void moderate(pending.action, pending.userId);
  };

  const changeRole = async (action: 'assign' | 'remove', userId: number, roleId: number) => {
    try {
      await AncialAPI.mutateCommunityMemberRole({ community_id: communityId, user_id: userId, role_id: roleId, action });
      await onChanged();
    } catch (error) {
      console.error('Community member role update failed', error);
      showNote({ content: communityErrorText(error, lang), type: 'error', time: 5 });
    }
  };

  const closeMenu = () => { setOpenActionsFor(null); setRolesMenuFor(null); };

  const startModeration = (action: 'mute' | 'unmute' | 'kick' | 'ban', userId: number) => {
    closeMenu();
    if (action === 'kick' || action === 'ban') {
      setPendingModeration({ action, userId });
      return;
    }
    void moderate(action, userId);
  };

  const menuItems = (member: CommunityMember): ReactNode[] => {
    const items: ReactNode[] = [];
    if (rolesMenuFor === member.id) {
      items.push(
        <DropdownItem key="back" onClick={() => setRolesMenuFor(null)} icon="IC-chevron-left" className="text-sm text-zinc-400" iconClassName="h-5 w-5 fill-zinc-400">
          {lang?.community_add_role}
        </DropdownItem>,
      );
      const assignable = roles.filter((role) => canAssignRole(role) && !member.roles.some((assigned) => assigned.id === role.id));
      assignable.forEach((role) => items.push(
        <DropdownItem key={`add-${role.id}`} iconNode={<RoleDot color={role.color} />} className="text-sm text-zinc-200" onClick={() => { closeMenu(); void changeRole('assign', member.id, role.id); }}>
          {communityRoleLabel(role, lang)}
        </DropdownItem>,
      ));
      if (assignable.length === 0) items.push(<div key="empty" className="px-3 py-2 text-sm text-zinc-500">—</div>);
      return items;
    }

    if (canManageRoles) {
      items.push(
        <DropdownItem key="add-role" onClick={() => setRolesMenuFor(member.id)} icon="IC-plus" className="text-sm text-zinc-200" iconClassName="h-5 w-5 fill-zinc-300">
          {lang?.community_add_role}
        </DropdownItem>,
      );
      member.roles
        .filter((role) => role.system_key !== 'member' && canManageCommunityRole({ actorIsOwner, actorPosition, roleIsSystem: false, rolePosition: role.position }))
        .forEach((role) => items.push(
          <DropdownItem key={`rm-${role.id}`} icon="IC-times" className="text-sm text-zinc-400" iconClassName="h-5 w-5 fill-zinc-500" onClick={() => { closeMenu(); void changeRole('remove', member.id, role.id); }}>
            {lang?.community_remove_role}: {communityRoleLabel(role, lang)}
          </DropdownItem>,
        ));
    }
    if (canManageRoles && canManageMembers) items.push(<div key="sep" className="my-1 h-px bg-zinc-700/60" />);
    if (canManageMembers) {
      const tile = 'flex h-10 w-full cursor-pointer items-center justify-center rounded-3xl border border-transparent bg-zinc-700/0 duration-150 hover:border-zinc-600/30 hover:bg-zinc-700/95 hover:shadow active:scale-95';
      const actions = [
        { action: member.is_muted ? 'unmute' : 'mute', icon: 'IC-clock', label: member.is_muted ? lang?.community_unmute : lang?.community_mute, tone: 'text-amber-300' },
        { action: 'kick', icon: 'IC-exit', label: lang?.community_kick, tone: 'text-red-300' },
        { action: 'ban', icon: 'IC-lock', label: lang?.community_ban, tone: 'text-red-400' },
      ] as const;
      items.push(
        <div key="moderation" className="grid w-full grid-cols-3 gap-1.5">
          {actions.map((item) => (
            <button key={item.action} type="button" aria-label={item.label} data-tip={item.label} onClick={() => startModeration(item.action, member.id)} className={`${tile} ${item.tone}`}>
              <Icon name={item.icon} className="inline h-6 w-6 fill-current" />
            </button>
          ))}
        </div>,
      );
    }
    return items;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-0 z-[30] -mx-3 -mb-6 bg-gradient-to-b from-zinc-900 via-zinc-900/90 to-transparent px-3 pb-6 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-16 before:bg-zinc-900">
        <div className="glass-panel [--glass-blur:8px] [--glass-sat:2] relative flex h-12 w-full items-center rounded-full border border-zinc-600/30 p-1 shadow">
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={lang?.search || 'Поиск...'}
            autoComplete="off"
            className="w-full bg-transparent pl-2 text-zinc-100 placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
          />
          <Icon name="IC-search" className="mr-2 h-6 w-6 shrink-0 fill-zinc-500" />
        </div>
      </div>
      {query.trim() && visibleMembers.length === 0 ? (
        <p className="py-3 text-center text-sm text-zinc-500">{lang?.search_not_found || 'Ничего не найдено'}</p>
      ) : null}
      {visibleMembers.map((member) => {
        const canManageTarget = canManageCommunityMember({
          actorIsOwner,
          actorPosition,
          targetIsOwner: member.is_owner,
          targetPosition: member.highest_role_position,
        });
        const displayRole = member.roles.find((role) => role.system_key !== 'member') ?? null;
        const hasActions = canManageTarget && (canManageMembers || canManageRoles);
        const displayName = [member.fname, member.lname].filter(Boolean).join(' ') || member.username;
        return (
          <div key={member.id} className={rowClass}>
            <AppImage
              src={normalizeAvatarUrl(member.img)}
              width={40}
              height={40}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full border border-zinc-600/30 object-cover shadow"
            />
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <p className="min-w-0 truncate font-semibold text-zinc-100">{displayName}</p>
              <AnimatePresence initial={false}>
                {member.is_owner ? (
                  <motion.span key="owner" {...PILL_MOTION} className="inline-flex shrink-0 rounded-3xl border border-purple-400/30 bg-purple-500/20 px-2 py-1 text-xs text-purple-300">{lang?.community_owner}</motion.span>
                ) : displayRole ? (
                  <motion.span key={displayRole.id} {...PILL_MOTION} className="inline-flex shrink-0 whitespace-nowrap rounded-3xl border px-2 py-1 text-xs" style={communityRoleBadgeStyle(displayRole.color)}>{communityRoleLabel(displayRole, lang)}</motion.span>
                ) : null}
              </AnimatePresence>
            </div>
            {hasActions ? (
              <Dropdown
                open={openActionsFor === member.id}
                onOpenChange={(isOpen) => { setOpenActionsFor(isOpen ? member.id : null); setRolesMenuFor(null); }}
                closeOnChildClick={false}
                triggerSize="sm"
                triggerIcon="IC-more"
                triggerAriaLabel={lang?.community_member_actions || ''}
                triggerClassName="h-10 w-10 shrink-0 hover:bg-zinc-700/80"
                position="bottom"
                align="end"
                width="auto"
                menuClassName="z-[70] max-w-[calc(100vw-3rem)] bg-zinc-900/95 p-1.5"
              >
                <SwapSize swapKey={rolesMenuFor === member.id ? 'roles' : 'main'} forward={rolesMenuFor === member.id}>
                  {menuItems(member)}
                </SwapSize>
              </Dropdown>
            ) : null}
          </div>
        );
      })}
      <ConfirmDeleteModal
        isOpen={pendingModeration !== null}
        onClose={() => setPendingModeration(null)}
        onConfirm={confirmModeration}
        title={pendingModeration?.action === 'ban'
          ? (lang?.community_ban || '')
          : (lang?.community_kick || '')}
        description={lang?.community_moderation_confirm || ''}
        confirmLabel={pendingModeration?.action === 'ban'
          ? lang?.community_ban
          : lang?.community_kick}
        cancelLabel={lang?.cancel}
      />
    </div>
  );
}
