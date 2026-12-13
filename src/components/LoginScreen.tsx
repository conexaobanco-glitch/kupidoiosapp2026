import { FormEvent, useState } from 'react';
import { HERO_IMAGE_PATH } from '../data/mockProfiles';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { translateSupabaseError } from '../services/kupidoService';
import { KupidoLogo } from './KupidoLogo';

interface LoginScreenProps {
  onBackToWelcome: () => void;
  onGoToRegister: () => void;
  onLoginSuccess: () => void;
}

export function LoginScreen({
  onBackToWelcome,
  onGoToRegister,
  onLoginSuccess,
}: LoginScreenProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const idVal = identifier.trim();
    const pwVal = password.trim();

    if (!idVal || !pwVal) {
      setFeedback({
        type: 'error',
        text: 'Preencha o seu e-mail ou telefone e a palavra-passe.',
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
      const isEmail = idVal.includes('@');
      const normalizedPhone = (() => {
        const compact = idVal.replace(/\s+/g, '');
        if (/^8\d{8}$/.test(compact)) return `+258${compact}`;
        return compact;
      })();
      const { error } = isEmail
        ? await supabase.auth.signInWithPassword({ email: idVal, password: pwVal })
        : await supabase.auth.signInWithPassword({ phone: normalizedPhone, password: pwVal });

      if (error) {
        setFeedback({
          type: 'error',
          text: translateSupabaseError(error.message),
        });
        setIsSubmitting(false);
        return;
      }

      setFeedback({
        type: 'success',
        text: 'Sessão iniciada com sucesso! A abrir o Kupido...',
      });
      onLoginSuccess();
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível ligar ao servidor. Tente novamente.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const emailVal = resetEmail.trim();
    if (!emailVal || !emailVal.includes('@')) {
      setResetError('Introduza um endereço de e-mail válido.');
      return;
    }

    setIsSubmitting(true);
    setResetError(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(emailVal, {
        redirectTo: window.location.origin,
      });
      if (error) {
        setResetError(translateSupabaseError(error.message));
      } else {
        setResetSent(true);
      }
    } catch {
      setResetError('Não foi possível enviar o e-mail de recuperação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F7F6F9] text-light-on-surface lg:grid lg:grid-cols-12 relative overflow-x-hidden">
      {/* Subtle top ambient wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,_rgba(225,29,72,0.08),_transparent_68%)] lg:left-[41.666%]"
      />

      {/* Desktop Left Editorial Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[#100E13] text-white flex-col justify-between p-12">
        <img
          src={HERO_IMAGE_PATH}
          alt="Casal sorridente ao pôr do sol"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/35 to-[#100E13]"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToWelcome}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 backdrop-blur-md text-white/90 hover:bg-white/15 hover:text-white font-label text-label-md transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Voltar</span>
          </button>
          <div className="flex items-center gap-2.5">
            <KupidoLogo className="w-8 h-8 rounded-[10px]" />
            <span className="font-headline text-title-lg text-white">Kupido</span>
          </div>
        </div>

        <div className="relative z-10 flex flex-col gap-5 max-w-sm">
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-headline-lg text-white text-balance">
              De volta às conversas que importam.
            </h2>
          </div>
          <p className="font-body text-body-sm text-white/60 tracking-wide pt-3 border-t border-white/10">
            Maputo · Matola · Beira · Nampula
          </p>
        </div>
      </aside>

      {/* Main Login Column */}
      <main className="relative z-10 min-h-screen lg:col-span-7 flex flex-col justify-between gap-6 px-5 sm:px-6 py-6 sm:py-10 max-w-[440px] mx-auto w-full">
        {/* Top Navigation Row (Mobile) */}
        <div className="flex items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={onBackToWelcome}
            aria-label="Voltar para boas-vindas"
            className="inline-flex items-center gap-1.5 pl-2.5 pr-3.5 h-10 rounded-full bg-white/90 backdrop-blur-sm shadow-[0_2px_10px_rgba(20,18,24,0.06)] ring-1 ring-black/[0.05] text-light-on-surface hover:bg-white active:scale-[0.97] font-label text-label-md transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Voltar</span>
          </button>
          <span className="font-headline text-title-md text-light-on-surface/75">
            Kupido
          </span>
        </div>

        {/* Center Stack: Brand Hero + Form Card */}
        <div className="flex flex-col gap-6 my-auto py-2">
          {/* Brand Header */}
          <header className="flex flex-col items-center text-center gap-3.5">
            <div className="relative">
              <div
                aria-hidden="true"
                className="absolute -inset-2 rounded-[22px] bg-gradient-to-br from-kupido-pink/25 to-kupido-violet/20 blur-md"
              />
              <KupidoLogo className="relative w-14 h-14 rounded-[16px] shadow-[0_10px_24px_-6px_rgba(225,29,72,0.38)]" />
            </div>

            <div className="flex flex-col gap-1.5">
              <h1 className="font-display text-display-lg-mobile sm:text-[34px] sm:leading-[40px] text-light-on-surface text-balance tracking-tight">
                {resetMode ? 'Recuperar acesso' : 'Bem-vindo de volta'}
              </h1>
              {resetMode && (
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-[300px] mx-auto">
                  Enviaremos um link seguro para redefinir a sua palavra-passe.
                </p>
              )}
            </div>
          </header>

          {/* Login Card */}
          <section className="surface-card-lg rounded-[28px] p-6 sm:p-7 flex flex-col gap-5">
            {!resetMode ? (
              <>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                  {/* Email or Phone */}
                  <label className="group flex flex-col gap-1.5 w-full">
                    <span className="font-label text-label-md text-light-on-surface">
                      E-mail ou telefone
                    </span>
                    <div className="relative flex items-center">
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-[19px] text-light-outline group-focus-within:text-kupido-pink absolute left-3.5 pointer-events-none transition-colors"
                      >
                        mail
                      </span>
                      <input
                        id="login-identifier"
                        type="text"
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (feedback) setFeedback(null);
                        }}
                        placeholder="ana@kupido.co.mz ou 84 123 4567"
                        autoComplete="username"
                        className="w-full h-[50px] rounded-2xl bg-[#F4F3F6] ring-1 ring-black/[0.04] pl-11 pr-4 font-body text-body-md text-light-on-surface placeholder:text-light-outline/85 focus:bg-white focus:ring-2 focus:ring-kupido-pink/30 focus:outline-none transition-all"
                      />
                    </div>
                  </label>

                  {/* Password */}
                  <div className="group flex flex-col gap-1.5 w-full">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="login-password" className="font-label text-label-md text-light-on-surface">
                        Palavra-passe
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetMode(true);
                          setResetSent(false);
                          setResetError(null);
                          setResetEmail(identifier.includes('@') ? identifier : '');
                        }}
                        className="font-label text-label-sm text-kupido-pink hover:text-[#BE123C] hover:underline py-0.5 cursor-pointer transition-colors"
                      >
                        Esqueceu a palavra-passe?
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-[19px] text-light-outline group-focus-within:text-kupido-pink absolute left-3.5 pointer-events-none transition-colors"
                      >
                        lock
                      </span>
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (feedback) setFeedback(null);
                        }}
                        placeholder="Introduza a sua palavra-passe"
                        autoComplete="current-password"
                        className="w-full h-[50px] rounded-2xl bg-[#F4F3F6] ring-1 ring-black/[0.04] pl-11 pr-12 font-body text-body-md text-light-on-surface placeholder:text-light-outline/85 focus:bg-white focus:ring-2 focus:ring-kupido-pink/30 focus:outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                        className="absolute right-1 inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant hover:text-light-on-surface hover:bg-black/[0.05] cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                          {showPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Inline status feedback */}
                  {feedback && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-body-sm font-body ${
                        feedback.type === 'error'
                          ? 'bg-light-error-container text-light-on-error-container'
                          : 'bg-light-primary-container/60 text-kupido-pink'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                        {feedback.type === 'error' ? 'error' : 'check_circle'}
                      </span>
                      <span>{feedback.text}</span>
                    </div>
                  )}

                  {/* Primary CTA */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="group mt-1 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[52px] rounded-full bg-gradient-to-r from-[#E11D48] to-[#C8164B] text-white font-label text-label-lg shadow-[0_10px_24px_-6px_rgba(225,29,72,0.48)] hover:brightness-105 active:scale-[0.985] transition-all disabled:opacity-70 cursor-pointer"
                  >
                    <span>{isSubmitting ? 'A entrar...' : 'Entrar no Kupido'}</span>
                    <span
                      className="material-symbols-outlined text-[19px] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </button>
                </form>

                {/* Integrated Sign Up Section */}
                <div className="pt-4 border-t border-black/[0.06] flex flex-col gap-3 text-center">
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Ainda não tem conta no Kupido?
                  </p>
                  <button
                    type="button"
                    onClick={onGoToRegister}
                    className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full bg-[#FFF0F3] text-kupido-pink ring-1 ring-kupido-pink/15 font-label text-label-md hover:bg-[#FFE4EA] active:scale-[0.985] transition-all cursor-pointer"
                  >
                    <span>Criar minha conta</span>
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleResetSubmit} className="flex flex-col gap-4">
                <label className="group flex flex-col gap-1.5 w-full">
                  <span className="font-label text-label-md text-light-on-surface">E-mail</span>
                  <div className="relative flex items-center">
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[19px] text-light-outline group-focus-within:text-kupido-pink absolute left-3.5 pointer-events-none transition-colors"
                    >
                      mail
                    </span>
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="ana@kupido.co.mz"
                      required
                      className="w-full h-[50px] rounded-2xl bg-[#F4F3F6] ring-1 ring-black/[0.04] pl-11 pr-4 font-body text-body-md text-light-on-surface placeholder:text-light-outline/85 focus:bg-white focus:ring-2 focus:ring-kupido-pink/30 focus:outline-none transition-all"
                    />
                  </div>
                </label>

                {resetError && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-body-sm font-body bg-light-error-container text-light-on-error-container"
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                      error
                    </span>
                    <span>{resetError}</span>
                  </div>
                )}

                {resetSent && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-body-sm font-body bg-[#FFF0F3] text-kupido-pink"
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                      mark_email_read
                    </span>
                    <span>Enviámos um e-mail de recuperação para {resetEmail}.</span>
                  </div>
                )}

                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[50px] rounded-full bg-gradient-to-r from-[#E11D48] to-[#C8164B] text-white font-label text-label-lg shadow-[0_10px_24px_-6px_rgba(225,29,72,0.48)] hover:brightness-105 active:scale-[0.985] transition-all disabled:opacity-70 cursor-pointer"
                  >
                    <span>{isSubmitting ? 'A enviar...' : 'Enviar instruções'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetMode(false)}
                    className="w-full inline-flex items-center justify-center px-6 py-3 min-h-[46px] rounded-full bg-[#F4F3F6] text-light-on-surface font-label text-label-md hover:bg-[#ECEBEF] active:scale-[0.985] transition-all cursor-pointer"
                  >
                    <span>Voltar ao login</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Quiet reassurance footer */}
        <footer className="text-center pb-2">
          <p className="font-body text-[11.5px] text-light-on-surface-variant/75">
            Conexões reais em Moçambique · Acesso seguro
          </p>
        </footer>
      </main>
    </div>
  );
}
