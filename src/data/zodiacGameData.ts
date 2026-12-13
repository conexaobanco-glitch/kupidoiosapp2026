export type ZodiacSignId =
  | 'aries'
  | 'taurus'
  | 'gemini'
  | 'cancer'
  | 'leo'
  | 'virgo'
  | 'libra'
  | 'scorpio'
  | 'sagittarius'
  | 'capricorn'
  | 'aquarius'
  | 'pisces';

export type ZodiacElement = 'Fogo' | 'Terra' | 'Ar' | 'Água';
export type ZodiacModality = 'Cardeal' | 'Fixo' | 'Mutável';

export interface ZodiacSignDef {
  id: ZodiacSignId;
  name: string;
  symbol: string;
  element: ZodiacElement;
  modality: ZodiacModality;
  dateRange: string;
  headline: string;
  traits: string[];
  compatibleWith: ZodiacSignId[];
  loveSynergy: string;
}

export const ZODIAC_SIGNS: ZodiacSignDef[] = [
  {
    id: 'aries',
    name: 'Carneiro (Áries)',
    symbol: '♈',
    element: 'Fogo',
    modality: 'Cardeal',
    dateRange: '21 mar – 19 abr',
    headline: 'Espírito impulsivo, apaixonado e cheio de iniciativa.',
    traits: ['Coragem', 'Espontaneidade', 'Energia direta'],
    compatibleWith: ['aries', 'leo', 'sagittarius', 'gemini', 'aquarius'],
    loveSynergy: 'Adoras quem acompanha o teu ritmo intenso e não tem medo de tomar iniciativa.',
  },
  {
    id: 'taurus',
    name: 'Touro',
    symbol: '♉',
    element: 'Terra',
    modality: 'Fixo',
    dateRange: '20 abr – 20 mai',
    headline: 'Sensual, leal e apaixonado pelos bons prazeres da vida.',
    traits: ['Estabilidade', 'Carinho físico', 'Lealdade'],
    compatibleWith: ['taurus', 'virgo', 'capricorn', 'cancer', 'pisces'],
    loveSynergy: 'Brilhas ao lado de pessoas tranquilas, autênticas e que valorizam conforto e presença.',
  },
  {
    id: 'gemini',
    name: 'Gémeos',
    symbol: '♊',
    element: 'Ar',
    modality: 'Mutável',
    dateRange: '21 mai – 20 jun',
    headline: 'Curioso, comunicativo e dono de uma mente rápida e leve.',
    traits: ['Bom humor', 'Conversa solta', 'Versatilidade'],
    compatibleWith: ['gemini', 'libra', 'aquarius', 'aries', 'leo'],
    loveSynergy: 'Apaixonas-te primeiro pela conversa, pelo riso fácil e por quem te surpreende.',
  },
  {
    id: 'cancer',
    name: 'Caranguejo (Câncer)',
    symbol: '♋',
    element: 'Água',
    modality: 'Cardeal',
    dateRange: '21 jun – 22 jul',
    headline: 'Protetor, intuitivo e guiado por sentimentos verdadeiros.',
    traits: ['Acolhimento', 'Intuição', 'Profundidade'],
    compatibleWith: ['cancer', 'scorpio', 'pisces', 'taurus', 'virgo'],
    loveSynergy: 'Procuras cumplicidade real, cuidado mútuo e conexões que aquecem o coração.',
  },
  {
    id: 'leo',
    name: 'Leão',
    symbol: '♌',
    element: 'Fogo',
    modality: 'Fixo',
    dateRange: '23 jul – 22 ago',
    headline: 'Magnético, generoso e naturalmente cativante.',
    traits: ['Carisma', 'Generosidade', 'Paixão'],
    compatibleWith: ['leo', 'aries', 'sagittarius', 'libra', 'gemini'],
    loveSynergy: 'Combinas com quem admira a tua luz, partilha entusiasmo e vive o romance sem reservas.',
  },
  {
    id: 'virgo',
    name: 'Virgem',
    symbol: '♍',
    element: 'Terra',
    modality: 'Mutável',
    dateRange: '23 ago – 22 set',
    headline: 'Atento aos detalhes, prático e cuidadoso com quem ama.',
    traits: ['Sinceridade', 'Cuidado nos detalhes', 'Inteligência'],
    compatibleWith: ['virgo', 'taurus', 'capricorn', 'cancer', 'scorpio'],
    loveSynergy: 'Valorizas atitudes consistentes, conversas honestas e gestos pensados com carinho.',
  },
  {
    id: 'libra',
    name: 'Balança (Libra)',
    symbol: '♎',
    element: 'Ar',
    modality: 'Cardeal',
    dateRange: '23 set – 22 out',
    headline: 'Romântico, diplomático e apaixonado por harmonia e beleza.',
    traits: ['Charme', 'Equilíbrio', 'Romantismo'],
    compatibleWith: ['libra', 'gemini', 'aquarius', 'leo', 'sagittarius'],
    loveSynergy: 'Encantas-te com boa educação, estética, cumplicidade e encontros bem pensados.',
  },
  {
    id: 'scorpio',
    name: 'Escorpião',
    symbol: '♏',
    element: 'Água',
    modality: 'Fixo',
    dateRange: '23 out – 21 nov',
    headline: 'Intenso, misterioso e totalmente dedicado quando confia.',
    traits: ['Intensidade', 'Magnetismo', 'Profundidade emocional'],
    compatibleWith: ['scorpio', 'cancer', 'pisces', 'virgo', 'capricorn'],
    loveSynergy: 'Buscas química forte, olhares que dizem tudo e zero superficialidade.',
  },
  {
    id: 'sagittarius',
    name: 'Sagitário',
    symbol: '♐',
    element: 'Fogo',
    modality: 'Mutável',
    dateRange: '22 nov – 21 dez',
    headline: 'Aventureiro, otimista e apaixonado por liberdade e descobertas.',
    traits: ['Aventura', 'Otimismo', 'Espírito livre'],
    compatibleWith: ['sagittarius', 'aries', 'leo', 'aquarius', 'libra'],
    loveSynergy: 'Combinas com quem topa planos de última hora, viagens e risadas sem fim.',
  },
  {
    id: 'capricorn',
    name: 'Capricórnio',
    symbol: '♑',
    element: 'Terra',
    modality: 'Cardeal',
    dateRange: '22 dez – 19 jan',
    headline: 'Determinado, confiável e com foco no que constrói a dois.',
    traits: ['Ambição', 'Confiança', 'Parceria sólida'],
    compatibleWith: ['capricorn', 'taurus', 'virgo', 'scorpio', 'pisces'],
    loveSynergy: 'Atrais quem respeita metas de vida, maturidade e lealdade silenciosa.',
  },
  {
    id: 'aquarius',
    name: 'Aquário',
    symbol: '♒',
    element: 'Ar',
    modality: 'Fixo',
    dateRange: '20 jan – 18 fev',
    headline: 'Original, independente e cheio de ideias fora da caixa.',
    traits: ['Autenticidade', 'Mente aberta', 'Amizade no amor'],
    compatibleWith: ['aquarius', 'gemini', 'libra', 'sagittarius', 'aries'],
    loveSynergy: 'Precisas de espaço para ser quem és e de alguém que seja primeiro teu melhor amigo.',
  },
  {
    id: 'pisces',
    name: 'Peixes',
    symbol: '♓',
    element: 'Água',
    modality: 'Mutável',
    dateRange: '19 fev – 20 mar',
    headline: 'Sonhador, empático e ligado por uma sensibilidade única.',
    traits: ['Empatia', 'Imaginação', 'Ternura'],
    compatibleWith: ['pisces', 'cancer', 'scorpio', 'taurus', 'capricorn'],
    loveSynergy: 'Conectas profundamente com almas gentis, criativas e cheias de afeto.',
  },
];

export const ZODIAC_SIGN_MAP: Record<ZodiacSignId, ZodiacSignDef> = Object.fromEntries(
  ZODIAC_SIGNS.map((s) => [s.id, s])
) as Record<ZodiacSignId, ZodiacSignDef>;

export function getZodiacSignFromDob(dob?: string | null): ZodiacSignDef {
  if (!dob) return ZODIAC_SIGN_MAP.taurus;
  const parts = dob.trim().split('-');
  if (parts.length < 3) return ZODIAC_SIGN_MAP.taurus;
  const month = Number(parts[1]);
  const day = Number(parts[2].slice(0, 2));
  if (!Number.isFinite(month) || !Number.isFinite(day)) return ZODIAC_SIGN_MAP.taurus;

  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return ZODIAC_SIGN_MAP.aries;
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return ZODIAC_SIGN_MAP.taurus;
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return ZODIAC_SIGN_MAP.gemini;
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return ZODIAC_SIGN_MAP.cancer;
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return ZODIAC_SIGN_MAP.leo;
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return ZODIAC_SIGN_MAP.virgo;
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return ZODIAC_SIGN_MAP.libra;
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return ZODIAC_SIGN_MAP.scorpio;
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return ZODIAC_SIGN_MAP.sagittarius;
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return ZODIAC_SIGN_MAP.capricorn;
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return ZODIAC_SIGN_MAP.aquarius;
  return ZODIAC_SIGN_MAP.pisces;
}

export interface ZodiacQuizOption {
  id: string;
  label: string;
  elements?: Partial<Record<ZodiacElement, number>>;
  modalities?: Partial<Record<ZodiacModality, number>>;
  signBoosts?: Partial<Record<ZodiacSignId, number>>;
}

export interface ZodiacQuizQuestion {
  id: string;
  category: string;
  prompt: string;
  options: ZodiacQuizOption[];
}

export const ZODIAC_QUIZ_QUESTIONS: ZodiacQuizQuestion[] = [
  {
    id: 'zq_reaction',
    category: 'Energia natural',
    prompt: 'Num grupo novo de pessoas, o que costuma acontecer primeiro contigo?',
    options: [
      {
        id: 'a',
        label: 'Quebro logo o gelo e puxo o ritmo da conversa',
        elements: { Fogo: 3 },
        modalities: { Cardeal: 2 },
        signBoosts: { aries: 2, leo: 1 },
      },
      {
        id: 'b',
        label: 'Observo o ambiente e falo com quem parece mais genuíno',
        elements: { Terra: 3 },
        modalities: { Fixo: 2 },
        signBoosts: { taurus: 1, virgo: 2 },
      },
      {
        id: 'c',
        label: 'Circulo, faço piadas e converso sobre mil assuntos',
        elements: { Ar: 3 },
        modalities: { Mutável: 2 },
        signBoosts: { gemini: 2, libra: 1 },
      },
      {
        id: 'd',
        label: 'Sinto logo a energia da sala e conecto num papo profundo',
        elements: { Água: 3 },
        modalities: { Fixo: 1, Cardeal: 1 },
        signBoosts: { scorpio: 2, cancer: 1 },
      },
    ],
  },
  {
    id: 'zq_decision',
    category: 'Tomada de decisão',
    prompt: 'Quando surge um convite de última hora para sair, como reages?',
    options: [
      {
        id: 'a',
        label: 'Aceito na hora — o melhor acontece sem guião!',
        elements: { Fogo: 2 },
        modalities: { Cardeal: 2, Mutável: 1 },
        signBoosts: { sagittarius: 2, aries: 2 },
      },
      {
        id: 'b',
        label: 'Depende do lugar, da comida e de quem vai comigo',
        elements: { Terra: 2 },
        modalities: { Fixo: 3 },
        signBoosts: { taurus: 3, capricorn: 1 },
      },
      {
        id: 'c',
        label: 'Pergunto os detalhes para perceber se o clima vai ser bom',
        elements: { Ar: 2 },
        modalities: { Cardeal: 2 },
        signBoosts: { libra: 2, aquarius: 1 },
      },
      {
        id: 'd',
        label: 'Sigo o meu pressentimento naquele momento',
        elements: { Água: 2 },
        modalities: { Mutável: 2 },
        signBoosts: { pisces: 3, cancer: 1 },
      },
    ],
  },
  {
    id: 'zq_love_style',
    category: 'Forma de amar',
    prompt: 'O que mais mostra que estás realmente interessado(a) em alguém?',
    options: [
      {
        id: 'a',
        label: 'Faço questão de demonstrar atenção, orgulho e presença forte',
        elements: { Fogo: 2 },
        modalities: { Fixo: 3 },
        signBoosts: { leo: 3, aries: 1 },
      },
      {
        id: 'b',
        label: 'Lembro-me de pequenos detalhes e ajudo no dia a dia',
        elements: { Terra: 3 },
        modalities: { Mutável: 2, Cardeal: 1 },
        signBoosts: { virgo: 3, capricorn: 2 },
      },
      {
        id: 'c',
        label: 'Mando ideias, músicas e não paro de trocar mensagens criativas',
        elements: { Ar: 3 },
        modalities: { Fixo: 2, Mutável: 1 },
        signBoosts: { aquarius: 2, gemini: 2 },
      },
      {
        id: 'd',
        label: 'Crio um espaço seguro, olho nos olhos e cuido do bem-estar',
        elements: { Água: 3 },
        modalities: { Cardeal: 2 },
        signBoosts: { cancer: 3, pisces: 2 },
      },
    ],
  },
  {
    id: 'zq_conflict',
    category: 'Temperamento',
    prompt: 'Quando algo te incomoda numa conversa ou relação, qual é a tua postura?',
    options: [
      {
        id: 'a',
        label: 'Digo logo o que sinto na hora para resolver rápido',
        elements: { Fogo: 2 },
        modalities: { Cardeal: 3 },
        signBoosts: { aries: 2, leo: 1 },
      },
      {
        id: 'b',
        label: 'Fico calado(a) primeiro, mas demoro a esquecer se for grave',
        elements: { Terra: 1, Água: 2 },
        modalities: { Fixo: 3 },
        signBoosts: { scorpio: 2, taurus: 2 },
      },
      {
        id: 'c',
        label: 'Tento conversar com calma para equilibrar os dois lados',
        elements: { Ar: 3 },
        modalities: { Cardeal: 2 },
        signBoosts: { libra: 3, gemini: 1 },
      },
      {
        id: 'd',
        label: 'Afasto-me um pouco para pensar e voltar com a cabeça fria',
        elements: { Ar: 1, Terra: 2 },
        modalities: { Mutável: 2, Fixo: 1 },
        signBoosts: { aquarius: 2, capricorn: 2 },
      },
    ],
  },
  {
    id: 'zq_weekend',
    category: 'Fim de semana ideal',
    prompt: 'Escolhe o cenário que mais combina contigo num sábado perfeito:',
    options: [
      {
        id: 'a',
        label: 'Viagem curta, estrada aberta ou descobrir um sítio novo',
        elements: { Fogo: 3 },
        modalities: { Mutável: 3 },
        signBoosts: { sagittarius: 3 },
      },
      {
        id: 'b',
        label: 'Jantar delicioso, boa música e zero pressa para ir embora',
        elements: { Terra: 3 },
        modalities: { Fixo: 2 },
        signBoosts: { taurus: 2, libra: 1 },
      },
      {
        id: 'c',
        label: 'Evento cultural, exposição ou conversa até tarde com amigos',
        elements: { Ar: 3 },
        modalities: { Fixo: 1, Mutável: 2 },
        signBoosts: { aquarius: 2, gemini: 2 },
      },
      {
        id: 'd',
        label: 'Praia ao pôr do sol ou noite tranquila a dois longe do barulho',
        elements: { Água: 3 },
        modalities: { Mutável: 2, Cardeal: 1 },
        signBoosts: { pisces: 2, cancer: 2 },
      },
    ],
  },
  {
    id: 'zq_secret_trait',
    category: 'Instinto oculto',
    prompt: 'O que as pessoas costumam notar em ti depois de te conhecerem melhor?',
    options: [
      {
        id: 'a',
        label: 'Sou muito mais ambicioso(a) e determinado(a) do que pareço',
        elements: { Terra: 3 },
        modalities: { Cardeal: 3 },
        signBoosts: { capricorn: 3, virgo: 1 },
      },
      {
        id: 'b',
        label: 'Sou extremamente leal e intenso(a) com quem entra no meu círculo',
        elements: { Água: 3 },
        modalities: { Fixo: 3 },
        signBoosts: { scorpio: 3, leo: 1 },
      },
      {
        id: 'c',
        label: 'Tenho um coração romântico e adoro gestos bonitos',
        elements: { Ar: 2, Fogo: 1 },
        modalities: { Cardeal: 2 },
        signBoosts: { libra: 2, leo: 2 },
      },
      {
        id: 'd',
        label: 'Consigo adaptar-me a qualquer situação sem perder a essência',
        elements: { Ar: 2, Água: 1 },
        modalities: { Mutável: 3 },
        signBoosts: { gemini: 2, pisces: 2, sagittarius: 1 },
      },
    ],
  },
  {
    id: 'zq_spark',
    category: 'Química no match',
    prompt: 'Qual qualidade conquista a tua atenção nos primeiros 5 minutos?',
    options: [
      {
        id: 'a',
        label: 'Confiança natural e sorriso que ilumina o ambiente',
        elements: { Fogo: 3 },
        modalities: { Fixo: 2, Cardeal: 1 },
        signBoosts: { leo: 2, aries: 2 },
      },
      {
        id: 'b',
        label: 'Inteligência afiada e papo que flui sem esforço',
        elements: { Ar: 3 },
        modalities: { Mutável: 2 },
        signBoosts: { gemini: 2, aquarius: 2 },
      },
      {
        id: 'c',
        label: 'Calma, elegância e consistência no que diz',
        elements: { Terra: 3 },
        modalities: { Fixo: 1, Cardeal: 2 },
        signBoosts: { capricorn: 2, taurus: 2, virgo: 2 },
      },
      {
        id: 'd',
        label: 'Olhar profundo, sensibilidade e mistério na medida certa',
        elements: { Água: 3 },
        modalities: { Fixo: 2, Mutável: 1 },
        signBoosts: { scorpio: 2, pisces: 2, cancer: 2 },
      },
    ],
  },
];

export interface ZodiacDeductionResult {
  guessedSign: ZodiacSignDef;
  confidencePct: number;
  runnerUpSign: ZodiacSignDef;
  elementBreakdown: Record<ZodiacElement, number>;
}

export function deduceZodiacSign(answers: Record<string, string>): ZodiacDeductionResult {
  const signScores: Record<ZodiacSignId, number> = {
    aries: 0,
    taurus: 0,
    gemini: 0,
    cancer: 0,
    leo: 0,
    virgo: 0,
    libra: 0,
    scorpio: 0,
    sagittarius: 0,
    capricorn: 0,
    aquarius: 0,
    pisces: 0,
  };

  const elementScores: Record<ZodiacElement, number> = {
    Fogo: 0,
    Terra: 0,
    Ar: 0,
    Água: 0,
  };

  const modalityScores: Record<ZodiacModality, number> = {
    Cardeal: 0,
    Fixo: 0,
    Mutável: 0,
  };

  for (const question of ZODIAC_QUIZ_QUESTIONS) {
    const pickedId = answers[question.id];
    const option = question.options.find((o) => o.id === pickedId);
    if (!option) continue;

    if (option.elements) {
      (Object.entries(option.elements) as [ZodiacElement, number][]).forEach(([el, pts]) => {
        elementScores[el] += pts;
      });
    }
    if (option.modalities) {
      (Object.entries(option.modalities) as [ZodiacModality, number][]).forEach(([mod, pts]) => {
        modalityScores[mod] += pts;
      });
    }
    if (option.signBoosts) {
      (Object.entries(option.signBoosts) as [ZodiacSignId, number][]).forEach(([signId, pts]) => {
        signScores[signId] += pts * 2.2;
      });
    }
  }

  // Combine element + modality + direct boosts for each of the 12 signs
  const ranked = ZODIAC_SIGNS.map((sign) => {
    const elScore = elementScores[sign.element] * 2.4;
    const modScore = modalityScores[sign.modality] * 1.9;
    const total = elScore + modScore + signScores[sign.id];
    return { sign, total };
  }).sort((a, b) => b.total - a.total);

  const top = ranked[0];
  const second = ranked[1];
  const gap = Math.max(1, top.total - second.total);
  const confidencePct = Math.min(97, Math.max(78, Math.round(80 + gap * 2.5)));

  return {
    guessedSign: top.sign,
    confidencePct,
    runnerUpSign: second.sign,
    elementBreakdown: elementScores,
  };
}

export function computeZodiacPairScore(
  mySign: ZodiacSignDef,
  partnerSign: ZodiacSignDef
): { percentage: number; matchReason: string; isSameSign: boolean } {
  if (mySign.id === partnerSign.id) {
    return {
      percentage: 95,
      matchReason: `Duplo ${mySign.name}: partilham o mesmo elemento (${mySign.element}), ritmo e instinto natural.`,
      isSameSign: true,
    };
  }

  const isDirectCompatible = mySign.compatibleWith.includes(partnerSign.id);
  const sameElement = mySign.element === partnerSign.element;
  if (sameElement) {
    return {
      percentage: 93,
      matchReason: `${mySign.name} e ${partnerSign.name} vibram no elemento ${mySign.element}, criando química imediata.`,
      isSameSign: false,
    };
  }

  if (isDirectCompatible) {
    return {
      percentage: 89,
      matchReason: `${mySign.element} (${mySign.name}) e ${partnerSign.element} (${partnerSign.name}) complementam-se com equilíbrio e atração.`,
      isSameSign: false,
    };
  }

  return {
    percentage: 74,
    matchReason: `Combinação curiosa entre ${mySign.name} e ${partnerSign.name}.`,
    isSameSign: false,
  };
}
