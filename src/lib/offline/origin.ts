export const OFFLINE_LOGOUT_COOKIE = "galli_logout_pending";
export const OFFLINE_ORIGIN_FARM_HEADER = "X-Offline-Origin-Farm";
export const OFFLINE_ORIGIN_USER_HEADER = "X-Offline-Origin-User";

export const TAB_FARM_HEADER = "X-IwaGranja-Tab-Farm";
export const TAB_USER_HEADER = "X-IwaGranja-Tab-User";

export function matchesOfflineOrigin(
  origin: { farmId?: unknown; userId?: unknown },
  actor: { farmId: string; id: string } | null,
): boolean {
  return Boolean(actor?.id && actor.farmId && origin.userId === actor.id && origin.farmId === actor.farmId);
}
