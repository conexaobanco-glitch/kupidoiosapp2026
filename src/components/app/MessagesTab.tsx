import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { CHAT_VIP_ICEBREAKERS } from '../../data/roomsAndRewardsData';
import {
  ADMIN_MESSAGE_TYPE_META,
  AdminBroadcastItem,
  formatBroadcastTimestamp,
} from '../../services/adminBroadcastService';
import {
  formatChatPhotoRemaining,
  getChatMessagePreviewText,
  isChatPhotoExpired,
} from '../../services/kupidoService';
import { KupidoStatusPost } from '../../services/statusService';
import { ChatMessage, DiscoverProfile } from '../../types/kupido';
import { readAndCompressImageFile } from '../../utils/imageCompression';
import { KupidoLogo } from '../KupidoLogo';
import { ChatEmojiPanel, isEmojiOnlyText } from './ChatEmojiPicker';
import { ProfileAvatar } from './ProfileAvatar';

interface MessagesTabProps {
  matches: DiscoverProfile[];
  chats: Record<string, ChatMessage[]>;
  selectedMatchId: string;
  unreadByMatchId: Record<string, number>;
  mutedMatchIds: string[];
  mobileThreadOpen: boolean;
  icebreakersUnlocked?: boolean;
  adminBroadcasts?: AdminBroadcastItem[];
  onOpenAdminBroadcasts?: (broadcastId?: string) => void;
  onOpenRewardsModal?: () => void;
  onSelectMatch: (matchId: string) => void;
  onCloseMobileThread: () => void;
  onSendMessage: (match: DiscoverProfile, text: string) => Promise<void>;
  onSendPhoto?: (match: DiscoverProfile, photoDataUrl: string, caption?: string) => Promise<boolean>;
  onInspectProfile: (match: DiscoverProfile) => void;
  onClearChat: (match: DiscoverProfile) => void;
  onUnmatch: (match: DiscoverProfile) => void;
  onBlockUser: (match: DiscoverProfile) => void;
  onReportUser: (match: DiscoverProfile) => void;
  onToggleMute: (match: DiscoverProfile) => void;
  activeStatuses?: KupidoStatusPost[];
  myPhotoUrl?: string | null;
  myName?: string;
  onOpenStatus?: (statusId?: string) => void;
}

export function MessagesTab({
  matches,
  chats,
  selectedMatchId,
  unreadByMatchId,
  mutedMatchIds,
  mobileThreadOpen,
  icebreakersUnlocked = false,
  adminBroadcasts = [],
  onOpenAdminBroadcasts,
  onOpenRewardsModal,
  onSelectMatch,
  onCloseMobileThread,
  onSendMessage,
  onSendPhoto,
  onInspectProfile,
  onClearChat,
  onUnmatch,
  onBlockUser,
  onReportUser,
  onToggleMute,
  activeStatuses = [],
  myPhotoUrl = null,
  myName = 'Tu',
  onOpenStatus,
}: MessagesTabProps) {
  const unreadAdminCount = adminBroadcasts.filter((b) => !b.isRead).length;
  const latestAdminBroadcast = adminBroadcasts[0] || null;
  const [searchQuery, setSearchQuery] = useState('');
  const [draftMessage, setDraftMessage] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pendingPhotoDataUrl, setPendingPhotoDataUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    remaining: string;
    caption?: string;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredMatches = matches.filter((m) => {
    if (!normalizedQuery) return true;
    const lastText = getChatMessagePreviewText(chats[m.id]?.[chats[m.id].length - 1]);
    return (
      m.name.toLowerCase().includes(normalizedQuery) ||
      m.city.toLowerCase().includes(normalizedQuery) ||
      lastText.toLowerCase().includes(normalizedQuery)
    );
  });

  const activeChatProfile =
    matches.find((m) => m.id === selectedMatchId) || matches[0] || null;

  const activeMessages = activeChatProfile ? chats[activeChatProfile.id] || [] : [];
  const isActiveMuted = activeChatProfile ? mutedMatchIds.includes(activeChatProfile.id) : false;
  const recipientAllowsPhotos = Boolean(activeChatProfile?.allowChatImages);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setShowEmojiPicker(false);
    setPendingPhotoDataUrl(null);
    setPhotoNotice(null);
  }, [activeChatProfile?.id, mobileThreadOpen]);

  useEffect(() => {
    if (!recipientAllowsPhotos && pendingPhotoDataUrl) {
      setPendingPhotoDataUrl(null);
      if (activeChatProfile) {
        setPhotoNotice(
          `${activeChatProfile.name.split(' ')[0]} não aceita receber imagens nas mensagens.`
        );
      }
    }
  }, [recipientAllowsPhotos, pendingPhotoDataUrl, activeChatProfile]);

  useEffect(() => {
    if (!photoNotice) return;
    const timer = window.setTimeout(() => setPhotoNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [photoNotice]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draftMessage, activeChatProfile?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeChatProfile?.id, mobileThreadOpen, pendingPhotoDataUrl]);

  const handlePhotoButtonClick = () => {
    if (!activeChatProfile) return;
    if (!recipientAllowsPhotos) {
      setPendingPhotoDataUrl(null);
      setPhotoNotice(
        `${activeChatProfile.name.split(' ')[0]} definiu no perfil que não aceita receber imagens.`
      );
      return;
    }
    setPhotoNotice(null);
    photoInputRef.current?.click();
  };

  const handlePhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeChatProfile) return;

    if (!recipientAllowsPhotos) {
      setPendingPhotoDataUrl(null);
      setPhotoNotice(
        `${activeChatProfile.name.split(' ')[0]} definiu no perfil que não aceita receber imagens.`
      );
      return;
    }

    try {
      const compressed = await readAndCompressImageFile(file, 1080, 0.82);
      setPendingPhotoDataUrl(compressed);
      setPhotoNotice(null);
      textareaRef.current?.focus();
    } catch {
      setPhotoNotice('Não foi possível carregar a imagem selecionada.');
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftMessage((prev) => `${prev}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? draftMessage.length;
    const end = el.selectionEnd ?? draftMessage.length;
    const nextValue = `${draftMessage.slice(0, start)}${emoji}${draftMessage.slice(end)}`;
    setDraftMessage(nextValue);
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const cursorPos = start + emoji.length;
      textareaRef.current.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const sendCurrentDraft = async () => {
    if (!activeChatProfile || photoBusy) return;
    setShowEmojiPicker(false);

    if (pendingPhotoDataUrl) {
      if (!recipientAllowsPhotos) {
        setPendingPhotoDataUrl(null);
        setPhotoNotice(
          `${activeChatProfile.name.split(' ')[0]} definiu no perfil que não aceita receber imagens.`
        );
        return;
      }
      if (!onSendPhoto) return;
      const caption = draftMessage.trim();
      setPhotoBusy(true);
      setPhotoNotice(null);
      try {
        const ok = await onSendPhoto(activeChatProfile, pendingPhotoDataUrl, caption);
        if (ok) {
          setPendingPhotoDataUrl(null);
          setDraftMessage('');
          if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
          }
        }
      } finally {
        setPhotoBusy(false);
      }
      return;
    }

    if (!draftMessage.trim()) return;
    const text = draftMessage.trim();
    setDraftMessage('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await onSendMessage(activeChatProfile, text);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendCurrentDraft();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendCurrentDraft();
    }
  };

  return (
    <div className="flex-1 min-h-0 max-w-md lg:max-w-5xl mx-auto w-full flex flex-col lg:grid lg:grid-cols-12 gap-6">
      {/* Conversations & Matches List Column */}
      <div
        className={`lg:col-span-5 flex flex-col gap-5 ${
          mobileThreadOpen ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Clean Pill Search */}
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline absolute left-4 pointer-events-none"
          >
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Procurar matches e conversas..."
            className="w-full rounded-2xl bg-black/[0.045] dark:bg-white/[0.07] pl-11 pr-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none transition-all"
          />
        </div>

        {/* Status 24h Compact Notes Row */}
        {onOpenStatus && (
          <section aria-label="Status de 24 horas" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Status 24h
              </h2>
              <button
                type="button"
                onClick={() => onOpenStatus()}
                className="font-label text-[12px] text-kupido-pink hover:underline cursor-pointer"
              >
                {activeStatuses.length > 0 ? `Ver todos (${activeStatuses.length})` : 'Publicar Status'}
              </button>
            </div>
            <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => onOpenStatus()}
                className="flex flex-col items-center gap-1.5 shrink-0 w-14 cursor-pointer group"
              >
                <div className="relative">
                  <div className="p-[2px] rounded-full ring-1 ring-dashed ring-kupido-pink/60 group-hover:scale-[1.04] transition-transform">
                    <ProfileAvatar
                      src={myPhotoUrl}
                      name={myName}
                      className="w-12 h-12 rounded-full"
                    />
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-kupido-pink text-white text-[13px] font-bold flex items-center justify-center ring-2 ring-light-background dark:ring-[#18151D]">
                    +
                  </span>
                </div>
                <span className="font-body text-[11.5px] font-medium text-light-on-surface dark:text-dark-on-surface truncate max-w-full">
                  Teu Status
                </span>
              </button>

              {activeStatuses.slice(0, 10).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onOpenStatus(st.id)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-14 cursor-pointer group"
                >
                  <div className="relative">
                    <div className="p-[2px] rounded-full bg-gradient-to-tr from-kupido-pink to-[#F59E0B] group-hover:scale-[1.04] transition-transform">
                      <ProfileAvatar
                        src={st.authorProfile.photoUrl}
                        name={st.authorProfile.name}
                        className="w-12 h-12 rounded-full border-2 border-light-background dark:border-[#18151D]"
                      />
                    </div>
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white dark:bg-[#231F2B] text-[11px] flex items-center justify-center shadow-xs ring-1 ring-black/[0.08] dark:ring-white/[0.12]"
                      aria-hidden="true"
                    >
                      {st.voiceUrl ? '🎙️' : st.moodEmoji}
                    </span>
                  </div>
                  <span className="font-body text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-full">
                    {st.authorProfile.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Novos Matches Quick Strip */}
        {filteredMatches.length > 0 && (
          <section aria-label="Novos matches" className="flex flex-col gap-2.5">
            <h2 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface px-0.5">
              Novos matches
            </h2>
            <div className="grid grid-cols-4 gap-3">
              {filteredMatches.slice(0, 4).map((m) => {
                const hasUnread = (unreadByMatchId[m.id] || 0) > 0;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatch(m.id)}
                    className="flex flex-col items-center gap-1.5 cursor-pointer group"
                  >
                    <div className="relative">
                      <div
                        className={`p-[2.5px] rounded-full transition-transform group-hover:scale-[1.04] ${
                          hasUnread ? 'bg-kupido-pink' : 'bg-black/[0.08] dark:bg-white/[0.14]'
                        }`}
                      >
                        <ProfileAvatar
                          src={m.photoUrl}
                          name={m.name}
                          className="w-14 h-14 rounded-full border-2 border-light-background dark:border-[#18151D]"
                          textClassName="text-title-md"
                        />
                      </div>
                      {m.isOnline && (
                        <span
                          title="Online agora"
                          className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-light-background dark:ring-[#18151D]"
                        />
                      )}
                    </div>
                    <span className="font-body text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface truncate max-w-full">
                      {m.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Official Kupido Team Channel (Admin Broadcasts & Support) */}
        {onOpenAdminBroadcasts && (
          <button
            type="button"
            onClick={() => onOpenAdminBroadcasts(latestAdminBroadcast?.id)}
            className={`surface-card w-full rounded-[22px] px-4 py-3 flex items-center gap-3 text-left transition-all cursor-pointer ${
              unreadAdminCount > 0
                ? 'ring-2 ring-kupido-pink/35 hover:bg-rose-50/40 dark:hover:bg-rose-950/20'
                : 'hover:bg-light-surface-container-low/70 dark:hover:bg-white/[0.04]'
            }`}
          >
            <div className="relative shrink-0">
              <KupidoLogo className="w-11 h-11 rounded-[14px] shadow-xs" />
              <span
                className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0284C7] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#18151D]"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined material-symbols-filled text-[10px]">
                  verified
                </span>
              </span>
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-headline text-[14.5px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                  Equipa Kupido
                </span>
                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap tabular-nums shrink-0">
                  {latestAdminBroadcast
                    ? formatBroadcastTimestamp(latestAdminBroadcast.createdAt)
                    : 'Oficial'}
                </span>
              </div>
              <p
                className={`font-body text-[13px] truncate ${
                  unreadAdminCount > 0
                    ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {latestAdminBroadcast
                  ? `${ADMIN_MESSAGE_TYPE_META[latestAdminBroadcast.messageType].shortLabel}: ${latestAdminBroadcast.title}`
                  : 'Equipa Kupido'}
              </p>
            </div>
            {unreadAdminCount > 0 ? (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-kupido-pink text-white font-label text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                {unreadAdminCount}
              </span>
            ) : (
              <span className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline shrink-0" aria-hidden="true">
                chevron_right
              </span>
            )}
          </button>
        )}

        {/* Conversation List */}
        <section aria-label="Conversas" className="flex flex-col gap-2.5">
          <h2 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface px-0.5">
            Conversas recentes
          </h2>

          {filteredMatches.length === 0 ? (
            <div className="surface-card rounded-[24px] p-7 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[28px] text-light-outline dark:text-dark-outline" aria-hidden="true">
                chat_bubble_outline
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                {matches.length === 0
                  ? 'Ainda não tem matches. Explore os perfis em Descobrir.'
                  : 'Nenhuma conversa encontrada para essa pesquisa.'}
              </p>
            </div>
          ) : (
            <div className="surface-card rounded-[24px] divide-y divide-black/[0.05] dark:divide-white/[0.08] overflow-hidden">
              {filteredMatches.map((m) => {
                const messagesForMatch = chats[m.id] || [];
                const lastMsg = messagesForMatch[messagesForMatch.length - 1];
                const unread = unreadByMatchId[m.id] || 0;
                const isSelected = activeChatProfile?.id === m.id;
                const isMuted = mutedMatchIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatch(m.id)}
                    className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors duration-state-change cursor-pointer ${
                      isSelected
                        ? 'bg-light-surface-container-low dark:bg-white/[0.08]'
                        : 'hover:bg-light-surface-container-low/70 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <ProfileAvatar
                        src={m.photoUrl}
                        name={m.name}
                        className="w-12 h-12 rounded-full"
                      />
                      {m.isOnline && (
                        <span
                          title="Online agora"
                          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#18151D]"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface truncate inline-flex items-center gap-1.5">
                          <span className="truncate">{m.name.split(' ')[0]}</span>
                          {m.isOnline && (
                            <span className="text-[10.5px] font-label font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                              · Online
                            </span>
                          )}
                          {isMuted && (
                            <span
                              className="material-symbols-outlined text-[14px] text-light-outline dark:text-dark-outline shrink-0"
                              aria-label="Notificações silenciadas"
                            >
                              notifications_off
                            </span>
                          )}
                        </span>
                        <span
                          className={`font-body text-[11.5px] tabular-nums whitespace-nowrap ${
                            unread > 0
                              ? 'text-kupido-pink font-semibold'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {lastMsg?.timestamp || 'Match'}
                        </span>
                      </div>
                      <p
                        className={`font-body text-[13.5px] truncate ${
                          unread > 0
                            ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {getChatMessagePreviewText(lastMsg) ||
                          `Diga olá a ${m.name.split(' ')[0]} em ${m.city}`}
                      </p>
                    </div>
                    {unread > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-kupido-pink text-white font-label text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Chat Thread Column */}
      <section
        aria-label="Conversa ativa"
        className={`flex-1 min-h-[380px] h-[calc(100dvh-146px)] lg:h-[calc(100dvh-140px)] lg:min-h-[540px] lg:max-h-[720px] lg:col-span-7 surface-card-lg rounded-[28px] flex flex-col overflow-hidden ${
          mobileThreadOpen ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {activeChatProfile ? (
          <>
            <div className="relative z-20 shrink-0 px-3.5 sm:px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] bg-white/95 dark:bg-[#18151D]/95 backdrop-blur-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onCloseMobileThread}
                  aria-label="Voltar às conversas"
                  className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-1 rounded-full text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-white/[0.08] shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    arrow_back
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onInspectProfile(activeChatProfile)}
                  aria-label={`Ver perfil de ${activeChatProfile.name}`}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-2xl p-1 -m-1 hover:bg-light-surface-container-low/75 dark:hover:bg-white/[0.06] transition-colors cursor-pointer group"
                >
                  <div className="relative shrink-0">
                    <ProfileAvatar
                      src={activeChatProfile.photoUrl}
                      name={activeChatProfile.name}
                      className="w-10 h-10 rounded-full"
                    />
                    {activeChatProfile.isOnline && (
                      <span
                        title="Online agora"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#18151D]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface truncate group-hover:text-kupido-pink transition-colors">
                        {activeChatProfile.name}
                      </h2>
                      {isActiveMuted && (
                        <span
                          className="material-symbols-outlined text-[15px] text-light-outline dark:text-dark-outline shrink-0"
                          aria-label="Silenciado"
                        >
                          notifications_off
                        </span>
                      )}
                    </div>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {activeChatProfile.isOnline && (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          Online agora ·{' '}
                        </span>
                      )}
                      {activeChatProfile.city} · {activeChatProfile.profession}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0" ref={menuContainerRef}>
                <button
                  type="button"
                  onClick={() => onInspectProfile(activeChatProfile)}
                  aria-label={`Ver perfil de ${activeChatProfile.name.split(' ')[0]}`}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] sm:min-w-0 px-2.5 sm:px-3.5 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    person
                  </span>
                  <span className="hidden sm:inline">Ver perfil</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    aria-label="Opções da conversa"
                    className={`inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors cursor-pointer ${
                      menuOpen
                        ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-white/[0.08] hover:text-light-on-surface dark:hover:text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      more_vert
                    </span>
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      aria-label="Ações da conversa"
                      className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#231F2B] shadow-[0_18px_40px_-8px_rgba(20,18,24,0.28)] ring-1 ring-black/[0.08] dark:ring-white/[0.12] py-1.5 z-40"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onInspectProfile(activeChatProfile);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-3 text-left font-body text-[14px] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                          person
                        </span>
                        <span>Ver perfil completo</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onToggleMute(activeChatProfile);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-3 text-left font-body text-[14px] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                          {isActiveMuted ? 'notifications_active' : 'notifications_off'}
                        </span>
                        <span>{isActiveMuted ? 'Ativar notificações' : 'Silenciar conversa'}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onClearChat(activeChatProfile);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-3 text-left font-body text-[14px] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                          delete_sweep
                        </span>
                        <span>Limpar mensagens</span>
                      </button>

                      <div className="my-1.5 border-t border-black/[0.06] dark:border-white/[0.08]" role="separator" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onUnmatch(activeChatProfile);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-3 text-left font-body text-[14px] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                          heart_broken
                        </span>
                        <span>Desfazer match</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onBlockUser(activeChatProfile);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-3 text-left font-body text-[14px] font-medium text-light-error dark:text-dark-error hover:bg-light-error-container/60 dark:hover:bg-dark-error-container/30 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                          block
                        </span>
                        <span>Bloquear {activeChatProfile.name.split(' ')[0]}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onReportUser(activeChatProfile);
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] flex items-center gap-3 text-left font-body text-[14px] font-medium text-light-error dark:text-dark-error hover:bg-light-error-container/60 dark:hover:bg-dark-error-container/30 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                          flag
                        </span>
                        <span>Denunciar perfil</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-4 flex flex-col gap-2.5 overflow-y-auto no-scrollbar bg-[#FAFAFB] dark:bg-[#121016]">
              {(chats[activeChatProfile.id] || []).length === 0 ? (
                <div className="my-auto text-center py-8 px-4 flex flex-col items-center gap-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-light-surface-variant dark:bg-white/[0.08] text-kupido-pink flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                      waving_hand
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                    Vocês deram match! Envie a primeira mensagem para {activeChatProfile.name.split(' ')[0]}.
                  </p>
                </div>
              ) : (
                  (chats[activeChatProfile.id] || []).map((msg) => {
                    const hasPhoto = Boolean(msg.mediaUrl || msg.mediaExpiresAt || msg.mediaExpired);
                    const photoExpired = hasPhoto
                      ? Boolean(
                          msg.mediaExpired ||
                            !msg.mediaUrl ||
                            isChatPhotoExpired(msg.mediaExpiresAt, msg.createdAtIso, nowTick)
                        )
                      : false;
                    const remainingText = hasPhoto && !photoExpired
                      ? formatChatPhotoRemaining(msg.mediaExpiresAt, msg.createdAtIso, nowTick)
                      : '';

                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[80%] ${
                          hasPhoto && !photoExpired ? 'p-2' : 'px-4 py-2.5'
                        } font-body text-[14.5px] leading-snug ${
                          msg.sender === 'me'
                            ? 'self-end bg-kupido-pink text-white rounded-[20px] rounded-br-[6px] shadow-[0_2px_10px_rgba(20,18,24,0.2)]'
                            : 'self-start bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface rounded-[20px] rounded-bl-[6px] shadow-[0_1px_4px_rgba(20,18,24,0.06)] ring-1 ring-black/[0.04] dark:ring-white/[0.06]'
                        }`}
                      >
                        {hasPhoto && (
                          photoExpired ? (
                            <div
                              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl mb-1 ${
                                msg.sender === 'me'
                                  ? 'bg-white/15 text-white/90'
                                  : 'bg-black/[0.045] dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              <span
                                className="material-symbols-outlined text-[19px] shrink-0"
                                aria-hidden="true"
                              >
                                timer_off
                              </span>
                              <div className="min-w-0">
                                <div className="font-label text-[12.5px] font-semibold leading-tight">
                                  Foto expirada
                                </div>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxPhoto({
                                  url: msg.mediaUrl!,
                                  remaining: remainingText,
                                  caption: msg.text || undefined,
                                })
                              }
                              aria-label="Ampliar foto temporária"
                              className="group relative block w-full overflow-hidden rounded-[14px] bg-black/10 cursor-pointer text-left"
                            >
                              <img
                                src={msg.mediaUrl!}
                                alt={msg.text || 'Foto temporária de 24 horas'}
                                referrerPolicy="no-referrer"
                                className="w-full max-w-[260px] max-h-[260px] object-cover rounded-[14px] transition-transform duration-300 group-hover:scale-[1.02]"
                              />
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 text-white font-label text-[10.5px] font-medium backdrop-blur-sm tabular-nums">
                                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                  schedule
                                </span>
                                <span>24h · {remainingText}</span>
                              </span>
                            </button>
                          )
                        )}

                        {msg.text && (
                          <p
                            className={`text-pretty whitespace-pre-wrap break-words ${
                              hasPhoto && !photoExpired ? 'px-2 pt-2' : ''
                            } ${
                              !hasPhoto && isEmojiOnlyText(msg.text)
                                ? 'text-[30px] leading-tight tracking-wide py-0.5'
                                : ''
                            }`}
                          >
                            {msg.text}
                          </p>
                        )}
                        <span
                          className={`block text-[10.5px] mt-1 tabular-nums ${
                            hasPhoto && !photoExpired ? 'px-2 pb-0.5' : ''
                          } ${
                            msg.sender === 'me'
                              ? 'text-white/75 text-right'
                              : 'text-light-outline dark:text-dark-outline'
                          }`}
                        >
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="shrink-0 px-3 pt-2 pb-1 bg-white dark:bg-[#18151D] border-t border-black/[0.06] dark:border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {icebreakersUnlocked ? (
                <>
                  <span className="inline-flex items-center gap-1 text-[11px] font-label text-kupido-pink shrink-0 pr-1">
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      auto_fix_high
                    </span>
                    <span>Quebra-gelos:</span>
                  </span>
                  {CHAT_VIP_ICEBREAKERS.map((line, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setDraftMessage(line);
                        textareaRef.current?.focus();
                      }}
                      className="shrink-0 px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-white/[0.07] hover:bg-kupido-pink/12 hover:text-kupido-pink font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors max-w-[230px] truncate cursor-pointer"
                      title={line}
                    >
                      {line}
                    </button>
                  ))}
                </>
              ) : onOpenRewardsModal ? (
                <button
                  type="button"
                  onClick={onOpenRewardsModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/[0.04] dark:bg-white/[0.05] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-kupido-pink font-body text-[11.5px] transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    lock
                  </span>
                  <span>Quebra-gelos · Nível 2 (20 pts)</span>
                </button>
              ) : null}
            </div>

            {photoNotice && (
              <div
                role="alert"
                className="shrink-0 mx-3 mt-1.5 px-3.5 py-2 rounded-2xl bg-amber-500/12 dark:bg-amber-400/15 text-amber-900 dark:text-amber-200 ring-1 ring-amber-500/25 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true">
                    hide_image
                  </span>
                  <span className="font-body text-[12.5px] leading-snug">{photoNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoNotice(null)}
                  aria-label="Fechar aviso"
                  className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}

            {pendingPhotoDataUrl && recipientAllowsPhotos && (
              <div className="shrink-0 mx-3 mt-1.5 p-2.5 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.06] ring-1 ring-black/[0.06] dark:ring-white/[0.08] flex items-center gap-3">
                <img
                  src={pendingPhotoDataUrl}
                  alt="Pré-visualização da foto"
                  className="w-14 h-14 rounded-xl object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-label text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px] text-kupido-pink" aria-hidden="true">
                      schedule
                    </span>
                    <span>Foto temporária · 24h</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPhotoDataUrl(null)}
                  disabled={photoBusy}
                  aria-label="Remover foto selecionada"
                  className="w-9 h-9 rounded-full bg-white dark:bg-[#231F2B] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}

            {recipientAllowsPhotos && (
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoFileChange(e)}
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
              />
            )}

            <ChatEmojiPanel
              open={showEmojiPicker}
              onSelectEmoji={handleInsertEmoji}
              onClose={() => setShowEmojiPicker(false)}
            />

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="shrink-0 p-3 pt-1.5 bg-white dark:bg-[#18151D] flex items-end gap-1.5 sm:gap-2"
            >
              <button
                type="button"
                onClick={handlePhotoButtonClick}
                disabled={photoBusy}
                aria-label={
                  recipientAllowsPhotos
                    ? 'Enviar foto temporária (24h)'
                    : `${activeChatProfile.name.split(' ')[0]} não aceita receber imagens`
                }
                title={
                  recipientAllowsPhotos
                    ? 'Enviar foto temporária (expira em 24h)'
                    : `${activeChatProfile.name.split(' ')[0]} não aceita receber imagens`
                }
                className={`relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  recipientAllowsPhotos
                    ? 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface hover:bg-kupido-pink/12 hover:text-kupido-pink'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] text-light-outline dark:text-dark-outline opacity-75 hover:opacity-100'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {recipientAllowsPhotos ? 'add_photo_alternate' : 'hide_image'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                aria-label="Inserir emoji"
                aria-expanded={showEmojiPicker}
                title="Inserir emoji"
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  showEmojiPicker
                    ? 'bg-kupido-pink text-white shadow-xs'
                    : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface hover:bg-kupido-pink/12 hover:text-kupido-pink'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  mood
                </span>
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  pendingPhotoDataUrl
                    ? 'Adicionar legenda opcional...'
                    : `Escreva uma mensagem para ${activeChatProfile.name.split(' ')[0]}...`
                }
                className="flex-1 resize-none rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-4 py-2.5 min-h-[44px] max-h-[128px] overflow-y-auto no-scrollbar font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none leading-snug break-words transition-all"
              />
              <button
                type="submit"
                disabled={photoBusy}
                aria-label={pendingPhotoDataUrl ? 'Enviar foto' : 'Enviar mensagem'}
                className="w-11 h-11 rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink flex items-center justify-center shrink-0 hover:opacity-90 active:scale-95 transition-all cursor-pointer shadow-xs disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {photoBusy ? 'hourglass_top' : 'arrow_upward'}
                </span>
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2">
            <span className="material-symbols-outlined text-[30px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              forum
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Selecione um match para iniciar uma conversa.
            </p>
          </div>
        )}
      </section>

      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualizar foto temporária"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg flex flex-col items-center gap-3"
          >
            <div className="w-full flex items-center justify-between text-white">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 font-label text-[12px] tabular-nums">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  schedule
                </span>
                <span>Foto temporária · expira em {lightboxPhoto.remaining}</span>
              </span>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Fechar foto"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || 'Foto temporária'}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75dvh] object-contain rounded-2xl bg-black/40"
            />
            {lightboxPhoto.caption && (
              <p className="font-body text-body-md text-white/95 text-center px-3">
                {lightboxPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
