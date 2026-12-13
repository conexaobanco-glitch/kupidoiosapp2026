export type AppView = 'welcome' | 'login' | 'cadastro' | 'app';

export type GenderOption = 'Masculino' | 'Feminino' | 'Outro';
export type InterestedInOption = 'Homens' | 'Mulheres' | 'Ambos';
export type LookingForOption =
  | 'Namoro sério'
  | 'Relacionamento casual'
  | 'Amizade'
  | 'Conhecer pessoas novas'
  | 'Casamento';
export type PersonalityOption = 'Introvertido' | 'Extrovertido' | 'Equilibrado';
export type YesNoOption = 'Sim' | 'Não';
export type AlcoholOption = 'Socialmente' | 'Não';
export type VerifyChannel = 'SMS' | 'E-mail';

export interface RegistrationData {
  // Step 1
  fullName: string;
  displayName: string;
  dob: string;
  gender: GenderOption;
  country: string;
  city: string;
  phone: string;
  email: string;

  // Step 2
  profilePhoto: string | null;
  galleryPhotos: (string | null)[];
  bio: string;
  profession: string;
  education: string;
  languages: string[];

  // Step 3
  lookingFor: LookingForOption;
  interestedIn: InterestedInOption;
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;

  // Step 4
  interests: string[];
  personality: PersonalityOption;
  hasChildren: YesNoOption;
  smokes: YesNoOption;
  drinks: AlcoholOption;

  // Step 5
  password: string;
  passwordConfirm: string;
  verifyChannel: VerifyChannel;
  verificationCode: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  allowChatImages?: boolean;
}

export interface DiscoverProfile {
  id: string;
  name: string;
  age: number;
  gender: 'Homem' | 'Mulher';
  rawGender?: GenderOption;
  country?: string;
  city: string;
  distanceKm: number;
  profession: string;
  education: string;
  lookingFor: LookingForOption;
  interestedIn?: InterestedInOption;
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  personality: PersonalityOption;
  hasChildren?: YesNoOption;
  smokes?: YesNoOption;
  drinks?: AlcoholOption;
  bio: string;
  interests: string[];
  languages: string[];
  photoUrl: string | null;
  photos: string[];
  accentTone: string;
  likesUser: boolean;
  initialMessage: string;
  isRemote?: boolean;
  matchId?: string;
  lastSeenAt?: string | null;
  isOnline?: boolean;
  allowChatImages?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  timestamp: string;
  createdAtIso?: string;
  mediaUrl?: string | null;
  mediaExpiresAt?: string | null;
  mediaExpired?: boolean;
}

export const INITIAL_REGISTRATION_DATA: RegistrationData = {
  fullName: '',
  displayName: '',
  dob: '1999-05-14',
  gender: 'Feminino',
  country: 'MZ',
  city: '',
  phone: '',
  email: '',

  profilePhoto: null,
  galleryPhotos: [null, null, null, null, null],
  bio: '',
  profession: '',
  education: '',
  languages: ['Português'],

  lookingFor: 'Namoro sério',
  interestedIn: 'Homens',
  minAge: 22,
  maxAge: 35,
  maxDistanceKm: 30,

  interests: ['Música', 'Viagens'],
  personality: 'Equilibrado',
  hasChildren: 'Não',
  smokes: 'Não',
  drinks: 'Socialmente',

  password: '',
  passwordConfirm: '',
  verifyChannel: 'SMS',
  verificationCode: '',
  acceptTerms: false,
  acceptPrivacy: false,
  allowChatImages: false,
};

export const DEMO_USER_PROFILE: RegistrationData = {
  ...INITIAL_REGISTRATION_DATA,
  fullName: 'Ana Cláudia Mabote',
  displayName: 'Ana',
  dob: '1999-05-14',
  gender: 'Feminino',
  country: 'MZ',
  city: 'Maputo',
  phone: '+258 84 123 4567',
  email: 'ana@kupido.co.mz',
  bio: 'Gosto de finais de tarde junto à Marginal de Maputo, música ao vivo, arquitetura e descobrir novos cafés.',
  profession: 'Designer de Produto',
  education: 'mestrado',
  languages: ['Português', 'Inglês'],
  lookingFor: 'Namoro sério',
  interestedIn: 'Homens',
  minAge: 24,
  maxAge: 36,
  maxDistanceKm: 35,
  interests: ['Música', 'Viagens', 'Gastronomia', 'Cinema'],
  personality: 'Equilibrado',
  acceptTerms: true,
  acceptPrivacy: true,
  allowChatImages: false,
};

export function calculateAge(dobString: string): number {
  if (!dobString) return 0;
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return Math.max(0, age);
}
