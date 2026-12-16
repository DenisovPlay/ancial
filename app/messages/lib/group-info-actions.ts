export function linkedCommunityPath(handle: string | null | undefined): string | null {
  const link = handle?.trim();
  return link && link !== '.' && link !== '..' ? `/group/${encodeURIComponent(link)}` : null;
}

/** Расположение действий зависит от реальных прав, а не только от роли в беседе. */
export function groupInfoActions({
  canManageChannel,
  canManageInvites,
  canManageJoinRequests,
  isChatAdmin,
}: {
  canManageChannel: boolean;
  canManageInvites: boolean;
  canManageJoinRequests: boolean;
  isChatAdmin: boolean;
}) {
  const canOpenSettings = canManageChannel || canManageJoinRequests;
  const managementCount = Number(canManageChannel) + Number(canOpenSettings);
  const showInviteBelow = canManageInvites && (isChatAdmin || managementCount >= 2);
  // Звук доступен всем. Недостающие плитки занимают участники и выход.
  const mainActionCount = 1 + managementCount + Number(canManageInvites && !showInviteBelow);
  return {
    canOpenSettings,
    showInviteBelow,
    showLeaveTile: mainActionCount < 2,
    showMembersTile: mainActionCount < 3,
  };
}
