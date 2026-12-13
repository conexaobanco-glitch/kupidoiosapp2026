import { useCallback, useEffect, useRef, useState } from 'react';
import { CadastroScreen } from './components/CadastroScreen';
import { DiscoveryApp } from './components/DiscoveryApp';
import { KupidoLogo } from './components/KupidoLogo';
import { LoginScreen } from './components/LoginScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { supabase } from './lib/supabase';
import { fetchMyProfile, upsertMyProfile } from './services/kupidoService';
import {
  AppView,
  INITIAL_REGISTRATION_DATA,
  RegistrationData,
} from './types/kupido';
import {
  PendingPhotosPayload,
  clearPendingRegistrationPhotos,
  loadPendingRegistrationPhotos,
} from './utils/imageCompression';
import { applyAppearanceToDocument, loadAppSettings } from './utils/appSettings';

function buildProfileFromMetadata(
  email?: string | null,
  userMetadata?: Record<string, unknown> | null,
  pendingPhotos?: PendingPhotosPayload | null
): RegistrationData {
  const pendingMeta =
    userMetadata?.kupido_profile && typeof userMetadata.kupido_profile === 'object'
      ? (userMetadata.kupido_profile as Partial<RegistrationData>)
      : {};

  const metaFullName =
    typeof userMetadata?.full_name === 'string' ? userMetadata.full_name.trim() : '';
  const metaDisplayName =
    typeof userMetadata?.display_name === 'string' ? userMetadata.display_name.trim() : '';

  const resolvedEmail = (pendingMeta.email || email || '').trim().toLowerCase();
  const emailAlias = resolvedEmail ? resolvedEmail.split('@')[0] : '';

  return {
    ...INITIAL_REGISTRATION_DATA,
    ...pendingMeta,
    fullName: pendingMeta.fullName || metaFullName || emailAlias || 'Membro Kupido',
    displayName:
      pendingMeta.displayName ||
      metaDisplayName ||
      (metaFullName ? metaFullName.split(' ')[0] : '') ||
      emailAlias ||
      'Kupido',
    city: pendingMeta.city || 'Maputo',
    country: pendingMeta.country || 'MZ',
    email: resolvedEmail,
    profilePhoto: pendingPhotos?.profilePhoto ?? pendingMeta.profilePhoto ?? null,
    galleryPhotos:
      pendingPhotos?.galleryPhotos ??
      pendingMeta.galleryPhotos ??
      INITIAL_REGISTRATION_DATA.galleryPhotos,
    password: '',
    passwordConfirm: '',
  };
}

export default function App() {
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<RegistrationData | null>(null);
  const [dbSyncError, setDbSyncError] = useState<string | null>(null);
  const [registrationDraft, setRegistrationDraft] = useState<RegistrationData>(
    INITIAL_REGISTRATION_DATA
  );
  const [view, setView] = useState<AppView>('welcome');
  const viewRef = useRef<AppView>(view);
  const [isInitializing, setIsInitializing] = useState(true);
  const hydratingUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    const settings = loadAppSettings(authUserId);
    applyAppearanceToDocument(settings);

    if (settings.themeMode !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => applyAppearanceToDocument(loadAppSettings(authUserId));
    mq.addEventListener('change', onSchemeChange);
    return () => mq.removeEventListener('change', onSchemeChange);
  }, [authUserId]);

  const hydrateUserSession = useCallback(
    async (
      userId: string,
      email?: string | null,
      userMetadata?: Record<string, unknown> | null
    ) => {
      if (hydratingUserIdRef.current === userId) return;
      hydratingUserIdRef.current = userId;
      setDbSyncError(null);

      const normalizedEmail = (email || '').trim().toLowerCase();
      const pendingPhotos = normalizedEmail
        ? await loadPendingRegistrationPhotos(normalizedEmail)
        : null;

      try {
        const existingProfile = await fetchMyProfile(userId);
        const metadataProfile = buildProfileFromMetadata(email, userMetadata, pendingPhotos);

        const needsProfilePhoto = Boolean(
          metadataProfile.profilePhoto && !existingProfile?.profilePhoto
        );
        const needsGalleryPhotos = Boolean(
          metadataProfile.galleryPhotos.some(Boolean) &&
            !existingProfile?.galleryPhotos.some(Boolean)
        );

        // If profile already exists and doesn't have missing pending photos, use DB row directly
        if (existingProfile && !needsProfilePhoto && !needsGalleryPhotos) {
          if (metadataProfile.email) {
            await clearPendingRegistrationPhotos(metadataProfile.email);
          }
          setUserProfile(existingProfile);
          setView('app');
          return;
        }

        // First login after email confirmation (or uploading pending registration photos)
        const toPersist: RegistrationData = existingProfile
          ? {
              ...existingProfile,
              profilePhoto: existingProfile.profilePhoto || metadataProfile.profilePhoto,
              galleryPhotos: existingProfile.galleryPhotos.some(Boolean)
                ? existingProfile.galleryPhotos
                : metadataProfile.galleryPhotos,
            }
          : metadataProfile;

        const savedProfile = await upsertMyProfile(userId, toPersist);
        if (metadataProfile.email) {
          await clearPendingRegistrationPhotos(metadataProfile.email);
        }
        setUserProfile(savedProfile);
        setView('app');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível sincronizar o seu perfil com a base de dados.';
        setDbSyncError(msg);
        setUserProfile(buildProfileFromMetadata(email, userMetadata, pendingPhotos));
        setView('app');
      } finally {
        hydratingUserIdRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;

        if (session?.user) {
          setAuthUserId(session.user.id);
          await hydrateUserSession(
            session.user.id,
            session.user.email,
            session.user.user_metadata
          );
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    };

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        setAuthUserId(null);
        setUserProfile(null);
        setDbSyncError(null);
        setView('welcome');
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setAuthUserId(session.user.id);
        // While CadastroScreen is actively completing signUp + photo upload, let it finish saving first
        if (viewRef.current === 'cadastro') {
          return;
        }
        void hydrateUserSession(
          session.user.id,
          session.user.email,
          session.user.user_metadata
        );
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [hydrateUserSession]);

  const handleCompleteRegistration = (finalData: RegistrationData, userId: string) => {
    setRegistrationDraft({
      ...INITIAL_REGISTRATION_DATA,
    });
    setDbSyncError(null);
    setAuthUserId(userId);
    setUserProfile({
      ...finalData,
      password: '',
      passwordConfirm: '',
    });
    setView('app');
  };

  const handleLoginSuccess = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      setAuthUserId(session.user.id);
      await hydrateUserSession(
        session.user.id,
        session.user.email,
        session.user.user_metadata
      );
    }
  };

  const handleRetrySync = async () => {
    if (!authUserId || !userProfile) return;
    setDbSyncError(null);
    try {
      const saved = await upsertMyProfile(authUserId, userProfile);
      setUserProfile(saved);
    } catch (err) {
      setDbSyncError(
        err instanceof Error ? err.message : 'Erro ao sincronizar com a base de dados.'
      );
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setAuthUserId(null);
    setUserProfile(null);
    setDbSyncError(null);
    setView('welcome');
  };

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface flex flex-col items-center justify-center gap-4">
        <KupidoLogo className="w-14 h-14 rounded-lg shadow-sm" />
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          A carregar dados da base de dados...
        </p>
      </div>
    );
  }

  if (view === 'welcome') {
    return (
      <WelcomeScreen
        onCreateAccount={() => setView('cadastro')}
        onLogin={() => setView('login')}
      />
    );
  }

  if (view === 'login') {
    return (
      <LoginScreen
        onBackToWelcome={() => setView('welcome')}
        onGoToRegister={() => setView('cadastro')}
        onLoginSuccess={() => void handleLoginSuccess()}
      />
    );
  }

  if (view === 'cadastro') {
    return (
      <CadastroScreen
        data={registrationDraft}
        onChange={setRegistrationDraft}
        onBackToLogin={() => setView('login')}
        onCompleteRegistration={handleCompleteRegistration}
        existingAuthUserId={authUserId}
      />
    );
  }

  if (authUserId && userProfile) {
    return (
      <DiscoveryApp
        userId={authUserId}
        user={userProfile}
        initialSyncError={dbSyncError}
        onRetrySync={() => void handleRetrySync()}
        onUpdateUser={(next) => setUserProfile(next)}
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <WelcomeScreen
      onCreateAccount={() => setView('cadastro')}
      onLogin={() => setView('login')}
    />
  );
}
