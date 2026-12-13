import { supabase } from '../lib/supabase';
import { GenderOption } from '../types/kupido';
import { isUuid } from './kupidoService';

export type AdminMessageType =
  | 'suporte'
  | 'aviso'
  | 'alerta'
  | 'novidade'
  | 'promocao'
  | 'manutencao';

export type AdminAudience = 'all' | 'women' | 'men' | 'user';

export interface DbAdminBroadcastRow {
  id: string;
  title: string;
  content: string;
  message_type: AdminMessageType;
  audience: AdminAudience;
  target_user_id: string | null;
  recipient_count: number;
  sent_by_admin_id: string | null;
  sent_by_username: string;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface AdminBroadcastItem {
  id: string;
  title: string;
  content: string;
  messageType: AdminMessageType;
  audience: AdminAudience;
  targetUserId: string | null;
  sentByUsername: string;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  isRead: boolean;
  readAt: string | null;
}

export interface AdminMessageTypeMeta {
  label: string;
  shortLabel: string;
  icon: string;
  badgeClass: string;
  iconContainerClass: string;
  bannerGradientClass: string;
  priority: number;
}

export const ADMIN_MESSAGE_TYPE_META: Record<AdminMessageType, AdminMessageTypeMeta> = {
  alerta: {
    label: 'Alerta Importante',
    shortLabel: 'Alerta',
    icon: 'warning',
    badgeClass: 'bg-red-500/12 text-red-700 dark:bg-red-500/20 dark:text-red-300',
    iconContainerClass: 'bg-red-500/12 text-red-600 dark:bg-red-500/20 dark:text-red-300',
    bannerGradientClass: 'from-[#DC2626] to-[#B91C1C]',
    priority: 3,
  },
  suporte: {
    label: 'Suporte Kupido',
    shortLabel: 'Suporte',
    icon: 'support_agent',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
    iconContainerClass: 'bg-sky-500/12 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300',
    bannerGradientClass: 'from-[#0284C7] to-[#0369A1]',
    priority: 2,
  },
  aviso: {
    label: 'Aviso Oficial',
    shortLabel: 'Aviso',
    icon: 'campaign',
    badgeClass: 'bg-amber-500/14 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    iconContainerClass: 'bg-amber-500/14 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    bannerGradientClass: 'from-[#D97706] to-[#B45309]',
    priority: 1,
  },
  manutencao: {
    label: 'Manutenção',
    shortLabel: 'Manutenção',
    icon: 'build_circle',
    badgeClass: 'bg-slate-500/12 text-slate-700 dark:bg-slate-400/18 dark:text-slate-200',
    iconContainerClass: 'bg-slate-500/12 text-slate-700 dark:bg-slate-400/18 dark:text-slate-200',
    bannerGradientClass: 'from-[#334155] to-[#1E293B]',
    priority: 1,
  },
  novidade: {
    label: 'Novidade',
    shortLabel: 'Novidade',
    icon: 'auto_awesome',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
    iconContainerClass: 'bg-violet-500/12 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300',
    bannerGradientClass: 'from-[#7C3AED] to-[#6D28D9]',
    priority: 0,
  },
  promocao: {
    label: 'Promoção',
    shortLabel: 'Promoção',
    icon: 'local_offer',
    badgeClass: 'bg-rose-500/12 text-kupido-pink dark:bg-rose-500/20 dark:text-rose-300',
    iconContainerClass: 'bg-rose-500/12 text-kupido-pink dark:bg-rose-500/20 dark:text-rose-300',
    bannerGradientClass: 'from-[#E11D48] to-[#BE123C]',
    priority: 0,
  },
};

export const ADMIN_AUDIENCE_LABELS: Record<AdminAudience, string> = {
  all: 'Para todos os membros',
  women: 'Exclusivo para mulheres',
  men: 'Exclusivo para homens',
  user: 'Mensagem direta para ti',
};

const VALID_MESSAGE_TYPES = new Set<AdminMessageType>([
  'suporte',
  'aviso',
  'alerta',
  'novidade',
  'promocao',
  'manutencao',
]);

function normalizeMessageType(raw: unknown): AdminMessageType {
  if (typeof raw === 'string' && VALID_MESSAGE_TYPES.has(raw as AdminMessageType)) {
    return raw as AdminMessageType;
  }
  return 'aviso';
}

function getLocalReadsKey(userId: string): string {
  return `kupido_admin_reads_${userId}`;
}

function loadLocalReadsMap(userId: string): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(getLocalReadsKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalReadsMap(userId: string, map: Record<string, string>): void {
  try {
    window.localStorage.setItem(getLocalReadsKey(userId), JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function doesBroadcastApplyToUser(
  row: Pick<DbAdminBroadcastRow, 'audience' | 'target_user_id' | 'is_active' | 'expires_at'>,
  userId: string,
  userGender: GenderOption
): boolean {
  if (!row.is_active) return false;
  if (row.expires_at) {
    const expMs = new Date(row.expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      return false;
    }
  }

  switch (row.audience) {
    case 'all':
      return true;
    case 'women':
      return userGender === 'Feminino';
    case 'men':
      return userGender === 'Masculino';
    case 'user':
      return Boolean(row.target_user_id && row.target_user_id === userId);
    default:
      return false;
  }
}

export async function fetchAdminBroadcastsForUser(
  userId: string,
  userGender: GenderOption
): Promise<AdminBroadcastItem[]> {
  if (!isUuid(userId)) return [];

  const { data: broadcastsData, error: broadcastsError } = await supabase
    .from('admin_broadcasts')
    .select(
      'id, title, content, message_type, audience, target_user_id, recipient_count, sent_by_admin_id, sent_by_username, is_active, expires_at, created_at'
    )
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(60);

  if (broadcastsError || !broadcastsData) {
    return [];
  }

  const localReads = loadLocalReadsMap(userId);
  const remoteReads: Record<string, string> = {};

  const { data: readsData, error: readsError } = await supabase
    .from('admin_broadcast_reads')
    .select('broadcast_id, read_at')
    .eq('user_id', userId);

  if (!readsError && Array.isArray(readsData)) {
    for (const r of readsData as { broadcast_id: string; read_at: string }[]) {
      if (r.broadcast_id) {
        remoteReads[r.broadcast_id] = r.read_at || new Date().toISOString();
      }
    }
  }

  const mergedReads = { ...localReads, ...remoteReads };

  return (broadcastsData as DbAdminBroadcastRow[])
    .filter((row) => doesBroadcastApplyToUser(row, userId, userGender))
    .map((row) => {
      const readAt = mergedReads[row.id] || null;
      return {
        id: row.id,
        title: row.title || 'Comunicado Kupido',
        content: row.content || '',
        messageType: normalizeMessageType(row.message_type),
        audience: row.audience,
        targetUserId: row.target_user_id,
        sentByUsername: row.sent_by_username || 'Equipa Kupido',
        isActive: row.is_active,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        isRead: Boolean(readAt),
        readAt,
      };
    });
}

export async function markAdminBroadcastRead(
  broadcastId: string,
  userId: string
): Promise<string> {
  const nowIso = new Date().toISOString();
  const localReads = loadLocalReadsMap(userId);
  localReads[broadcastId] = nowIso;
  saveLocalReadsMap(userId, localReads);

  if (!isUuid(userId) || !isUuid(broadcastId)) return nowIso;

  await supabase.from('admin_broadcast_reads').upsert(
    {
      broadcast_id: broadcastId,
      user_id: userId,
      read_at: nowIso,
    },
    { onConflict: 'broadcast_id,user_id' }
  );

  return nowIso;
}

export async function markAllAdminBroadcastsRead(
  broadcastIds: string[],
  userId: string
): Promise<string> {
  const nowIso = new Date().toISOString();
  if (broadcastIds.length === 0) return nowIso;

  const localReads = loadLocalReadsMap(userId);
  for (const id of broadcastIds) {
    localReads[id] = nowIso;
  }
  saveLocalReadsMap(userId, localReads);

  if (!isUuid(userId)) return nowIso;

  const validIds = broadcastIds.filter((id) => isUuid(id));
  if (validIds.length === 0) return nowIso;

  await supabase.from('admin_broadcast_reads').upsert(
    validIds.map((id) => ({
      broadcast_id: id,
      user_id: userId,
      read_at: nowIso,
    })),
    { onConflict: 'broadcast_id,user_id' }
  );

  return nowIso;
}

export function formatBroadcastTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isToday) {
    return `Hoje às ${timeStr}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return `Ontem às ${timeStr}`;
  }

  const dateStr = date.toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: 'short',
  });
  return `${dateStr} · ${timeStr}`;
}
