export interface StatusMoodOption {
  id: string;
  label: string;
  emoji: string;
  toneClass: string;
}

export interface StatusAvailabilityOption {
  id: string;
  label: string;
  shortLabel: string;
  icon: string;
}

export type StatusReactionType = 'interest' | 'curiosity' | 'affection' | 'talk';

export interface StatusReactionMeta {
  id: StatusReactionType;
  label: string;
  emoji: string;
  icon: string;
}

export interface StatusChallengeItem {
  id: string;
  title: string;
  prompt: string;
  suggestedAvailability: string;
  suggestedMoodId: string;
  icon: string;
}

export const STATUS_MOODS: StatusMoodOption[] = [
  {
    id: 'feliz',
    label: 'Feliz',
    emoji: '😊',
    toneClass: 'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200',
  },
  {
    id: 'solitario',
    label: 'Solitário(a)',
    emoji: '🥺',
    toneClass: 'bg-indigo-500/12 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200',
  },
  {
    id: 'apaixonado',
    label: 'Apaixonado(a)',
    emoji: '❤️',
    toneClass: 'bg-rose-500/12 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200',
  },
  {
    id: 'pensativo',
    label: 'Pensativo(a)',
    emoji: '🤔',
    toneClass: 'bg-violet-500/12 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200',
  },
  {
    id: 'animado',
    label: 'Animado(a)',
    emoji: '🔥',
    toneClass: 'bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-200',
  },
  {
    id: 'tranquilo',
    label: 'Tranquilo(a)',
    emoji: '🌿',
    toneClass: 'bg-emerald-500/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
  },
  {
    id: 'romantico',
    label: 'Romântico(a)',
    emoji: '💘',
    toneClass: 'bg-pink-500/12 text-pink-800 dark:bg-pink-400/15 dark:text-pink-200',
  },
  {
    id: 'curioso',
    label: 'Curioso(a)',
    emoji: '👀',
    toneClass: 'bg-sky-500/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
  },
];

export const STATUS_AVAILABILITIES: StatusAvailabilityOption[] = [
  {
    id: 'conhecer',
    label: 'Quero conhecer alguém',
    shortLabel: 'Quer conhecer alguém',
    icon: 'person_add',
  },
  {
    id: 'conversar',
    label: 'Estou disponível para conversar',
    shortLabel: 'Disponível para conversar',
    icon: 'forum',
  },
  {
    id: 'serio',
    label: 'Procuro algo sério',
    shortLabel: 'Procura algo sério',
    icon: 'favorite',
  },
  {
    id: 'amizades',
    label: 'Quero fazer novas amizades',
    shortLabel: 'Novas amizades',
    icon: 'diversity_3',
  },
  {
    id: 'encontro',
    label: 'Aberto(a) a um encontro hoje',
    shortLabel: 'Aberto(a) a encontro hoje',
    icon: 'local_cafe',
  },
];

export const STATUS_REACTIONS: StatusReactionMeta[] = [
  { id: 'interest', label: 'Interesse', emoji: '💘', icon: 'favorite' },
  { id: 'curiosity', label: 'Curiosidade', emoji: '👀', icon: 'visibility' },
  { id: 'affection', label: 'Carinho', emoji: '🫶', icon: 'volunteer_activism' },
  { id: 'talk', label: 'Quero conversar', emoji: '💬', icon: 'chat_bubble' },
];

export const STATUS_CHALLENGES: StatusChallengeItem[] = [
  {
    id: 'deep_talk_prompt',
    title: 'Conversa que prende',
    prompt: 'Qual é o assunto sobre o qual consegues falar durante horas sem ver o tempo passar?',
    suggestedAvailability: 'Estou disponível para conversar',
    suggestedMoodId: 'pensativo',
    icon: 'psychology',
  },
  {
    id: 'voice_smile_prompt',
    title: 'Status de Voz em 15s',
    prompt: 'Grava um áudio curto (até 30s) a contar o que tornaria o teu dia ainda melhor hoje.',
    suggestedAvailability: 'Quero conhecer alguém',
    suggestedMoodId: 'animado',
    icon: 'mic',
  },
  {
    id: 'ideal_date_prompt',
    title: 'Encontro ideal',
    prompt: 'Se saíssemos hoje sem pressa, qual seria o plano perfeito para nós dois?',
    suggestedAvailability: 'Aberto(a) a um encontro hoje',
    suggestedMoodId: 'romantico',
    icon: 'local_cafe',
  },
  {
    id: 'real_connection_prompt',
    title: 'Intenção verdadeira',
    prompt: 'O que mais valorizas numa pessoa logo nos primeiros minutos de conversa?',
    suggestedAvailability: 'Procuro algo sério',
    suggestedMoodId: 'apaixonado',
    icon: 'favorite',
  },
  {
    id: 'friendship_vibe_prompt',
    title: 'Nova companhia',
    prompt: 'Procuro companhia leve para trocar ideias, música boa e boas risadas esta semana.',
    suggestedAvailability: 'Quero fazer novas amizades',
    suggestedMoodId: 'feliz',
    icon: 'music_note',
  },
];

export function getMoodById(moodId: string): StatusMoodOption {
  return STATUS_MOODS.find((m) => m.id === moodId) || STATUS_MOODS[0];
}

export function getDailyStatusChallenges(dateKey: string): StatusChallengeItem[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) % 997;
  }
  const rotated = [...STATUS_CHALLENGES];
  const offset = hash % rotated.length;
  return [...rotated.slice(offset), ...rotated.slice(0, offset)].slice(0, 3);
}

export function getReplySuggestionsForStatus(
  availability: string,
  moodId: string,
  content: string,
  hasVoice: boolean
): string[] {
  const lower = content.toLowerCase();

  if (lower.includes('profund') || lower.includes('assunto') || moodId === 'pensativo') {
    return [
      'Também gosto de conversas profundas. Qual é o assunto que mais gostas de discutir?',
      'Adorava trocar ideias contigo hoje. O que anda na tua cabeça?',
      'Partilho da mesma energia! Começamos por qual tema?',
    ];
  }

  if (hasVoice) {
    return [
      'Adorei ouvir a tua voz! Que energia boa transmitiste neste áudio.',
      'O teu Status de voz chamou-me logo a atenção. Podemos conversar?',
      'A tua voz dá mesmo vontade de saber mais sobre ti.',
    ];
  }

  if (availability.includes('sério') || moodId === 'apaixonado' || moodId === 'romantico') {
    return [
      'Também procuro algo verdadeiro e com calma. Posso conhecer-te melhor?',
      'Sinto a mesma sintonia no que procuras. Como tem sido a tua semana?',
      'Gostei muito da tua sinceridade. Vamos conversar um pouco?',
    ];
  }

  if (availability.includes('encontro')) {
    return [
      'Eu também alinhava num plano leve hoje! Café ou passeio?',
      'Timing perfeito! O que costumas fazer num bom fim de tarde?',
      'Gostei da espontaneidade. Conto-te já o meu plano favorito.',
    ];
  }

  if (availability.includes('amizade')) {
    return [
      'Novas amizades com boa conversa são sempre bem-vindas! Que música andas a ouvir?',
      'Bora conversar! Qual é o teu hobby favorito fora da rotina?',
      'Também quero conhecer pessoas leves para boas risadas.',
    ];
  }

  if (moodId === 'solitario') {
    return [
      'Se quiseres boa companhia para conversar agora, estou por aqui.',
      'Ninguém devia ficar sem uma boa conversa hoje. Como foi o teu dia?',
      'Mando-te boa energia daqui! Queres falar sobre o quê?',
    ];
  }

  return [
    'O teu Status chamou-me a atenção. Podemos iniciar uma conversa?',
    'Gostei do teu estado de espírito hoje! Como está a correr o teu dia?',
    'Temos tudo para ter uma boa conversa. Por onde começamos?',
  ];
}
