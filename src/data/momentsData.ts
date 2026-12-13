export type MomentKind = 'photo' | 'video' | 'thought' | 'question_answer';
export type MomentReactionType = 'heart' | 'fire' | 'laugh' | 'spark';
export type DailyChallengeId =
  | 'answer_daily_question'
  | 'post_media'
  | 'engage_moment'
  | 'discover_or_like';

export interface DailyQuestionItem {
  id: string;
  prompt: string;
  hint: string;
}

export const DAILY_QUESTIONS: DailyQuestionItem[] = [
  {
    id: 'encontro-perfeito',
    prompt: 'Qual é o teu encontro perfeito?',
    hint: 'Conta o lugar, o ambiente e o que tornaria esse momento inesquecível.',
  },
  {
    id: 'noite-ou-aventura',
    prompt: 'Preferes uma noite romântica ou uma aventura?',
    hint: 'Diz o que te faz sorrir mais num fim de semana a dois.',
  },
  {
    id: 'valor-relacao',
    prompt: 'O que mais valorizas numa relação?',
    hint: 'Sinceridade, humor, parceria ou pequenos gestos do dia a dia?',
  },
  {
    id: 'musica-juntos',
    prompt: 'Que música não pode faltar numa viagem a dois?',
    hint: 'Partilha aquele som que muda logo o clima.',
  },
  {
    id: 'pequeno-gesto',
    prompt: 'Qual pequeno gesto conquista logo a tua atenção?',
    hint: 'Às vezes um detalhe simples vale mais do que grandes planos.',
  },
  {
    id: 'domingo-ideal',
    prompt: 'Como seria o teu domingo ideal com alguém especial?',
    hint: 'Praia, café demorado, filme ou descobrir um canto novo da cidade?',
  },
  {
    id: 'primeira-impressao',
    prompt: 'O que te faz querer continuar uma conversa depois do primeiro olá?',
    hint: 'Curiosidade, boa energia ou assunto em comum?',
  },
  {
    id: 'lugar-especial',
    prompt: 'Que lugar da tua cidade recomendarias para um primeiro café?',
    hint: 'Ajuda outras pessoas a conhecerem os teus cantos favoritos.',
  },
  {
    id: 'surpresa-boa',
    prompt: 'Preferes surpresas planeadas ou ideias decididas na hora?',
    hint: 'Revela o teu ritmo para quebrar o gelo.',
  },
  {
    id: 'conversa-madrugada',
    prompt: 'Qual tema te faz perder a noção do tempo numa boa conversa?',
    hint: 'Viagens, sonhos, histórias engraçadas ou planos de vida?',
  },
];

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDailyQuestionForDate(date = new Date()): {
  dateKey: string;
  question: DailyQuestionItem;
} {
  const dateKey = getTodayDateKey(date);
  const daysSinceEpoch = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
  const idx = ((daysSinceEpoch % DAILY_QUESTIONS.length) + DAILY_QUESTIONS.length) % DAILY_QUESTIONS.length;
  return {
    dateKey,
    question: DAILY_QUESTIONS[idx],
  };
}

export interface ReactionMeta {
  type: MomentReactionType;
  label: string;
  emoji: string;
}

export const MOMENT_REACTIONS: ReactionMeta[] = [
  { type: 'heart', label: 'Adorei', emoji: '❤️' },
  { type: 'fire', label: 'Incrível', emoji: '🔥' },
  { type: 'laugh', label: 'Haha', emoji: '😂' },
  { type: 'spark', label: 'Inspira', emoji: '✨' },
];

export const MOMENT_MOODS = [
  'Momento',
  'Pensamento',
  'Café',
  'Música',
  'Pôr do sol',
] as const;

export interface DailyChallengeDef {
  id: DailyChallengeId;
  title: string;
  description: string;
  icon: string;
  actionLabel: string;
}

export const DAILY_CHALLENGES: DailyChallengeDef[] = [
  {
    id: 'answer_daily_question',
    title: 'Responder à pergunta do dia',
    description: 'Partilha a tua resposta no destaque de hoje.',
    icon: 'quiz',
    actionLabel: 'Responder',
  },
  {
    id: 'post_media',
    title: 'Publicar uma foto ou vídeo',
    description: 'Mostra um momento real do teu dia à comunidade.',
    icon: 'add_a_photo',
    actionLabel: 'Publicar',
  },
  {
    id: 'engage_moment',
    title: 'Reagir ou comentar um momento',
    description: 'Interage com a publicação de outra pessoa.',
    icon: 'forum',
    actionLabel: 'Ver feed',
  },
  {
    id: 'discover_or_like',
    title: 'Conhecer alguém novo',
    description: 'Visita um perfil através de um momento ou envia um like.',
    icon: 'person_add',
    actionLabel: 'Descobrir',
  },
];
