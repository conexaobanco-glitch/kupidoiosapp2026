import { DiscoverProfile, RegistrationData } from '../types/kupido';

export interface GameQuestionOption {
  id: string;
  label: string;
  hint: string;
  icon: string;
  closeTo: string[];
}

export interface GameQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: GameQuestionOption[];
}

export interface GameCompatibilityHighlight {
  questionId: string;
  topic: string;
  label: string;
  exactMatch: boolean;
}

export interface GameCompatibilityScore {
  percentage: number;
  exactMatchesCount: number;
  highlights: GameCompatibilityHighlight[];
}

export const GAME_MATCH_THRESHOLD = 65;

export const COMPAT_GAME_QUESTIONS: GameQuestion[] = [
  {
    id: 'weekend',
    topic: 'Domingo perfeito',
    prompt: 'Como seria o vosso domingo perfeito a dois?',
    options: [
      {
        id: 'praia',
        label: 'Praia e pôr do sol',
        hint: 'Brisa do mar e pés na areia',
        icon: 'beach_access',
        closeTo: ['aventura'],
      },
      {
        id: 'cafe',
        label: 'Café e conversa longa',
        hint: 'Mesa tranquila sem pressas',
        icon: 'local_cafe',
        closeTo: ['casa'],
      },
      {
        id: 'aventura',
        label: 'Estrada e passeio novo',
        hint: 'Descobrir um lugar diferente',
        icon: 'directions_car',
        closeTo: ['praia'],
      },
      {
        id: 'casa',
        label: 'Filme e jantar caseiro',
        hint: 'Conforto e boa companhia',
        icon: 'movie',
        closeTo: ['cafe'],
      },
    ],
  },
  {
    id: 'first_date',
    topic: 'Primeiro encontro',
    prompt: 'Qual cenário combina melhor para o primeiro encontro?',
    options: [
      {
        id: 'jantar',
        label: 'Jantar acolhedor',
        hint: 'Ambiente calmo e boa comida',
        icon: 'restaurant',
        closeTo: ['passeio'],
      },
      {
        id: 'passeio',
        label: 'Caminhada ao ar livre',
        hint: 'Marginal, jardim ou fim de tarde',
        icon: 'directions_walk',
        closeTo: ['jantar', 'surpresa'],
      },
      {
        id: 'musica',
        label: 'Música ao vivo',
        hint: 'Ritmo leve e ambiente animado',
        icon: 'music_note',
        closeTo: ['surpresa'],
      },
      {
        id: 'surpresa',
        label: 'Ideia espontânea',
        hint: 'Decidir juntos na hora',
        icon: 'bolt',
        closeTo: ['passeio', 'musica'],
      },
    ],
  },
  {
    id: 'rhythm',
    topic: 'Ritmo de vida',
    prompt: 'Qual é a tua energia durante a semana?',
    options: [
      {
        id: 'calmo',
        label: 'Calma e caseira',
        hint: 'Paz, rotina leve e descanso',
        icon: 'nights_stay',
        closeTo: ['equilibrado'],
      },
      {
        id: 'equilibrado',
        label: 'Equilibrada',
        hint: 'Momentos calmos e saídas sociais',
        icon: 'balance',
        closeTo: ['calmo', 'agitado'],
      },
      {
        id: 'agitado',
        label: 'Sempre em movimento',
        hint: 'Eventos, amigos e novidades',
        icon: 'flash_on',
        closeTo: ['equilibrado'],
      },
    ],
  },
  {
    id: 'love_language',
    topic: 'Linguagem de afeto',
    prompt: 'Que gesto mais te conquista numa relação?',
    options: [
      {
        id: 'tempo',
        label: 'Tempo de qualidade',
        hint: 'Atenção total quando estão juntos',
        icon: 'schedule',
        closeTo: ['presenca'],
      },
      {
        id: 'palavras',
        label: 'Palavras e mensagens',
        hint: 'Carinho, apoio e elogios sinceros',
        icon: 'chat_bubble',
        closeTo: ['tempo'],
      },
      {
        id: 'presenca',
        label: 'Proximidade e abraços',
        hint: 'Toque físico e cumplicidade',
        icon: 'volunteer_activism',
        closeTo: ['tempo'],
      },
      {
        id: 'atitude',
        label: 'Pequenas surpresas',
        hint: 'Ações que mostram cuidado real',
        icon: 'card_giftcard',
        closeTo: ['palavras'],
      },
    ],
  },
  {
    id: 'communication',
    topic: 'Comunicação',
    prompt: 'Como gostas de manter contacto no dia a dia?',
    options: [
      {
        id: 'rapido',
        label: 'Mensagens rápidas',
        hint: 'Responder sempre que dá durante o dia',
        icon: 'mark_chat_read',
        closeTo: ['audios'],
      },
      {
        id: 'audios',
        label: 'Áudios e chamadas',
        hint: 'Ouvir a voz e rir juntos',
        icon: 'mic',
        closeTo: ['rapido', 'presencial'],
      },
      {
        id: 'presencial',
        label: 'Conversa ao vivo',
        hint: 'Menos ecrã e mais encontros reais',
        icon: 'forum',
        closeTo: ['audios'],
      },
    ],
  },
  {
    id: 'music',
    topic: 'Sintonia musical',
    prompt: 'Que som não pode faltar numa viagem juntos?',
    options: [
      {
        id: 'kizomba',
        label: 'Kizomba e Marrabenta',
        hint: 'Ritmo quente e envolvente',
        icon: 'queue_music',
        closeTo: ['afrobeats', 'ecletico'],
      },
      {
        id: 'afrobeats',
        label: 'Afrobeats e Amapiano',
        hint: 'Energia contagiante e dança',
        icon: 'album',
        closeTo: ['kizomba', 'ecletico'],
      },
      {
        id: 'rnb',
        label: 'R&B e Soul',
        hint: 'Melodia suave para fim de tarde',
        icon: 'headphones',
        closeTo: ['ecletico', 'kizomba'],
      },
      {
        id: 'ecletico',
        label: 'Um pouco de tudo',
        hint: 'Depende do momento e da companhia',
        icon: 'shuffle',
        closeTo: ['kizomba', 'afrobeats', 'rnb'],
      },
    ],
  },
  {
    id: 'planning',
    topic: 'Planos vs improviso',
    prompt: 'Quando marcam algo especial, preferes:',
    options: [
      {
        id: 'planeado',
        label: 'Combinar com antecedência',
        hint: 'Tudo alinhado para aproveitar melhor',
        icon: 'event_available',
        closeTo: ['flexivel'],
      },
      {
        id: 'flexivel',
        label: 'Plano leve e aberto',
        hint: 'Uma ideia base com espaço para mudar',
        icon: 'explore',
        closeTo: ['planeado', 'espontaneo'],
      },
      {
        id: 'espontaneo',
        label: 'Decidir no momento',
        hint: 'Deixar a surpresa acontecer',
        icon: 'auto_awesome',
        closeTo: ['flexivel'],
      },
    ],
  },
];

export function computeGameCompatibility(
  myAnswers: Record<string, string>,
  partnerAnswers: Record<string, string>,
  myProfile: Pick<RegistrationData, 'interests' | 'lookingFor'>,
  partnerProfile: Pick<DiscoverProfile, 'interests' | 'lookingFor'>
): GameCompatibilityScore {
  let totalPoints = 0;
  let maxPoints = 0;
  let exactMatchesCount = 0;
  const highlights: GameCompatibilityHighlight[] = [];

  for (const q of COMPAT_GAME_QUESTIONS) {
    const mine = myAnswers[q.id];
    const theirs = partnerAnswers[q.id];
    if (!mine || !theirs) continue;

    maxPoints += 100;
    const myOption = q.options.find((opt) => opt.id === mine);
    const theirOption = q.options.find((opt) => opt.id === theirs);

    if (mine === theirs && myOption) {
      totalPoints += 100;
      exactMatchesCount += 1;
      highlights.push({
        questionId: q.id,
        topic: q.topic,
        label: myOption.label,
        exactMatch: true,
      });
    } else if (myOption && theirOption && myOption.closeTo.includes(theirs)) {
      totalPoints += 65;
      highlights.push({
        questionId: q.id,
        topic: q.topic,
        label: `${myOption.label} + ${theirOption.label}`,
        exactMatch: false,
      });
    } else {
      totalPoints += 22;
    }
  }

  if (maxPoints === 0) {
    return { percentage: 0, exactMatchesCount: 0, highlights: [] };
  }

  const baseRatio = (totalPoints / maxPoints) * 100;

  const sharedInterests = partnerProfile.interests.filter((item) =>
    myProfile.interests.includes(item)
  ).length;
  const interestBonus = Math.min(6, sharedInterests * 2);
  const goalBonus = partnerProfile.lookingFor === myProfile.lookingFor ? 4 : 0;

  const percentage = Math.max(
    18,
    Math.min(99, Math.round(baseRatio * 0.92 + interestBonus + goalBonus))
  );

  return {
    percentage,
    exactMatchesCount,
    highlights,
  };
}
