import { DiscoverProfile, RegistrationData } from '../types/kupido';
import { getZodiacSignFromDob } from '../data/zodiacGameData';

export interface CompatibilityPillar {
  id: 'interests' | 'lifestyle' | 'love_goals' | 'personality';
  label: string;
  percentage: number;
  detail: string;
  icon: string;
}

export interface CompatibilityBreakdown {
  total: number;
  pillars: CompatibilityPillar[];
  sharedInterests: string[];
}

export function computeCompatibilityBreakdown(
  user: RegistrationData,
  profile: DiscoverProfile
): CompatibilityBreakdown {
  const firstName = profile.name.split(' ')[0] || 'Membro';

  // 1. Interesses
  const userInterests = user.interests || [];
  const profileInterests = profile.interests || [];
  const sharedInterests = profileInterests.filter((i) => userInterests.includes(i));
  const minCount = Math.max(1, Math.min(userInterests.length || 1, profileInterests.length || 1));
  const interestRatio = sharedInterests.length / minCount;
  const interestsPct = Math.min(
    99,
    Math.max(72, Math.round(74 + Math.min(1, interestRatio) * 24))
  );
  const interestsDetail =
    sharedInterests.length > 0
      ? `Em comum: ${sharedInterests.slice(0, 3).join(', ')}${
          sharedInterests.length > 3 ? ` +${sharedInterests.length - 3}` : ''
        }`
      : 'Gostos complementares para descobrirem juntos';

  // 2. Estilo de vida (tabaco, bebida, filhos, idiomas)
  const sameSmokes = (user.smokes || 'Não') === (profile.smokes || 'Não');
  const sameDrinks = (user.drinks || 'Socialmente') === (profile.drinks || 'Socialmente');
  const sameChildren = (user.hasChildren || 'Não') === (profile.hasChildren || 'Não');
  const sharedLangs = (profile.languages || []).filter((l) =>
    (user.languages || ['Português']).includes(l)
  );
  const lifestylePoints =
    (sameSmokes ? 9 : 2) +
    (sameDrinks ? 8 : 3) +
    (sameChildren ? 7 : 3) +
    (sharedLangs.length > 0 ? 6 : 1);
  const lifestylePct = Math.min(98, Math.max(74, 68 + lifestylePoints));
  const lifestyleParts: string[] = [];
  if (sameSmokes && sameDrinks) {
    lifestyleParts.push('Hábitos sociais compatíveis');
  } else if (sameSmokes || sameDrinks) {
    lifestyleParts.push('Rotinas próximas');
  } else {
    lifestyleParts.push('Estilos distintos');
  }
  if (sharedLangs.length > 0) {
    lifestyleParts.push(`Idioma: ${sharedLangs[0]}`);
  }
  const lifestyleDetail = lifestyleParts.join(' · ');

  // 3. Objetivos amorosos
  const myGoal = user.lookingFor;
  const theirGoal = profile.lookingFor || 'Namoro sério';
  let loveGoalsPct = 78;
  if (myGoal === theirGoal) {
    loveGoalsPct = 98;
  } else if (
    (myGoal === 'Namoro sério' && theirGoal === 'Casamento') ||
    (myGoal === 'Casamento' && theirGoal === 'Namoro sério')
  ) {
    loveGoalsPct = 92;
  } else if (
    (myGoal === 'Amizade' && theirGoal === 'Conhecer pessoas novas') ||
    (myGoal === 'Conhecer pessoas novas' && theirGoal === 'Amizade')
  ) {
    loveGoalsPct = 91;
  } else if (
    (myGoal === 'Relacionamento casual' && theirGoal === 'Conhecer pessoas novas') ||
    (myGoal === 'Conhecer pessoas novas' && theirGoal === 'Relacionamento casual')
  ) {
    loveGoalsPct = 90;
  } else if (
    (myGoal === 'Namoro sério' && theirGoal === 'Conhecer pessoas novas') ||
    (myGoal === 'Conhecer pessoas novas' && theirGoal === 'Namoro sério')
  ) {
    loveGoalsPct = 86;
  }
  const loveGoalsDetail =
    myGoal === theirGoal
      ? `Ambos procuram ${theirGoal}`
      : `Tu: ${myGoal} · ${firstName}: ${theirGoal}`;

  // 4. Personalidade
  const myPersonality = user.personality || 'Equilibrado';
  const theirPersonality = profile.personality || 'Equilibrado';
  let personalityPct = 85;
  if (myPersonality === theirPersonality) {
    personalityPct = 95;
  } else if (myPersonality === 'Equilibrado' || theirPersonality === 'Equilibrado') {
    personalityPct = 90;
  }
  const mySign = getZodiacSignFromDob(user.dob);
  if (profile.age > 0 && mySign.element) {
    // Keep pure deterministic stability across renders based on city/name hash parity
    const hashBoost = ((profile.name.length + profile.city.length) % 3) === 0 ? 2 : 0;
    personalityPct = Math.min(97, personalityPct + hashBoost);
  }
  const personalityDetail = `Tu: ${myPersonality} · ${firstName}: ${theirPersonality}`;

  const total = Math.min(
    98,
    Math.max(
      76,
      Math.round(
        interestsPct * 0.28 +
          lifestylePct * 0.24 +
          loveGoalsPct * 0.28 +
          personalityPct * 0.2
      )
    )
  );

  return {
    total,
    sharedInterests,
    pillars: [
      {
        id: 'interests',
        label: 'Interesses',
        percentage: interestsPct,
        detail: interestsDetail,
        icon: 'interests',
      },
      {
        id: 'lifestyle',
        label: 'Estilo de vida',
        percentage: lifestylePct,
        detail: lifestyleDetail,
        icon: 'coffee',
      },
      {
        id: 'love_goals',
        label: 'Objetivos amorosos',
        percentage: loveGoalsPct,
        detail: loveGoalsDetail,
        icon: 'favorite',
      },
      {
        id: 'personality',
        label: 'Personalidade',
        percentage: personalityPct,
        detail: personalityDetail,
        icon: 'psychology',
      },
    ],
  };
}
