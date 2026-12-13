interface ProfileAvatarProps {
  src: string | null | undefined;
  name: string;
  className?: string;
  textClassName?: string;
}

export function ProfileAvatar({
  src,
  name,
  className = 'w-10 h-10 rounded-full',
  textClassName = 'text-label-md',
}: ProfileAvatarProps) {
  const initial = (name || 'K').trim().charAt(0).toUpperCase();

  return (
    <div
      className={`overflow-hidden bg-light-surface-container dark:bg-white/[0.08] flex items-center justify-center shrink-0 ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
      ) : (
        <span className={`font-headline text-light-primary select-none ${textClassName}`}>
          {initial}
        </span>
      )}
    </div>
  );
}
