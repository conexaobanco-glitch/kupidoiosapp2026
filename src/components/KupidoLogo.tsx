import { useId } from 'react';

interface KupidoLogoProps {
  className?: string;
}

export function KupidoLogo({ className = 'w-12 h-12' }: KupidoLogoProps) {
  const gradId = useId();

  return (
    <div className={`${className} overflow-hidden shrink-0`} aria-hidden="true">
      <svg viewBox="0 0 100 100" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF005E" />
            <stop offset="50%" stopColor="#D400A5" />
            <stop offset="100%" stopColor="#8000FF" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" rx="28" fill={`url(#${gradId})`} />
        <path
          d="M34 25C34 23.3431 35.3431 22 37 22H43.5C45.1569 22 46.5 23.3431 46.5 25V44.8L60.2 24.1C61.1 22.8 62.6 22 64.2 22H70.8C73 22 74.2 24.5 72.9 26.2L56.8 48.2L74.2 73.7C75.5 75.5 74.2 78 72 78H64.8C63.2 78 61.7 77.2 60.8 75.8L46.5 54V75C46.5 76.6569 45.1569 78 43.5 78H37C35.3431 78 34 76.6569 34 75V25Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
}
