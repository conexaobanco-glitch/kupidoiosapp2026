import { ChangeEvent, FormEvent, useState } from 'react';
import { MOZAMBIQUE_CITIES } from '../../data/mockProfiles';
import {
  AlcoholOption,
  GenderOption,
  InterestedInOption,
  LookingForOption,
  PersonalityOption,
  RegistrationData,
  YesNoOption,
  calculateAge,
} from '../../types/kupido';
import { readAndCompressImageFile } from '../../utils/imageCompression';

interface EditProfileModalProps {
  user: RegistrationData;
  onSave: (next: RegistrationData) => Promise<void>;
  onClose: () => void;
}

type EditSectionTab = 'personal' | 'profile' | 'preferences' | 'personality';

const SECTION_TABS: { id: EditSectionTab; label: string }[] = [
  { id: 'personal', label: 'Pessoais' },
  { id: 'profile', label: 'Fotos e perfil' },
  { id: 'preferences', label: 'Preferências' },
  { id: 'personality', label: 'Personalidade' },
];

const GENDER_OPTIONS: GenderOption[] = ['Masculino', 'Feminino', 'Outro'];
const LANGUAGE_OPTIONS = ['Português', 'Inglês', 'Espanhol', 'Francês'];
const LOOKING_FOR_OPTIONS: LookingForOption[] = [
  'Namoro sério',
  'Relacionamento casual',
  'Amizade',
  'Conhecer pessoas novas',
  'Casamento',
];
const INTERESTED_IN_OPTIONS: InterestedInOption[] = ['Homens', 'Mulheres', 'Ambos'];
const PERSONALITY_OPTIONS: PersonalityOption[] = ['Introvertido', 'Extrovertido', 'Equilibrado'];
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

export function EditProfileModal({ user, onSave, onClose }: EditProfileModalProps) {
  const [section, setSection] = useState<EditSectionTab>('personal');
  const [form, setForm] = useState<RegistrationData>(() => ({
    ...user,
    galleryPhotos: [
      user.galleryPhotos[0] || null,
      user.galleryPhotos[1] || null,
      user.galleryPhotos[2] || null,
      user.galleryPhotos[3] || null,
      user.galleryPhotos[4] || null,
    ],
    languages: user.languages.length ? [...user.languages] : ['Português'],
    interests: [...user.interests],
  }));
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const age = calculateAge(form.dob);

  const updateField = <K extends keyof RegistrationData>(key: K, value: RegistrationData[K]) => {
    setErrorText(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleMultiOption = (field: 'languages' | 'interests', item: string) => {
    setErrorText(null);
    setForm((prev) => {
      const current = prev[field];
      const next = current.includes(item)
        ? current.filter((x) => x !== item)
        : [...current, item];
      return { ...prev, [field]: next };
    });
  };

  const handleProfilePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readAndCompressImageFile(file);
      updateField('profilePhoto', compressed);
    } catch {
      setErrorText('Não foi possível processar a foto selecionada.');
    }
  };

  const handleGalleryPhotoUpload = async (slotIndex: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readAndCompressImageFile(file);
      setForm((prev) => {
        const nextGallery = [...prev.galleryPhotos];
        nextGallery[slotIndex] = compressed;
        return { ...prev, galleryPhotos: nextGallery };
      });
    } catch {
      setErrorText('Não foi possível processar a foto da galeria.');
    }
  };

  const chipClass = (active: boolean) =>
    active
      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink border-transparent shadow-xs'
      : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface border-black/[0.06] dark:border-white/[0.08] hover:bg-light-surface-container dark:hover:bg-white/[0.12]';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (!form.fullName.trim() || !form.displayName.trim()) {
      setSection('personal');
      setErrorText('Preencha o seu nome completo e o nome de apresentação.');
      return;
    }
    if (age < 18) {
      setSection('personal');
      setErrorText('É necessário ter pelo menos 18 anos.');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      setSection('personal');
      setErrorText('Introduza um e-mail válido.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...form,
        fullName: form.fullName.trim(),
        displayName: form.displayName.trim(),
        city: form.city.trim() || 'Maputo',
        phone: form.phone.trim(),
        email: form.email.trim().toLowerCase(),
        bio: form.bio.trim(),
        profession: form.profession.trim(),
        languages: form.languages.length ? form.languages : ['Português'],
      });
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível guardar o perfil na base de dados.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editar perfil completo"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="w-full max-w-lg bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] flex flex-col max-h-[92vh] shadow-2xl overflow-hidden border border-black/[0.04] dark:border-white/[0.08]"
      >
        {/* Sticky Modal Header & Section Tabs */}
        <div className="px-6 pt-5 pb-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3 shrink-0 bg-white dark:bg-[#18151D]">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Editar perfil
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar editor"
              className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Secções do perfil"
            className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]"
          >
            {SECTION_TABS.map((t) => {
              const active = section === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(t.id)}
                  className={`py-1.5 px-2 min-h-[34px] rounded-xl font-label text-[12px] font-semibold text-center whitespace-nowrap truncate transition-all cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#2A2633] text-kupido-ink dark:text-white shadow-[0_1px_3px_rgba(20,18,24,0.08)]'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-6 flex flex-col gap-5">
          {/* ==================== 1. INFORMAÇÕES PESSOAIS ==================== */}
          {section === 'personal' && (
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Nome completo
                </span>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Ex.: Ana Cláudia Mabote"
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Nome que deseja apresentar no aplicativo
                </span>
                <input
                  type="text"
                  value={form.displayName}
                  onChange={(e) => updateField('displayName', e.target.value)}
                  placeholder="Ex.: Ana"
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-3 gap-gutter-md items-end">
                <label className="col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Data de nascimento
                  </span>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => updateField('dob', e.target.value)}
                    className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                  />
                </label>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Idade
                  </span>
                  <div className="rounded-md border border-light-outline-variant dark:border-white/[0.1] bg-light-surface-container-low dark:bg-white/[0.07] px-3 py-2.5 text-center">
                    <span className="font-mono text-mono-md text-kupido-pink tabular-nums whitespace-nowrap">
                      {age} anos
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Sexo</span>
                <div className="grid grid-cols-3 gap-gutter-sm">
                  {GENDER_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={form.gender === option}
                      onClick={() => updateField('gender', option)}
                      className={`py-2.5 px-3 min-h-[44px] rounded-full border font-label text-label-md text-center transition-colors cursor-pointer ${chipClass(
                        form.gender === option
                      )}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">País</span>
                  <select
                    value={form.country}
                    onChange={(e) => updateField('country', e.target.value)}
                    className="w-full rounded-xl bg-light-surface-container-low dark:bg-[#231F2B] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#2B2635] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                  >
                    <option value="MZ">Moçambique</option>
                    <option value="AO">Angola</option>
                    <option value="CV">Cabo Verde</option>
                    <option value="PT">Portugal</option>
                    <option value="BR">Brasil</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Cidade</span>
                  <input
                    type="text"
                    list="mz-cities-full-edit"
                    value={form.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="Ex.: Maputo"
                    className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                  />
                  {form.country === 'MZ' && (
                    <datalist id="mz-cities-full-edit">
                      {MOZAMBIQUE_CITIES.map((city) => (
                        <option key={city} value={city} />
                      ))}
                    </datalist>
                  )}
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Número de telefone
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+258 84 123 4567"
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">E-mail</span>
                <input
                  type="email"
                  inputMode="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="ana@kupido.co.mz"
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                />
              </label>
            </div>
          )}

          {/* ==================== 2. PERFIL E FOTOS ==================== */}
          {section === 'profile' && (
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center gap-gutter-lg">
                <div className="relative w-20 h-20 shrink-0">
                  <label className="relative w-20 h-20 rounded-xl border-2 border-dashed border-kupido-pink bg-light-surface-container-low dark:bg-white/[0.07] flex flex-col items-center justify-center cursor-pointer hover:bg-light-surface-container dark:hover:bg-white/[0.12] overflow-hidden">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProfilePhotoUpload}
                      className="sr-only"
                    />
                    {form.profilePhoto ? (
                      <img
                        src={form.profilePhoto}
                        alt="Foto de perfil selecionada"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span
                        className="material-symbols-outlined text-[26px] text-kupido-pink"
                        aria-hidden="true"
                      >
                        add_a_photo
                      </span>
                    )}
                  </label>
                  {form.profilePhoto && (
                    <button
                      type="button"
                      onClick={() => updateField('profilePhoto', null)}
                      aria-label="Remover foto de perfil"
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-light-on-surface dark:bg-white text-white dark:text-kupido-ink flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  )}
                </div>
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Foto de perfil
                </span>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Outras fotos
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Máximo 5 fotos
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-gutter-sm">
                  {form.galleryPhotos.map((photo, idx) => (
                    <div key={idx} className="relative aspect-square">
                      <label className="w-full h-full rounded-md border border-dashed border-light-outline-variant dark:border-white/[0.15] bg-light-surface-container-low dark:bg-white/[0.06] flex items-center justify-center cursor-pointer hover:border-kupido-pink overflow-hidden">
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
                            className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline"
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
                            const next = [...form.galleryPhotos];
                            next[idx] = null;
                            updateField('galleryPhotos', next);
                          }}
                          aria-label={`Remover foto ${idx + 1}`}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-light-on-surface dark:bg-white text-white dark:text-kupido-ink flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Biografia</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {form.bio.length}/300
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={form.bio}
                  onChange={(e) => updateField('bio', e.target.value)}
                  placeholder="Fale um pouco sobre si, o que gosta de fazer no tempo livre..."
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none resize-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Profissão</span>
                <input
                  type="text"
                  value={form.profession}
                  onChange={(e) => updateField('profession', e.target.value)}
                  placeholder="Ex.: Designer de Produto"
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Escolaridade
                </span>
                <select
                  value={form.education}
                  onChange={(e) => updateField('education', e.target.value)}
                  className="w-full rounded-xl bg-light-surface-container-low dark:bg-[#231F2B] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:bg-white dark:focus:bg-[#2B2635] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                >
                  <option value="">Selecione a sua escolaridade</option>
                  <option value="secundario">Ensino Secundário / Médio</option>
                  <option value="tecnico">Curso Técnico / Profissional</option>
                  <option value="licenciatura">Licenciatura / Graduação</option>
                  <option value="mestrado">Mestrado</option>
                  <option value="doutoramento">Doutoramento</option>
                </select>
              </label>

              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Idiomas que fala
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = form.languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleMultiOption('languages', lang)}
                        className={`px-gutter-md py-2 min-h-[40px] rounded-full border font-label text-label-md transition-colors cursor-pointer ${chipClass(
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
          )}

          {/* ==================== 3. PREFERÊNCIAS DE RELACIONAMENTO ==================== */}
          {section === 'preferences' && (
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  O que procura?
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {LOOKING_FOR_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={form.lookingFor === option}
                      onClick={() => updateField('lookingFor', option)}
                      className={`px-gutter-md py-2 min-h-[40px] rounded-full border font-label text-label-md transition-colors cursor-pointer ${chipClass(
                        form.lookingFor === option
                      )}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Quem deseja conhecer?
                </span>
                <div className="grid grid-cols-3 gap-gutter-sm">
                  {INTERESTED_IN_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={form.interestedIn === option}
                      onClick={() => updateField('interestedIn', option)}
                      className={`py-2.5 px-3 min-h-[44px] rounded-full border font-label text-label-md text-center transition-colors cursor-pointer ${chipClass(
                        form.interestedIn === option
                      )}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Faixa etária de interesse
                </span>
                <div className="grid grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Idade mínima
                    </span>
                    <input
                      type="number"
                      min={18}
                      max={99}
                      value={form.minAge}
                      onChange={(e) => {
                        const val = Math.max(18, Math.min(99, Number(e.target.value) || 18));
                        setForm((prev) => ({
                          ...prev,
                          minAge: val,
                          maxAge: Math.max(val, prev.maxAge),
                        }));
                      }}
                      className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Idade máxima
                    </span>
                    <input
                      type="number"
                      min={18}
                      max={99}
                      value={form.maxAge}
                      onChange={(e) => {
                        const val = Math.max(18, Math.min(99, Number(e.target.value) || 18));
                        setForm((prev) => ({
                          ...prev,
                          maxAge: val,
                          minAge: Math.min(prev.minAge, val),
                        }));
                      }}
                      className="w-full rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Distância máxima
                  </span>
                  <span className="font-mono text-mono-md text-kupido-pink tabular-nums">
                    {form.maxDistanceKm} km
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={150}
                  value={form.maxDistanceKm}
                  onChange={(e) => updateField('maxDistanceKm', Number(e.target.value))}
                  className="w-full accent-kupido-pink cursor-pointer"
                />
                <div className="flex justify-between font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>5 km</span>
                  <span>150 km</span>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 4. SOBRE A PERSONALIDADE ==================== */}
          {section === 'personality' && (
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Quais são os seus interesses?
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = form.interests.includes(item.label);
                    return (
                      <button
                        key={item.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleMultiOption('interests', item.label)}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded-full border font-label text-label-md transition-colors cursor-pointer ${chipClass(
                          active
                        )}`}
                      >
                        <span
                          className={`material-symbols-outlined text-[18px] ${
                            active ? 'text-white dark:text-kupido-ink' : 'text-kupido-pink'
                          }`}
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

              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Como se considera?
                </span>
                <div className="grid grid-cols-3 gap-gutter-sm">
                  {PERSONALITY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={form.personality === option}
                      onClick={() => updateField('personality', option)}
                      className={`py-2.5 px-2 min-h-[44px] rounded-full border font-label text-label-md text-center transition-colors cursor-pointer ${chipClass(
                        form.personality === option
                      )}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-4 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                <div className="flex items-center justify-between gap-gutter-md">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Tem filhos?
                  </span>
                  <div className="flex gap-gutter-sm">
                    {(['Sim', 'Não'] as YesNoOption[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={form.hasChildren === opt}
                        onClick={() => updateField('hasChildren', opt)}
                        className={`px-gutter-lg py-1.5 min-h-[40px] rounded-full border font-label text-label-md transition-colors cursor-pointer ${chipClass(
                          form.hasChildren === opt
                        )}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-gutter-md">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">Fuma?</span>
                  <div className="flex gap-gutter-sm">
                    {(['Sim', 'Não'] as YesNoOption[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={form.smokes === opt}
                        onClick={() => updateField('smokes', opt)}
                        className={`px-gutter-lg py-1.5 min-h-[40px] rounded-full border font-label text-label-md transition-colors cursor-pointer ${chipClass(
                          form.smokes === opt
                        )}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-gutter-md">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Consome bebidas alcoólicas?
                  </span>
                  <div className="flex gap-gutter-sm">
                    {(['Socialmente', 'Não'] as AlcoholOption[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={form.drinks === opt}
                        onClick={() => updateField('drinks', opt)}
                        className={`px-gutter-md py-1.5 min-h-[40px] rounded-full border font-label text-label-md transition-colors cursor-pointer ${chipClass(
                          form.drinks === opt
                        )}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#18151D] flex flex-col gap-2.5 shrink-0">
          {errorText && (
            <p
              role="alert"
              className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2.5 font-body text-body-sm"
            >
              {errorText}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-5 py-3 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 min-h-[48px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md shadow-sm hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
            >
              {saving ? 'A guardar...' : 'Guardar alterações'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
