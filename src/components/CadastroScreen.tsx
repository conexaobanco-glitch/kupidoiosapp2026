import { ChangeEvent, useEffect, useState } from 'react';
import { MOZAMBIQUE_CITIES } from '../data/mockProfiles';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { translateSupabaseError, upsertMyProfile } from '../services/kupidoService';
import {
  AlcoholOption,
  GenderOption,
  InterestedInOption,
  LookingForOption,
  PersonalityOption,
  RegistrationData,
  YesNoOption,
  calculateAge,
} from '../types/kupido';
import { KupidoLogo } from './KupidoLogo';
import {
  clearPendingRegistrationPhotos,
  readAndCompressImageFile,
  savePendingRegistrationPhotos,
} from '../utils/imageCompression';

interface CadastroScreenProps {
  data: RegistrationData;
  onChange: (next: RegistrationData) => void;
  onBackToLogin: () => void;
  onCompleteRegistration: (finalData: RegistrationData, userId: string) => void;
  existingAuthUserId?: string | null;
}

const STEP_META = [
  {
    step: 1,
    label: 'Informações pessoais',
    title: 'Informações pessoais',
  },
  {
    step: 2,
    label: 'Perfil e fotos',
    title: 'Sobre o seu perfil',
  },
  {
    step: 3,
    label: 'Preferências',
    title: 'Preferências de relacionamento',
  },
  {
    step: 4,
    label: 'Personalidade',
    title: 'Sobre a sua personalidade',
  },
  {
    step: 5,
    label: 'Segurança',
    title: 'Segurança e acesso',
  },
] as const;

const INTEREST_OPTIONS: { label: string; icon: string }[] = [
  { label: 'Música', icon: 'music_note' },
  { label: 'Viagens', icon: 'flight' },
  { label: 'Desporto', icon: 'directions_run' },
  { label: 'Cinema', icon: 'movie' },
  { label: 'Tecnologia', icon: 'devices' },
  { label: 'Gastronomia', icon: 'restaurant' },
  { label: 'Leitura', icon: 'menu_book' },
  { label: 'Natureza', icon: 'forest' },
];

const LANGUAGE_OPTIONS = ['Português', 'Inglês', 'Espanhol', 'Francês'];

const LOOKING_FOR_OPTIONS: LookingForOption[] = [
  'Namoro sério',
  'Relacionamento casual',
  'Amizade',
  'Conhecer pessoas novas',
  'Casamento',
];

const GENDER_OPTIONS: GenderOption[] = ['Masculino', 'Feminino', 'Outro'];
const INTERESTED_IN_OPTIONS: InterestedInOption[] = ['Homens', 'Mulheres', 'Ambos'];
const PERSONALITY_OPTIONS: PersonalityOption[] = ['Introvertido', 'Extrovertido', 'Equilibrado'];

export function CadastroScreen({
  data,
  onChange,
  onBackToLogin,
  onCompleteRegistration,
  existingAuthUserId,
}: CadastroScreenProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [showPw, setShowPw] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingEmailConfirm, setPendingEmailConfirm] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const totalSteps = 5;
  const age = calculateAge(data.dob);

  useEffect(() => {
    if (!pendingEmailConfirm) return;
    if (redirectCountdown <= 0) {
      onBackToLogin();
      return;
    }
    const timer = window.setTimeout(() => setRedirectCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [pendingEmailConfirm, redirectCountdown, onBackToLogin]);

  const updateField = <K extends keyof RegistrationData>(key: K, value: RegistrationData[K]) => {
    setFeedback(null);
    onChange({ ...data, [key]: value });
  };

  const toggleMultiOption = (field: 'languages' | 'interests', item: string) => {
    const current = data[field];
    const next = current.includes(item)
      ? current.filter((x) => x !== item)
      : [...current, item];
    updateField(field, next);
  };

  const handleProfilePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readAndCompressImageFile(file);
      updateField('profilePhoto', compressed);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível processar a foto selecionada. Tente outra imagem.',
      });
    }
  };

  const handleGalleryPhotoUpload = async (slotIndex: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readAndCompressImageFile(file);
      const nextGallery = [...data.galleryPhotos];
      nextGallery[slotIndex] = compressed;
      updateField('galleryPhotos', nextGallery);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível processar a foto da galeria. Tente outra imagem.',
      });
    }
  };

  const goToStep = (step: number) => {
    if (pendingEmailConfirm) return;
    const clamped = Math.max(1, Math.min(totalSteps, step));
    setFeedback(null);
    setCurrentStep(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHeaderBack = () => {
    if (pendingEmailConfirm) {
      onBackToLogin();
      return;
    }
    if (currentStep > 1) {
      goToStep(currentStep - 1);
    } else {
      onBackToLogin();
    }
  };

  const saveProfileAndFinish = async (userId: string) => {
    const savedProfile = await upsertMyProfile(userId, data);
    await clearPendingRegistrationPhotos(data.email);
    setFeedback({
      type: 'success',
      text: 'Conta criada e guardada na base de dados com sucesso!',
    });
    onCompleteRegistration(savedProfile, userId);
  };

  const handleNextOrSubmit = async () => {
    if (currentStep < totalSteps) {
      if (currentStep === 1) {
        if (!data.fullName.trim() || !data.displayName.trim()) {
          setFeedback({
            type: 'error',
            text: 'Preencha o seu nome completo e o nome de apresentação para continuar.',
          });
          return;
        }
        if (age < 18) {
          setFeedback({
            type: 'error',
            text: 'É necessário ter pelo menos 18 anos para criar conta no Kupido.',
          });
          return;
        }
        if (!data.email.trim() || !data.email.includes('@')) {
          setFeedback({
            type: 'error',
            text: 'Introduza um e-mail válido para associar à sua conta.',
          });
          return;
        }
      }
      goToStep(currentStep + 1);
      return;
    }

    if (pendingEmailConfirm) {
      onBackToLogin();
      return;
    }

    // Validate required Step 1 fields in case user jumped directly to Step 5 via progress bar
    if (!data.fullName.trim() || !data.displayName.trim() || !data.email.includes('@')) {
      setFeedback({
        type: 'error',
        text: 'Complete o seu nome e e-mail na Etapa 1 antes de criar a conta.',
      });
      return;
    }

    // If user came from OAuth without a password requirement
    if (!existingAuthUserId) {
      if (data.password.length < 8) {
        setFeedback({
          type: 'error',
          text: 'A palavra-passe deve ter no mínimo 8 caracteres.',
        });
        return;
      }
      if (data.password !== data.passwordConfirm) {
        setFeedback({
          type: 'error',
          text: 'As palavras-passe não coincidem. Verifique e tente novamente.',
        });
        return;
      }
    }

    if (!data.acceptTerms || !data.acceptPrivacy) {
      setFeedback({
        type: 'error',
        text: 'Aceite os Termos e Condições e a Política de Privacidade para concluir.',
      });
      return;
    }

    if (!isSupabaseConfigured) {
      setFeedback({
        type: 'error',
        text: 'Configuração do Supabase em falta. Verifique as variáveis de ambiente.',
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    try {
      if (existingAuthUserId) {
        await saveProfileAndFinish(existingAuthUserId);
        return;
      }

      const normalizedEmail = data.email.trim().toLowerCase();
      const kupidoProfileMeta = {
        fullName: data.fullName.trim(),
        displayName: data.displayName.trim(),
        dob: data.dob,
        gender: data.gender,
        country: data.country,
        city: data.city.trim(),
        phone: data.phone.trim(),
        email: normalizedEmail,
        bio: data.bio.trim(),
        profession: data.profession.trim(),
        education: data.education,
        languages: data.languages,
        lookingFor: data.lookingFor,
        interestedIn: data.interestedIn,
        minAge: data.minAge,
        maxAge: data.maxAge,
        maxDistanceKm: data.maxDistanceKm,
        interests: data.interests,
        personality: data.personality,
        hasChildren: data.hasChildren,
        smokes: data.smokes,
        drinks: data.drinks,
        acceptTerms: data.acceptTerms,
        acceptPrivacy: data.acceptPrivacy,
      };

      // Persist compressed photos locally before signUp so they survive email confirmation across tabs
      await savePendingRegistrationPhotos(
        normalizedEmail,
        data.profilePhoto,
        data.galleryPhotos
      );

      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: data.password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: data.fullName.trim(),
            display_name: data.displayName.trim(),
            kupido_profile: kupidoProfileMeta,
          },
        },
      });

      if (signUpError) {
        setFeedback({
          type: 'error',
          text: translateSupabaseError(signUpError.message),
        });
        return;
      }

      if (signUpData.session && signUpData.user) {
        await saveProfileAndFinish(signUpData.user.id);
        return;
      }

      // Email confirmation is enabled on the Supabase project
      if (signUpData.user && !signUpData.session) {
        onChange({ ...data, password: '', passwordConfirm: '' });
        setPendingEmailConfirm(true);
        setRedirectCountdown(6);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao criar a sua conta.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const chipClass = (active: boolean) =>
    active
      ? 'bg-kupido-ink text-white shadow-xs'
      : 'bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container';

  const activeMeta = STEP_META[currentStep - 1];

  return (
    <div className="min-h-screen w-full bg-light-background text-light-on-surface lg:grid lg:grid-cols-12">
      {/* Desktop Left Progress & Live Profile Preview Rail */}
      <aside className="hidden lg:flex lg:col-span-5 bg-white border-r border-black/[0.06] p-10 xl:p-12 flex-col justify-between sticky top-0 h-screen">
        <div className="flex flex-col gap-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <KupidoLogo className="w-8 h-8 rounded-[10px]" />
              <span className="font-headline text-headline-md text-light-on-surface">Kupido</span>
            </div>
            <button
              type="button"
              onClick={onBackToLogin}
              className="font-label text-label-md text-kupido-pink hover:underline cursor-pointer"
            >
              Já tem conta? Entrar
            </button>
          </div>

          {/* 5-step vertical overview */}
          <nav aria-label="Etapas do cadastro" className="flex flex-col gap-2">
            {STEP_META.map((item) => {
              const isCurrent = item.step === currentStep;
              const isDone = item.step < currentStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => goToStep(item.step)}
                  className={`flex items-center gap-3.5 p-3 rounded-2xl text-left transition-colors duration-state-change cursor-pointer ${
                    isCurrent
                      ? 'bg-light-surface-container-low'
                      : 'hover:bg-light-surface-container-low/60'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-label-md tabular-nums shrink-0 ${
                      isCurrent
                        ? 'bg-kupido-ink text-white'
                        : isDone
                        ? 'bg-kupido-pink text-white'
                        : 'bg-light-surface-container text-light-on-surface-variant'
                    }`}
                  >
                    {isDone ? (
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        check
                      </span>
                    ) : (
                      item.step
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-label text-label-md text-light-on-surface truncate">
                      {item.label}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {item.step === 1 && (data.displayName || 'Nome e idade')}
                      {item.step === 2 && (data.profession || 'Fotos e biografia')}
                      {item.step === 3 && `${data.lookingFor} · ${data.maxDistanceKm} km`}
                      {item.step === 4 && `${data.interests.length} interesses selecionados`}
                      {item.step === 5 && 'Palavra-passe e termos'}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Live Profile Summary Card */}
        <div className="surface-card rounded-[24px] p-4 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-light-surface-container-low overflow-hidden flex items-center justify-center shrink-0">
              {data.profilePhoto ? (
                <img
                  src={data.profilePhoto}
                  alt="Pré-visualização do perfil"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="material-symbols-outlined text-[24px] text-kupido-pink" aria-hidden="true">
                  person
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="font-title text-title-md text-light-on-surface truncate">
                {data.displayName.trim() || 'O seu perfil'}, {age}
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant truncate">
                {data.city.trim() || 'Maputo'} · {data.lookingFor}
              </div>
            </div>
          </div>
          {data.bio.trim() && (
            <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
              {data.bio}
            </p>
          )}
        </div>
      </aside>

      {/* Mobile & Desktop Main Form Column */}
      <div className="min-h-screen lg:col-span-7 flex flex-col max-w-md mx-auto w-full bg-light-background">
        {/* Sticky Stepper Header */}
        <header className="sticky top-0 z-20 bg-light-background/85 backdrop-blur-xl border-b border-black/[0.06] px-4 pt-3.5 pb-3 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleHeaderBack}
              aria-label="Voltar"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white shadow-[0_1px_4px_rgba(20,18,24,0.06)] ring-1 ring-black/[0.05] text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>

            <div className="flex items-center gap-gutter-sm">
              <KupidoLogo className="w-7 h-7 rounded-sm" />
              <span className="font-title text-title-md text-light-on-surface">Kupido</span>
            </div>

            <span className="font-label text-label-md text-kupido-pink tabular-nums whitespace-nowrap">
              Etapa {currentStep} de {totalSteps}
            </span>
          </div>

          {/* 5-Step Progress Segments */}
          <nav aria-label="Progresso do cadastro" className="grid grid-cols-5 gap-1.5">
            {STEP_META.map((item) => {
              const active = item.step <= currentStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => goToStep(item.step)}
                  aria-label={`Etapa ${item.step}: ${item.label}`}
                  aria-current={item.step === currentStep ? 'step' : undefined}
                  className={`h-1.5 rounded-full transition-colors duration-step-transition cursor-pointer ${
                    active
                      ? 'bg-kupido-pink'
                      : 'bg-black/[0.08] hover:bg-black/[0.15]'
                  }`}
                />
              );
            })}
          </nav>
        </header>

        {/* Main Form Area */}
        <main className="flex-1 px-page-margin py-6 pb-28">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleNextOrSubmit();
            }}
            noValidate
          >
            {/* ==================== ETAPA 1: INFORMAÇÕES PESSOAIS ==================== */}
            {currentStep === 1 && (
              <section className="flex flex-col gap-gutter-lg">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
                  {activeMeta.title}
                </h1>

                <div className="surface-card rounded-[24px] p-gutter-lg flex flex-col gap-gutter-lg">
                  <label className="flex flex-col gap-gutter-xs w-full">
                    <span className="font-label text-label-md text-light-on-surface">
                      Nome completo
                    </span>
                    <input
                      type="text"
                      value={data.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder="Ex.: Ana Cláudia Mabote"
                      className="w-full rounded-xl bg-light-surface-container-low px-gutter-lg py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs w-full">
                    <span className="font-label text-label-md text-light-on-surface">
                      Nome de exibição
                    </span>
                    <input
                      type="text"
                      value={data.displayName}
                      onChange={(e) => updateField('displayName', e.target.value)}
                      placeholder="Ex.: Ana"
                      className="w-full rounded-xl bg-light-surface-container-low px-gutter-lg py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                    />
                  </label>

                  {/* Data de nascimento + Idade calculada automaticamente */}
                  <div className="grid grid-cols-3 gap-gutter-md items-end">
                    <label className="col-span-2 flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">
                        Data de nascimento
                      </span>
                      <input
                        type="date"
                        value={data.dob}
                        onChange={(e) => updateField('dob', e.target.value)}
                        className="w-full rounded-xl bg-light-surface-container-low px-gutter-md py-3 font-body text-body-md text-light-on-surface focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                      />
                    </label>

                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Idade
                      </span>
                      <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-3 text-center">
                        <span className="font-mono text-mono-md text-light-primary tabular-nums whitespace-nowrap">
                          {age} anos
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Sexo */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">Sexo</span>
                    <div className="grid grid-cols-3 gap-gutter-sm">
                      {GENDER_OPTIONS.map((option) => {
                        const active = data.gender === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateField('gender', option)}
                            className={`py-2.5 px-3 min-h-[44px] rounded-full border font-label text-label-md text-center transition-colors duration-state-change cursor-pointer ${chipClass(
                              active
                            )}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* País e Cidade */}
                  <div className="grid grid-cols-2 gap-gutter-md">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">País</span>
                      <select
                        value={data.country}
                        onChange={(e) => updateField('country', e.target.value)}
                        className="w-full rounded-xl bg-light-surface-container-low px-gutter-md py-3 font-body text-body-md text-light-on-surface focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                      >
                        <option value="MZ">Moçambique</option>
                        <option value="AO">Angola</option>
                        <option value="CV">Cabo Verde</option>
                        <option value="PT">Portugal</option>
                        <option value="BR">Brasil</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">Cidade</span>
                      <input
                        type="text"
                        list="mz-cities"
                        value={data.city}
                        onChange={(e) => updateField('city', e.target.value)}
                        placeholder={data.country === 'MZ' ? 'Ex.: Maputo' : 'Ex.: Cidade'}
                        className="w-full rounded-xl bg-light-surface-container-low px-gutter-md py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                      />
                      {data.country === 'MZ' && (
                        <datalist id="mz-cities">
                          {MOZAMBIQUE_CITIES.map((city) => (
                            <option key={city} value={city} />
                          ))}
                        </datalist>
                      )}
                    </label>
                  </div>

                  {/* Número de telefone */}
                  <label className="flex flex-col gap-gutter-xs w-full">
                    <span className="font-label text-label-md text-light-on-surface">
                      Número de telefone
                    </span>
                    <div className="relative flex items-center">
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-[20px] text-light-outline absolute left-3.5 pointer-events-none"
                      >
                        call
                      </span>
                      <input
                        type="tel"
                        inputMode="tel"
                        value={data.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                        placeholder={
                          data.country === 'MZ'
                            ? '+258 84 123 4567'
                            : data.country === 'PT'
                            ? '+351 912 345 678'
                            : '+258 84 123 4567'
                        }
                        className="w-full rounded-xl bg-light-surface-container-low pl-11 pr-gutter-lg py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                      />
                    </div>
                    {data.country === 'MZ' && (
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Formato moçambicano: +258 82 / 84 / 85 / 86 / 87
                      </span>
                    )}
                  </label>

                  {/* E-mail */}
                  <label className="flex flex-col gap-gutter-xs w-full">
                    <span className="font-label text-label-md text-light-on-surface">E-mail</span>
                    <div className="relative flex items-center">
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-[20px] text-light-outline absolute left-3.5 pointer-events-none"
                      >
                        mail
                      </span>
                      <input
                        type="email"
                        inputMode="email"
                        value={data.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        placeholder="ana@kupido.co.mz"
                        className="w-full rounded-xl bg-light-surface-container-low pl-11 pr-gutter-lg py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                      />
                    </div>
                  </label>
                </div>
              </section>
            )}

            {/* ==================== ETAPA 2: INFORMAÇÕES SOBRE O PERFIL ==================== */}
            {currentStep === 2 && (
              <section className="flex flex-col gap-gutter-lg">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
                  {activeMeta.title}
                </h1>

                <div className="surface-card rounded-[24px] p-gutter-lg flex flex-col gap-gutter-lg">
                  {/* Foto de perfil */}
                  <div className="flex items-center gap-gutter-lg">
                    <div className="relative w-20 h-20 shrink-0">
                      <label className="relative w-20 h-20 rounded-xl border-2 border-dashed border-light-primary bg-light-surface-container-low flex flex-col items-center justify-center cursor-pointer hover:bg-light-surface-container transition-colors duration-state-change overflow-hidden">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleProfilePhotoUpload}
                          className="sr-only"
                        />
                        {data.profilePhoto ? (
                          <img
                            src={data.profilePhoto}
                            alt="Foto de perfil selecionada"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span
                            className="material-symbols-outlined text-[26px] text-light-primary"
                            aria-hidden="true"
                          >
                            add_a_photo
                          </span>
                        )}
                      </label>
                      {data.profilePhoto && (
                        <button
                          type="button"
                          onClick={() => updateField('profilePhoto', null)}
                          aria-label="Remover foto de perfil"
                          className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-light-on-surface text-light-on-primary flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      )}
                    </div>
                    <span className="font-title text-title-md text-light-on-surface">
                      Foto de perfil
                    </span>
                  </div>

                  {/* Outras fotos (máximo 5) */}
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-light-on-surface">
                        Outras fotos
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Máximo 5 fotos
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-gutter-sm">
                      {data.galleryPhotos.map((photo, idx) => (
                        <div key={idx} className="relative aspect-square">
                          <label className="w-full h-full rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low flex items-center justify-center cursor-pointer hover:border-light-primary transition-colors duration-state-change overflow-hidden">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleGalleryPhotoUpload(idx, e)}
                              className="sr-only"
                            />
                            {photo ? (
                              <img
                                src={photo}
                                alt={`Foto adicional ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span
                                className="material-symbols-outlined text-[20px] text-light-outline"
                                aria-hidden="true"
                              >
                                add
                              </span>
                            )}
                          </label>
                          {photo && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...data.galleryPhotos];
                                next[idx] = null;
                                updateField('galleryPhotos', next);
                              }}
                              aria-label={`Remover foto ${idx + 1}`}
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-light-on-surface text-light-on-primary flex items-center justify-center cursor-pointer"
                            >
                              <span
                                className="material-symbols-outlined text-[12px]"
                                aria-hidden="true"
                              >
                                close
                              </span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Biografia */}
                  <label className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-light-on-surface">
                        Biografia
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {data.bio.length}/300
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={300}
                      value={data.bio}
                      onChange={(e) => updateField('bio', e.target.value)}
                      placeholder="Fale um pouco sobre si, o que gosta de fazer no tempo livre..."
                      className="w-full rounded-xl bg-light-surface-container-low px-gutter-lg py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none resize-none"
                    />
                  </label>

                  {/* Profissão */}
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">
                      Profissão
                    </span>
                    <input
                      type="text"
                      value={data.profession}
                      onChange={(e) => updateField('profession', e.target.value)}
                      placeholder="Ex.: Designer de Produto"
                      className="w-full rounded-xl bg-light-surface-container-low px-gutter-lg py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                    />
                  </label>

                  {/* Escolaridade */}
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">
                      Escolaridade
                    </span>
                    <select
                      value={data.education}
                      onChange={(e) => updateField('education', e.target.value)}
                      className="w-full rounded-xl bg-light-surface-container-low px-gutter-md py-3 font-body text-body-md text-light-on-surface focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                    >
                      <option value="">Selecione a sua escolaridade</option>
                      <option value="secundario">Ensino Secundário / Médio</option>
                      <option value="tecnico">Curso Técnico / Profissional</option>
                      <option value="licenciatura">Licenciatura / Graduação</option>
                      <option value="mestrado">Mestrado</option>
                      <option value="doutoramento">Doutoramento</option>
                    </select>
                  </label>

                  {/* Idiomas que fala */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Idiomas que fala
                    </span>
                    <div className="flex flex-wrap gap-gutter-sm">
                      {LANGUAGE_OPTIONS.map((lang) => {
                        const active = data.languages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleMultiOption('languages', lang)}
                            className={`px-gutter-md py-2 min-h-[40px] rounded-full border font-label text-label-md transition-colors duration-state-change cursor-pointer ${chipClass(
                              active
                            )}`}
                          >
                            {lang}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== ETAPA 3: PREFERÊNCIAS DE RELACIONAMENTO ==================== */}
            {currentStep === 3 && (
              <section className="flex flex-col gap-gutter-lg">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
                  {activeMeta.title}
                </h1>

                <div className="surface-card rounded-[24px] p-gutter-lg flex flex-col gap-gutter-xl">
                  {/* O que procura? */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      O que procura?
                    </span>
                    <div className="flex flex-wrap gap-gutter-sm">
                      {LOOKING_FOR_OPTIONS.map((option) => {
                        const active = data.lookingFor === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateField('lookingFor', option)}
                            className={`px-gutter-lg py-2 min-h-[40px] rounded-full border font-label text-label-md transition-colors duration-state-change cursor-pointer ${chipClass(
                              active
                            )}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quem deseja conhecer? */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Quem deseja conhecer?
                    </span>
                    <div className="grid grid-cols-3 gap-gutter-sm">
                      {INTERESTED_IN_OPTIONS.map((option) => {
                        const active = data.interestedIn === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateField('interestedIn', option)}
                            className={`py-2.5 px-3 min-h-[44px] rounded-full border font-label text-label-md text-center transition-colors duration-state-change cursor-pointer ${chipClass(
                              active
                            )}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Faixa etária de interesse */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Faixa etária de interesse
                    </span>
                    <div className="grid grid-cols-2 gap-gutter-md">
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Idade mínima
                        </span>
                        <input
                          type="number"
                          min={18}
                          max={99}
                          value={data.minAge}
                          onChange={(e) => {
                            const val = Math.max(18, Math.min(99, Number(e.target.value) || 18));
                            onChange({
                              ...data,
                              minAge: val,
                              maxAge: Math.max(val, data.maxAge),
                            });
                          }}
                          className="w-full rounded-xl bg-light-surface-container-low px-gutter-md py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Idade máxima
                        </span>
                        <input
                          type="number"
                          min={18}
                          max={99}
                          value={data.maxAge}
                          onChange={(e) => {
                            const val = Math.max(18, Math.min(99, Number(e.target.value) || 18));
                            onChange({
                              ...data,
                              maxAge: val,
                              minAge: Math.min(data.minAge, val),
                            });
                          }}
                          className="w-full rounded-xl bg-light-surface-container-low px-gutter-md py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Distância máxima (km) */}
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-light-on-surface">
                        Distância máxima
                      </span>
                      <span className="font-mono text-mono-md text-light-primary tabular-nums">
                        {data.maxDistanceKm} km
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={150}
                      value={data.maxDistanceKm}
                      onChange={(e) => updateField('maxDistanceKm', Number(e.target.value))}
                      className="w-full accent-kupido-pink cursor-pointer"
                    />
                    <div className="flex justify-between font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      <span>5 km</span>
                      <span>150 km</span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== ETAPA 4: SOBRE A PERSONALIDADE ==================== */}
            {currentStep === 4 && (
              <section className="flex flex-col gap-gutter-lg">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
                  {activeMeta.title}
                </h1>

                <div className="surface-card rounded-[24px] p-gutter-lg flex flex-col gap-gutter-xl">
                  {/* Interesses */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Quais são os seus interesses?
                    </span>
                    <div className="flex flex-wrap gap-gutter-sm">
                      {INTEREST_OPTIONS.map((item) => {
                        const active = data.interests.includes(item.label);
                        return (
                          <button
                            key={item.label}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleMultiOption('interests', item.label)}
                            className={`inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded-full border font-label text-label-md transition-colors duration-state-change cursor-pointer ${chipClass(
                              active
                            )}`}
                          >
                            <span
                              className="material-symbols-outlined text-[18px] text-light-primary"
                              aria-hidden="true"
                            >
                              {item.icon}
                            </span>
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Como se considera? */}
                  <div className="flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Como se considera?
                    </span>
                    <div className="grid grid-cols-3 gap-gutter-sm">
                      {PERSONALITY_OPTIONS.map((option) => {
                        const active = data.personality === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateField('personality', option)}
                            className={`py-2.5 px-2 min-h-[44px] rounded-full border font-label text-label-md text-center transition-colors duration-state-change cursor-pointer ${chipClass(
                              active
                            )}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Hábitos */}
                  <div className="flex flex-col gap-gutter-lg pt-2 border-t border-black/[0.06]">
                    <div className="flex items-center justify-between gap-gutter-md">
                      <span className="font-label text-label-md text-light-on-surface">
                        Tem filhos?
                      </span>
                      <div className="flex gap-gutter-sm">
                        {(['Sim', 'Não'] as YesNoOption[]).map((opt) => {
                          const active = data.hasChildren === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateField('hasChildren', opt)}
                              className={`px-gutter-lg py-1.5 min-h-[40px] rounded-full border font-label text-label-md transition-colors duration-state-change cursor-pointer ${chipClass(
                                active
                              )}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-gutter-md">
                      <span className="font-label text-label-md text-light-on-surface">
                        Fuma?
                      </span>
                      <div className="flex gap-gutter-sm">
                        {(['Sim', 'Não'] as YesNoOption[]).map((opt) => {
                          const active = data.smokes === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateField('smokes', opt)}
                              className={`px-gutter-lg py-1.5 min-h-[40px] rounded-full border font-label text-label-md transition-colors duration-state-change cursor-pointer ${chipClass(
                                active
                              )}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-gutter-md">
                      <span className="font-label text-label-md text-light-on-surface">
                        Consome bebidas alcoólicas?
                      </span>
                      <div className="flex gap-gutter-sm">
                        {(['Socialmente', 'Não'] as AlcoholOption[]).map((opt) => {
                          const active = data.drinks === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateField('drinks', opt)}
                              className={`px-gutter-md py-1.5 min-h-[40px] rounded-full border font-label text-label-md transition-colors duration-state-change cursor-pointer ${chipClass(
                                active
                              )}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== ETAPA 5: SEGURANÇA E ACESSO ==================== */}
            {currentStep === 5 && (
              <section className="flex flex-col gap-gutter-lg">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
                  {activeMeta.title}
                </h1>

                {!pendingEmailConfirm ? (
                  <div className="surface-card rounded-[24px] p-gutter-lg flex flex-col gap-gutter-lg">
                    {!existingAuthUserId && (
                      <>
                        {/* Palavra-passe */}
                        <label className="flex flex-col gap-gutter-xs w-full">
                          <span className="font-label text-label-md text-light-on-surface">
                            Palavra-passe
                          </span>
                          <div className="relative flex items-center">
                            <span
                              aria-hidden="true"
                              className="material-symbols-outlined text-[20px] text-light-outline absolute left-3.5 pointer-events-none"
                            >
                              lock
                            </span>
                            <input
                              type={showPw ? 'text' : 'password'}
                              value={data.password}
                              onChange={(e) => updateField('password', e.target.value)}
                              placeholder="Mínimo 8 caracteres"
                              autoComplete="new-password"
                              className="w-full rounded-xl bg-light-surface-container-low pl-11 pr-12 py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPw((p) => !p)}
                              aria-label={showPw ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                              className="absolute right-1.5 inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                {showPw ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                          </div>
                        </label>

                        {/* Confirmar palavra-passe */}
                        <label className="flex flex-col gap-gutter-xs w-full">
                          <span className="font-label text-label-md text-light-on-surface">
                            Confirmar palavra-passe
                          </span>
                          <div className="relative flex items-center">
                            <span
                              aria-hidden="true"
                              className="material-symbols-outlined text-[20px] text-light-outline absolute left-3.5 pointer-events-none"
                            >
                              verified_user
                            </span>
                            <input
                              type={showPwConfirm ? 'text' : 'password'}
                              value={data.passwordConfirm}
                              onChange={(e) => updateField('passwordConfirm', e.target.value)}
                              placeholder="Repita a palavra-passe"
                              autoComplete="new-password"
                              className="w-full rounded-xl bg-light-surface-container-low pl-11 pr-12 py-3 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:bg-white focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPwConfirm((p) => !p)}
                              aria-label={
                                showPwConfirm ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'
                              }
                              className="absolute right-1.5 inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                {showPwConfirm ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                          </div>
                        </label>
                      </>
                    )}

                    {/* Termos e Política de Privacidade */}
                    <div className="flex flex-col gap-gutter-md pt-2 border-t border-black/[0.06]">
                      <label className="flex items-start gap-gutter-md cursor-pointer min-h-[40px]">
                        <input
                          type="checkbox"
                          checked={data.acceptTerms}
                          onChange={(e) => updateField('acceptTerms', e.target.checked)}
                          className="mt-1 w-4 h-4 rounded border-light-outline-variant text-light-primary accent-kupido-pink focus:ring-light-primary"
                        />
                        <span className="font-body text-body-sm text-light-on-surface-variant pt-0.5">
                          Aceito os{' '}
                          <span className="text-light-primary font-semibold">Termos e Condições</span>{' '}
                          de utilização do Kupido.
                        </span>
                      </label>

                      <label className="flex items-start gap-gutter-md cursor-pointer min-h-[40px]">
                        <input
                          type="checkbox"
                          checked={data.acceptPrivacy}
                          onChange={(e) => updateField('acceptPrivacy', e.target.checked)}
                          className="mt-1 w-4 h-4 rounded border-light-outline-variant text-light-primary accent-kupido-pink focus:ring-light-primary"
                        />
                        <span className="font-body text-body-sm text-light-on-surface-variant pt-0.5">
                          Aceito a{' '}
                          <span className="text-light-primary font-semibold">
                            Política de Privacidade
                          </span>{' '}
                          e o tratamento dos meus dados.
                        </span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div
                    role="status"
                    aria-live="polite"
                    className="surface-card rounded-[24px] p-gutter-xl flex flex-col items-center text-center gap-gutter-lg"
                  >
                    <div className="w-14 h-14 rounded-full bg-light-surface-container flex items-center justify-center text-light-primary">
                      <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                        mark_email_read
                      </span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        Confirme o seu e-mail
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                        Enviámos uma confirmação para{' '}
                        <span className="font-semibold text-light-on-surface">
                          {data.email.trim()}
                        </span>
                        . Introduza o código recebido ou clique no link do e-mail para ativar a conta.
                      </p>
                    </div>
                    <p className="font-body text-body-sm text-light-primary tabular-nums">
                      A redirecionar para o login em {redirectCountdown}s...
                    </p>
                    <button
                      type="button"
                      onClick={onBackToLogin}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3.5 min-h-[48px] rounded-full bg-gradient-to-r from-kupido-pink to-kupido-violet text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform duration-state-change cursor-pointer"
                    >
                      <span>Ir para o login</span>
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Inline step validation / success feedback */}
            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className={`mt-gutter-lg rounded-md px-gutter-md py-3 text-body-sm font-body ${
                  feedback.type === 'error'
                    ? 'bg-light-error-container text-light-on-error-container'
                    : 'bg-light-surface-container text-light-primary'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </form>
        </main>

        {/* Sticky Bottom Action Bar */}
        {!pendingEmailConfirm && (
          <footer className="sticky bottom-0 z-20 bg-white/90 backdrop-blur-xl border-t border-black/[0.06]">
            <div className="max-w-md mx-auto px-4 py-3.5 flex items-center gap-3">
              {currentStep > 1 && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => goToStep(currentStep - 1)}
                  className="px-5 py-3.5 min-h-[48px] rounded-full bg-light-surface-container-low text-light-on-surface font-label text-label-md hover:bg-light-surface-container active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
                >
                  Anterior
                </button>
              )}

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleNextOrSubmit()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-full bg-kupido-ink text-white font-label text-label-md shadow-sm hover:bg-black active:scale-[0.98] transition-all disabled:opacity-70 cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? 'A guardar...'
                    : currentStep === totalSteps
                    ? 'Criar minha conta'
                    : 'Continuar'}
                </span>
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  {currentStep === totalSteps ? 'favorite' : 'arrow_forward'}
                </span>
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
