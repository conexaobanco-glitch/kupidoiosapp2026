export type FriendshipThemeId = 'ocean' | 'mint' | 'sunset' | 'lavender' | 'midnight';

export interface FriendshipChatTheme {
  id: FriendshipThemeId;
  label: string;
  previewCss: string;
  canvasClass: string;
  myBubbleClass: string;
  friendBubbleClass: string;
  accentBgClass: string;
  accentTextClass: string;
}

export const FRIENDSHIP_CHAT_THEMES: FriendshipChatTheme[] = [
  {
    id: 'ocean',
    label: 'Oceano',
    previewCss: 'linear-gradient(135deg, #0284C7 0%, #0D9488 100%)',
    canvasClass:
      'bg-gradient-to-b from-[#F0F9FF] via-[#F7FCFC] to-[#ECFEFF] dark:from-[#0E1A24] dark:via-[#111922] dark:to-[#0E1E20]',
    myBubbleClass:
      'bg-gradient-to-br from-[#0284C7] to-[#0D9488] text-white shadow-[0_3px_12px_rgba(2,132,199,0.22)]',
    friendBubbleClass:
      'bg-white dark:bg-[#1E2936] text-light-on-surface dark:text-dark-on-surface ring-1 ring-sky-500/12 dark:ring-white/[0.08]',
    accentBgClass: 'bg-[#0284C7]',
    accentTextClass: 'text-[#0284C7] dark:text-[#38BDF8]',
  },
  {
    id: 'mint',
    label: 'Menta Fresca',
    previewCss: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
    canvasClass:
      'bg-gradient-to-b from-[#ECFDF5] via-[#F4FBF8] to-[#F0FDF4] dark:from-[#0D1E19] dark:via-[#101C18] dark:to-[#0E1B14]',
    myBubbleClass:
      'bg-gradient-to-br from-[#059669] to-[#0D9488] text-white shadow-[0_3px_12px_rgba(5,150,105,0.22)]',
    friendBubbleClass:
      'bg-white dark:bg-[#1B2B24] text-light-on-surface dark:text-dark-on-surface ring-1 ring-emerald-500/12 dark:ring-white/[0.08]',
    accentBgClass: 'bg-[#059669]',
    accentTextClass: 'text-[#059669] dark:text-[#34D399]',
  },
  {
    id: 'sunset',
    label: 'Tarde Dourada',
    previewCss: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 100%)',
    canvasClass:
      'bg-gradient-to-b from-[#FFF7ED] via-[#FFFBEB] to-[#FEF3C7]/45 dark:from-[#221710] dark:via-[#1D1612] dark:to-[#1B140E]',
    myBubbleClass:
      'bg-gradient-to-br from-[#EA580C] to-[#D97706] text-white shadow-[0_3px_12px_rgba(234,88,12,0.22)]',
    friendBubbleClass:
      'bg-white dark:bg-[#2B2019] text-light-on-surface dark:text-dark-on-surface ring-1 ring-amber-500/15 dark:ring-white/[0.08]',
    accentBgClass: 'bg-[#EA580C]',
    accentTextClass: 'text-[#EA580C] dark:text-[#FB923C]',
  },
  {
    id: 'lavender',
    label: 'Lavanda Social',
    previewCss: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)',
    canvasClass:
      'bg-gradient-to-b from-[#EEF2FF] via-[#F5F3FF] to-[#FAF5FF] dark:from-[#161529] dark:via-[#181626] dark:to-[#1A1525]',
    myBubbleClass:
      'bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-white shadow-[0_3px_12px_rgba(79,70,229,0.22)]',
    friendBubbleClass:
      'bg-white dark:bg-[#232038] text-light-on-surface dark:text-dark-on-surface ring-1 ring-indigo-500/12 dark:ring-white/[0.08]',
    accentBgClass: 'bg-[#4F46E5]',
    accentTextClass: 'text-[#4F46E5] dark:text-[#818CF8]',
  },
  {
    id: 'midnight',
    label: 'Noite Urbana',
    previewCss: 'linear-gradient(135deg, #1E293B 0%, #0F766E 100%)',
    canvasClass:
      'bg-gradient-to-b from-[#F1F5F9] via-[#F8FAFC] to-[#E2E8F0]/60 dark:from-[#0B1120] dark:via-[#0F172A] dark:to-[#111827]',
    myBubbleClass:
      'bg-gradient-to-br from-[#0F766E] to-[#1E293B] text-white shadow-[0_3px_12px_rgba(15,118,110,0.25)]',
    friendBubbleClass:
      'bg-white dark:bg-[#1E293B] text-light-on-surface dark:text-dark-on-surface ring-1 ring-slate-500/15 dark:ring-white/[0.08]',
    accentBgClass: 'bg-[#0F766E]',
    accentTextClass: 'text-[#0F766E] dark:text-[#2DD4BF]',
  },
];

export const FRIENDSHIP_VIBES: string[] = [
  '☕ Café & Conversa',
  '🎵 Música & Shows',
  '⚽ Desporto & Ar Livre',
  '🎬 Cinema & Séries',
  '🎮 Jogos & Resenha',
  '✈️ Viagens & Passeios',
  '💡 Ideias & Networking',
];

export interface FriendActivityPreset {
  id: string;
  emoji: string;
  title: string;
  message: string;
}

export const FRIEND_ACTIVITY_INVITES: FriendActivityPreset[] = [
  {
    id: 'coffee',
    emoji: '☕',
    title: 'Tomar um café',
    message: 'Bora marcar um café tranquilo esta semana para conversar e trocar ideias?',
  },
  {
    id: 'walk',
    emoji: '🚶',
    title: 'Passeio na cidade',
    message: 'Que tal dar uma volta ou caminhada ao fim da tarde pela cidade?',
  },
  {
    id: 'cinema',
    emoji: '🎬',
    title: 'Cinema ou série',
    message: 'Tem algum filme ou série boa que devíamos ver ou comentar juntos?',
  },
  {
    id: 'music',
    emoji: '🎵',
    title: 'Música ao vivo',
    message: 'Alinhas num som ao vivo ou trocar playlists novas?',
  },
  {
    id: 'sports',
    emoji: '⚽',
    title: 'Desporto',
    message: 'Bora combinar uma atividade física, corrida leve ou jogo?',
  },
  {
    id: 'gaming',
    emoji: '🎮',
    title: 'Jogar juntos',
    message: 'Vamos jogar alguma coisa online ou fazer um desafio amigável hoje?',
  },
];

export const FRIEND_ICEBREAKERS: string[] = [
  'Qual é o melhor sítio na tua cidade para passar uma tarde tranquila com amigos?',
  'Se tivesses de recomendar 1 filme ou série que toda a gente devia ver, qual seria?',
  'Qual hobby começaste recentemente ou tens muita vontade de aprender?',
  'Música alta no carro ou silêncio com café numa esplanada?',
  'Qual foi a experiência ou viagem mais divertida que já fizeste até hoje?',
  'O que nunca falta no teu fim de semana ideal de amizade?',
];

export function getFriendshipTheme(themeId?: string | null): FriendshipChatTheme {
  return FRIENDSHIP_CHAT_THEMES.find((t) => t.id === themeId) || FRIENDSHIP_CHAT_THEMES[0];
}
