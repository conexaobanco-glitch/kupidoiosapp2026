import { useState } from 'react';
import { HERO_IMAGE_PATH } from '../data/mockProfiles';
import { KupidoLogo } from './KupidoLogo';

interface WelcomeScreenProps {
  onCreateAccount: () => void;
  onLogin: () => void;
}

export function WelcomeScreen({ onCreateAccount, onLogin }: WelcomeScreenProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen w-full bg-[#100E13] text-white flex flex-col lg:grid lg:grid-cols-12">
      {/* Mobile full-bleed / Desktop left cinematic visual */}
      <main className="relative min-h-screen lg:col-span-7 xl:col-span-7 w-full max-w-md lg:max-w-none mx-auto overflow-hidden flex flex-col justify-between">
        {!imgError ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Casal ao pôr do sol em Maputo"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-[center_42%]"
          />
        ) : (
          <div
            className="absolute inset-0 bg-gradient-to-br from-kupido-pink/25 via-[#18151D] to-black"
            aria-hidden="true"
          />
        )}

        {/* Atmospheric Scrim */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-[#100E13] lg:bg-gradient-to-r lg:from-black/45 lg:via-transparent lg:to-[#100E13]"
          aria-hidden="true"
        />

        {/* Top Brand Mark */}
        <header className="relative z-10 px-5 lg:px-12 pt-8 flex items-center gap-3">
          <KupidoLogo className="w-10 h-10 rounded-[12px] shadow-md" />
          <span className="font-headline text-[22px] font-bold tracking-tight text-white">
            Kupido
          </span>
        </header>

        {/* Mobile Bottom Hero Copy & Actions */}
        <section className="relative z-10 px-5 pb-9 pt-12 flex flex-col gap-6 lg:hidden">
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-display-lg-mobile text-white text-balance">
              Encontre quem combina com o seu ritmo.
            </h1>
          </div>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onCreateAccount}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[50px] rounded-full bg-kupido-pink text-white font-label text-label-lg shadow-[0_10px_28px_-4px_rgba(225,29,72,0.5)] hover:bg-[#BE123C] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Criar minha conta</span>
              <span className="material-symbols-outlined material-symbols-filled text-[19px]" aria-hidden="true">
                favorite
              </span>
            </button>

            <button
              type="button"
              onClick={onLogin}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[50px] rounded-full bg-white text-kupido-ink font-label text-label-lg hover:bg-white/90 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Entrar</span>
            </button>
          </div>

          <p className="font-body text-[11.5px] text-white/60 text-center text-pretty">
            Ao continuar, concorda com os Termos de Utilização e Política de Privacidade do Kupido.
          </p>
        </section>

        {/* Subtle desktop bottom caption */}
        <div className="hidden lg:block relative z-10 px-12 pb-10 max-w-md">
          <p className="font-body text-body-sm text-white/75 tracking-wide">
            Maputo · Matola · Beira · Nampula
          </p>
        </div>
      </main>

      {/* Desktop Right Editorial Action Column */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-center px-12 xl:px-16 py-12 bg-[#100E13]">
        <div className="max-w-md w-full mx-auto flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h1 className="font-display text-display-lg text-white text-balance">
              Encontre quem combina com o seu ritmo.
            </h1>
          </div>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onCreateAccount}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 min-h-[52px] rounded-full bg-kupido-pink text-white font-label text-label-lg shadow-[0_10px_28px_-4px_rgba(225,29,72,0.5)] hover:bg-[#BE123C] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Criar minha conta</span>
              <span className="material-symbols-outlined material-symbols-filled text-[19px]" aria-hidden="true">
                favorite
              </span>
            </button>

            <button
              type="button"
              onClick={onLogin}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 min-h-[52px] rounded-full bg-white text-kupido-ink font-label text-label-lg hover:bg-white/90 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Entrar</span>
            </button>
          </div>

          <div className="pt-4 border-t border-white/10">
            <p className="font-body text-body-sm text-white/55 text-pretty">
              Ao continuar, concorda com os Termos de Utilização e Política de Privacidade do Kupido.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
