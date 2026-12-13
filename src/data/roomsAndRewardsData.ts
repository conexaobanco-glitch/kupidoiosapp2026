export type RoomCategory =
  | 'Todas'
  | 'Amor'
  | 'Música'
  | 'Futebol'
  | 'Viagens'
  | 'Humor'
  | 'Noite'
  | 'Social'
  | 'Eventos';

export interface PublicRoomSeed {
  id: string;
  name: string;
  description: string;
  category: Exclude<RoomCategory, 'Todas' | 'Eventos'>;
  emoji: string;
}

export const DEFAULT_CHAT_ROOMS: PublicRoomSeed[] = [
  {
    id: 'amor',
    name: 'Conversas sobre Amor',
    description: 'Relacionamentos, sentimentos e histórias do coração.',
    category: 'Amor',
    emoji: '❤️',
  },
  {
    id: 'musica',
    name: 'Amantes de Música',
    description: 'Música, playlists, concertos e artistas favoritos.',
    category: 'Música',
    emoji: '🎵',
  },
  {
    id: 'futebol',
    name: 'Futebol',
    description: 'Clubes, jogos ao vivo, golos e resenha desportiva.',
    category: 'Futebol',
    emoji: '⚽',
  },
  {
    id: 'viagens',
    name: 'Viagens',
    description: 'Lugares incríveis, praias, roteiros e experiências.',
    category: 'Viagens',
    emoji: '✈️',
  },
  {
    id: 'humor',
    name: 'Humor',
    description: 'Piadas, memes, histórias engraçadas e boa disposição.',
    category: 'Humor',
    emoji: '😂',
  },
  {
    id: 'noite',
    name: 'Conversas da Noite',
    description: 'Conversas livres para relaxar e partilhar ideias.',
    category: 'Noite',
    emoji: '🌙',
  },
  {
    id: 'conhecer',
    name: 'Conhecer Pessoas',
    description: 'Apresente-se, faça amizades e encontre sintonia.',
    category: 'Social',
    emoji: '💬',
  },
];

export const ROOM_CATEGORIES: RoomCategory[] = [
  'Todas',
  'Amor',
  'Música',
  'Futebol',
  'Viagens',
  'Humor',
  'Noite',
  'Social',
  'Eventos',
];

export type RoomReactionType = 'heart' | 'laugh' | 'fire' | 'clap';

export const ROOM_MESSAGE_REACTIONS: {
  type: RoomReactionType;
  emoji: string;
  label: string;
}[] = [
  { type: 'heart', emoji: '❤️', label: 'Adorei' },
  { type: 'laugh', emoji: '😂', label: 'Haha' },
  { type: 'fire', emoji: '🔥', label: 'Fogo' },
  { type: 'clap', emoji: '👏', label: 'Aplausos' },
];

export const QUICK_ROOM_EMOJIS = [
  '❤️',
  '😍',
  '😂',
  '🔥',
  '👏',
  '✨',
  '🎵',
  '⚽',
  '✈️',
  '🌙',
  '💬',
  '🥳',
  '😎',
  '🤝',
  '🌹',
  '☕',
] as const;

export type PointsActionType =
  | 'daily_checkin'
  | 'join_room'
  | 'moment_post'
  | 'tod_round'
  | 'quiz'
  | 'speed_date'
  | 'win_game'
  | 'host_event'
  | 'positive_reaction';

export const KUPIDO_POINT_RULES: {
  action: PointsActionType;
  label: string;
  points: number;
  icon: string;
  hint: string;
}[] = [
  {
    action: 'daily_checkin',
    label: 'Presença diária no Kupido',
    points: 5,
    icon: 'today',
    hint: 'Automaticamente ao abrir o app no dia',
  },
  {
    action: 'join_room',
    label: 'Participar numa sala',
    points: 5,
    icon: 'forum',
    hint: 'Uma vez por sala a cada dia',
  },
  {
    action: 'moment_post',
    label: 'Publicar nos Momentos',
    points: 8,
    icon: 'auto_awesome',
    hint: 'Partilhar foto, vídeo ou pensamento (1x/dia)',
  },
  {
    action: 'tod_round',
    label: 'Cumprir Verdade ou Consequência',
    points: 8,
    icon: 'casino',
    hint: 'Ao responder ou cumprir um desafio na mesa',
  },
  {
    action: 'quiz',
    label: 'Participar num quiz',
    points: 10,
    icon: 'quiz',
    hint: 'Sintonia Kupido ou Pergunta do dia',
  },
  {
    action: 'speed_date',
    label: 'Completar um Speed Dating',
    points: 10,
    icon: 'timer',
    hint: 'Conversar e decidir após os 2 minutos',
  },
  {
    action: 'win_game',
    label: 'Ganhar um match nos jogos',
    points: 20,
    icon: 'emoji_events',
    hint: 'Combinação no Sintonia ou Speed Dating',
  },
  {
    action: 'host_event',
    label: 'Organizar um evento',
    points: 30,
    icon: 'event_available',
    hint: 'Criar sala temática ao vivo',
  },
  {
    action: 'positive_reaction',
    label: 'Receber uma reação positiva',
    points: 2,
    icon: 'favorite',
    hint: 'Quando outras pessoas reagem ao que partilhas',
  },
];

export interface KupidoLevelDef {
  level: number;
  name: string;
  minPoints: number;
  unlockSummary: string;
}

export const KUPIDO_LEVELS: KupidoLevelDef[] = [
  {
    level: 1,
    name: 'Curioso',
    minPoints: 0,
    unlockSummary: '6 cores base, emblema inicial e título Novo por aqui',
  },
  {
    level: 2,
    name: 'Comunicador',
    minPoints: 20,
    unlockSummary: 'Quebra-gelos no Chat + cor Rosa Aurora + moldura Rosa Suave',
  },
  {
    level: 3,
    name: 'Conector',
    minPoints: 50,
    unlockSummary: 'Filtro Alta Sintonia (≥80%) + Capa Pôr do Sol + cor Turquesa Neon',
  },
  {
    level: 4,
    name: 'Carismático',
    minPoints: 95,
    unlockSummary: 'Recuperar último perfil rejeitado + Destaque nas Salas + Dourado Real',
  },
  {
    level: 5,
    name: 'Magnético',
    minPoints: 150,
    unlockSummary: 'Brilho nos Cartões + Capa Aurora Violeta + cor Meia-Noite',
  },
  {
    level: 6,
    name: 'Inspirador',
    minPoints: 225,
    unlockSummary: 'Selo VIP no Perfil + Capa Ouro Noturno + moldura Fogo Rubi',
  },
  {
    level: 7,
    name: 'Estrela Kupido',
    minPoints: 320,
    unlockSummary: 'Capa Obsidiana VIP + cor Obsidiana Neon + moldura Prisma Real',
  },
  {
    level: 8,
    name: 'Embaixador Kupido',
    minPoints: 450,
    unlockSummary: 'Ver quem curtiu você (antes do match) + Emblema Rei/Rainha + tudo liberado',
  },
];

export const REWIND_UNLOCK_LEVEL = 4;
export const REWIND_UNLOCK_POINTS =
  KUPIDO_LEVELS.find((l) => l.level === REWIND_UNLOCK_LEVEL)?.minPoints ?? 95;
export const MAX_KUPIDO_LEVEL = KUPIDO_LEVELS[KUPIDO_LEVELS.length - 1].level;
export const MAX_KUPIDO_POINTS = KUPIDO_LEVELS[KUPIDO_LEVELS.length - 1].minPoints;

export type UnlockableFeatureId =
  | 'chat_icebreakers'
  | 'high_compat_filter'
  | 'discover_rewind'
  | 'room_highlight'
  | 'card_glow'
  | 'vip_status_badge'
  | 'custom_banners'
  | 'see_admirers';

export interface UnlockableFeatureDef {
  id: UnlockableFeatureId;
  title: string;
  description: string;
  minLevel: number;
  icon: string;
  areaLabel: string;
}

export const UNLOCKABLE_FEATURES: UnlockableFeatureDef[] = [
  {
    id: 'chat_icebreakers',
    title: 'Quebra-gelos inteligentes no Chat',
    description: 'Sugestões rápidas de 1 toque para iniciar conversa sem ficar sem assunto.',
    minLevel: 2,
    icon: 'auto_fix_high',
    areaLabel: 'Mensagens',
  },
  {
    id: 'high_compat_filter',
    title: 'Filtro Alta Sintonia (≥ 80%)',
    description: 'Mostra em Descobrir apenas perfis com elevada compatibilidade contigo.',
    minLevel: 3,
    icon: 'filter_alt',
    areaLabel: 'Descobrir',
  },
  {
    id: 'custom_banners',
    title: 'Capas personalizadas de Perfil',
    description: 'Gradientes exclusivos (Pôr do Sol, Aurora, Ouro e Obsidiana) no topo do teu perfil.',
    minLevel: 3,
    icon: 'palette',
    areaLabel: 'Perfil',
  },
  {
    id: 'discover_rewind',
    title: 'Recuperar perfil',
    description: 'Rejeitou alguém por engano? Recupere o último perfil passado diretamente em Descobrir.',
    minLevel: REWIND_UNLOCK_LEVEL,
    icon: 'replay',
    areaLabel: 'Descobrir',
  },
  {
    id: 'room_highlight',
    title: 'Destaque dourado nas Salas',
    description: 'Realça as tuas mensagens e presença nas Salas de Conversa públicas.',
    minLevel: 4,
    icon: 'auto_awesome',
    areaLabel: 'Salas',
  },
  {
    id: 'card_glow',
    title: 'Brilho premium nos cartões',
    description: 'Contorno luminoso na cor do teu tema em cartões de Descobrir e Perfil.',
    minLevel: 5,
    icon: 'flare',
    areaLabel: 'Visual',
  },
  {
    id: 'vip_status_badge',
    title: 'Selo VIP e estatuto exclusivo',
    description: 'Destaca o teu emblema e estatuto VIP ao lado do teu nome no Perfil.',
    minLevel: 6,
    icon: 'workspace_premium',
    areaLabel: 'Perfil',
  },
  {
    id: 'see_admirers',
    title: 'Ver quem curtiu você (sem match prévio)',
    description: 'Revela quem clicou no coração no teu perfil antes mesmo de dares match em Descobrir.',
    minLevel: 8,
    icon: 'visibility',
    areaLabel: 'Likes',
  },
];

export const CHAT_VIP_ICEBREAKERS: string[] = [
  'Se pudéssemos escolher o nosso primeiro encontro em 5 segundos: café, praia ou música ao vivo? ✨',
  'O que não pode faltar na tua sexta-feira perfeita? 😄',
  'Qual música está em loop na tua playlist esta semana? 🎵',
  'Fiquei curioso com o teu perfil! Qual é o teu melhor plano para este fim de semana? ☕',
];

export interface BadgeRewardDef {
  id: string;
  label: string;
  emoji: string;
  minLevel: number;
}

export const REWARD_BADGES: BadgeRewardDef[] = [
  { id: 'curioso', label: 'Curioso', emoji: '✨', minLevel: 1 },
  { id: 'energia', label: 'Boa Energia', emoji: '⚡', minLevel: 2 },
  { id: 'conector', label: 'Conector', emoji: '🤝', minLevel: 3 },
  { id: 'carismatico', label: 'Carismático', emoji: '🌟', minLevel: 4 },
  { id: 'magnetico', label: 'Magnético', emoji: '🔥', minLevel: 5 },
  { id: 'diamante', label: 'Diamante', emoji: '💎', minLevel: 7 },
  { id: 'embaixador', label: 'Embaixador', emoji: '👑', minLevel: 8 },
];

export interface FrameRewardDef {
  id: 'none' | 'rose' | 'violet' | 'gold' | 'diamond' | 'ruby' | 'prism';
  label: string;
  minLevel: number;
  ringClass: string;
  previewHex: string;
}

export const REWARD_FRAMES: FrameRewardDef[] = [
  {
    id: 'none',
    label: 'Clássica',
    minLevel: 1,
    ringClass: 'ring-2 ring-black/[0.08] dark:ring-white/[0.14]',
    previewHex: '#9CA3AF',
  },
  {
    id: 'rose',
    label: 'Rosa Suave',
    minLevel: 2,
    ringClass: 'ring-[2.5px] ring-[#F43F5E] shadow-[0_0_0_2px_rgba(244,63,94,0.18)]',
    previewHex: '#F43F5E',
  },
  {
    id: 'violet',
    label: 'Violeta Estelar',
    minLevel: 3,
    ringClass: 'ring-[2.5px] ring-[#8B5CF6] shadow-[0_0_10px_rgba(139,92,246,0.35)]',
    previewHex: '#8B5CF6',
  },
  {
    id: 'gold',
    label: 'Ouro Solar',
    minLevel: 4,
    ringClass: 'ring-[2.5px] ring-[#F59E0B] shadow-[0_0_12px_rgba(245,158,11,0.38)]',
    previewHex: '#F59E0B',
  },
  {
    id: 'diamond',
    label: 'Diamante Neon',
    minLevel: 5,
    ringClass: 'ring-[2.5px] ring-[#06B6D4] shadow-[0_0_14px_rgba(6,182,212,0.45)]',
    previewHex: '#06B6D4',
  },
  {
    id: 'ruby',
    label: 'Fogo Rubi',
    minLevel: 6,
    ringClass: 'ring-[3px] ring-[#E11D48] shadow-[0_0_16px_rgba(225,29,72,0.5)]',
    previewHex: '#E11D48',
  },
  {
    id: 'prism',
    label: 'Prisma Real',
    minLevel: 7,
    ringClass: 'ring-[3px] ring-[#10B981] shadow-[0_0_18px_rgba(16,185,129,0.5)]',
    previewHex: '#10B981',
  },
];

export interface TitleRewardDef {
  id: string;
  label: string;
  minLevel: number;
}

export const REWARD_TITLES: TitleRewardDef[] = [
  { id: 'Novo por aqui', label: 'Novo por aqui', minLevel: 1 },
  { id: 'Boa Conversa', label: 'Boa Conversa', minLevel: 2 },
  { id: 'Alma Social', label: 'Alma Social', minLevel: 3 },
  { id: 'Presença Marcante', label: 'Presença Marcante', minLevel: 4 },
  { id: 'Íman de Sintonia', label: 'Íman de Sintonia', minLevel: 5 },
  { id: 'Estrela Kupido', label: 'Estrela Kupido', minLevel: 7 },
  { id: 'Lenda do Kupido', label: 'Lenda do Kupido', minLevel: 8 },
];

export function getLevelForPoints(points: number): {
  current: KupidoLevelDef;
  next: KupidoLevelDef | null;
  progressPct: number;
  pointsToNext: number;
} {
  let current = KUPIDO_LEVELS[0];
  for (const lvl of KUPIDO_LEVELS) {
    if (points >= lvl.minPoints) {
      current = lvl;
    }
  }
  const idx = KUPIDO_LEVELS.findIndex((l) => l.level === current.level);
  const next = idx >= 0 && idx < KUPIDO_LEVELS.length - 1 ? KUPIDO_LEVELS[idx + 1] : null;
  if (!next) {
    return { current, next: null, progressPct: 100, pointsToNext: 0 };
  }
  const span = Math.max(1, next.minPoints - current.minPoints);
  const gained = Math.max(0, points - current.minPoints);
  return {
    current,
    next,
    progressPct: Math.min(100, Math.round((gained / span) * 100)),
    pointsToNext: Math.max(0, next.minPoints - points),
  };
}

export function getFrameMeta(frameId?: string | null): FrameRewardDef {
  return REWARD_FRAMES.find((f) => f.id === frameId) || REWARD_FRAMES[0];
}

export function getBadgeMeta(badgeId?: string | null): BadgeRewardDef {
  return REWARD_BADGES.find((b) => b.id === badgeId) || REWARD_BADGES[0];
}
