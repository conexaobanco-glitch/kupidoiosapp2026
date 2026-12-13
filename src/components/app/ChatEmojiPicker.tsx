import { useEffect, useRef, useState } from 'react';

interface EmojiCategory {
  id: string;
  icon: string;
  label: string;
  emojis: string[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'populares',
    icon: '❤️',
    label: 'Populares',
    emojis: [
      '❤️', '😍', '😘', '🥰', '😂', '🤣', '😊', '😉',
      '🔥', '✨', '🌹', '🫶', '🙈', '🥳', '😎', '🙌',
      '💕', '🤩', '😇', '🤗', '💬', '☕', '🎶', '🥂',
    ],
  },
  {
    id: 'rostos',
    icon: '😊',
    label: 'Expressões',
    emojis: [
      '😀', '😄', '😁', '😆', '😅', '😂', '🤣', '🥹',
      '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰',
      '😘', '😗', '😙', '😚', '😋', '😛', '😜', '🤪',
      '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒',
      '😔', '😟', '😕', '🙁', '🥺', '😢', '😭', '😤',
      '😳', '🥵', '🥶', '😱', '🤗', '🤔', '🤭', '🤫',
    ],
  },
  {
    id: 'amor',
    icon: '💘',
    label: 'Amor',
    emojis: [
      '❤️', '🩷', '🧡', '💛', '💚', '💙', '🩵', '💜',
      '🖤', '🤍', '🤎', '❤️‍🔥', '💓', '💗', '💖', '💘',
      '💝', '💞', '💕', '💌', '💋', '🫶', '💑', '🌹',
      '🌷', '💐', '🦋', '💫', '✨', '🌙', '⭐', '🔥',
    ],
  },
  {
    id: 'gestos',
    icon: '👋',
    label: 'Gestos',
    emojis: [
      '👋', '🤚', '✋', '👌', '🤌', '✌️', '🤞', '🫶',
      '🤟', '🤘', '🤙', '👍', '👎', '👏', '🙌', '🙏',
      '🤝', '💪', '👀', '💃', '🕺', '🎉', '🎊', '🏆',
    ],
  },
  {
    id: 'planos',
    icon: '☕',
    label: 'Planos',
    emojis: [
      '☕', '🍹', '🍷', '🥂', '🍻', '🍕', '🍔', '🍣',
      '🍰', '🍫', '🍿', '🎬', '🎵', '🎧', '🎤', '🎮',
      '🏖️', '🌅', '🌆', '🚗', '✈️', '⚽', '🎁', '📸',
    ],
  },
];

const RECENT_EMOJIS_KEY = 'kupido_recent_emojis';

function loadRecentEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 12)
      : [];
  } catch {
    return [];
  }
}

function saveRecentEmoji(emoji: string): string[] {
  const current = loadRecentEmojis().filter((e) => e !== emoji);
  const next = [emoji, ...current].slice(0, 12);
  try {
    window.localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function isEmojiOnlyText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Strip emoji variation selectors, ZWJ, skin tones, and common emoji ranges
  const withoutSpaces = trimmed.replace(/\s+/g, '');
  if (!withoutSpaces) return false;
  try {
    const emojiRegex = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]+$/u;
    if (!emojiRegex.test(withoutSpaces)) return false;
    const segments = Array.from(withoutSpaces);
    return segments.length >= 1 && segments.length <= 8;
  } catch {
    return false;
  }
}

interface ChatEmojiPanelProps {
  open: boolean;
  onSelectEmoji: (emoji: string) => void;
  onClose: () => void;
  accentTone?: 'pink' | 'teal';
}

export function ChatEmojiPanel({
  open,
  onSelectEmoji,
  onClose,
  accentTone = 'pink',
}: ChatEmojiPanelProps) {
  const [activeCategory, setActiveCategory] = useState<string>('populares');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const currentCat =
    EMOJI_CATEGORIES.find((c) => c.id === activeCategory) || EMOJI_CATEGORIES[0];

  const handlePick = (emoji: string) => {
    setRecentEmojis(saveRecentEmoji(emoji));
    onSelectEmoji(emoji);
  };

  const activePillClass =
    accentTone === 'teal'
      ? 'bg-teal-600 text-white shadow-xs'
      : 'bg-kupido-pink text-white shadow-xs';

  return (
    <div
      ref={panelRef}
      role="region"
      aria-label="Seletor de emojis"
      className="shrink-0 mx-3 mb-1.5 rounded-2xl bg-light-surface-container-low dark:bg-[#231F2B] ring-1 ring-black/[0.06] dark:ring-white/[0.1] shadow-sm overflow-hidden"
    >
      <div className="flex items-center justify-between gap-1 px-2.5 pt-2 pb-1.5 border-b border-black/[0.05] dark:border-white/[0.08] overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1">
          {EMOJI_CATEGORIES.map((cat) => {
            const active = cat.id === currentCat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2.5 py-1 rounded-full font-label text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? activePillClass
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                }`}
              >
                <span aria-hidden="true">{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar emojis"
          className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-black/[0.06] dark:hover:bg-white/[0.1] shrink-0 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            close
          </span>
        </button>
      </div>

      <div className="p-2.5 max-h-[172px] overflow-y-auto no-scrollbar flex flex-col gap-2">
        {recentEmojis.length > 0 && currentCat.id === 'populares' && (
          <div className="flex flex-col gap-1">
            <span className="font-label text-[10.5px] uppercase tracking-wider text-light-outline dark:text-dark-outline px-1">
              Usados recentemente
            </span>
            <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
              {recentEmojis.map((emoji) => (
                <button
                  key={`recent-${emoji}`}
                  type="button"
                  onClick={() => handlePick(emoji)}
                  aria-label={`Inserir emoji ${emoji}`}
                  className="h-9 rounded-xl bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.14] hover:scale-110 active:scale-95 transition-transform flex items-center justify-center text-[20px] cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
          {currentCat.emojis.map((emoji) => (
            <button
              key={`${currentCat.id}-${emoji}`}
              type="button"
              onClick={() => handlePick(emoji)}
              aria-label={`Inserir emoji ${emoji}`}
              className="h-9 rounded-xl bg-white/75 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.14] hover:scale-110 active:scale-95 transition-transform flex items-center justify-center text-[20px] cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
