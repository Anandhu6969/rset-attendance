import type { SVGProps } from 'react';

/**
 * The app's own glyph set: 24px grid, 1.6 stroke, round ends, open geometric forms,
 * with a solid "now" dot where a glyph points at a moment. Drawn for this app only.
 */
const paths = {
  // Navigation
  today: (
    <>
      <path d="M19.2 9.4A7.8 7.8 0 1 1 14.6 4.6" />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
      <path d="M17.6 4.2v3.4h3.4" />
    </>
  ),
  bubbles: (
    <>
      <circle cx="9" cy="14.2" r="5.4" />
      <circle cx="16.6" cy="7.4" r="3.3" />
      <circle cx="18" cy="16.6" r="2.2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.8" y="5.2" width="16.4" height="15" rx="3.4" />
      <path d="M8.6 3.2v3.6M15.4 3.2v3.6" />
      <circle cx="8.4" cy="11.6" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="11.6" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.6" cy="11.6" r="1" fill="currentColor" stroke="none" />
      <circle cx="8.4" cy="15.6" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="15.6" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  timetable: <path d="M4 6.5h8.5M15.5 6.5H20M4 12h4.5M11.5 12H20M4 17.5h11M18 17.5h2" />,
  dial: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 12l4.3-4.3" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
      <path d="M12 4v1.6M4 12h1.6M18.4 12H20" />
    </>
  ),
  // Actions
  check: <path d="M5.4 12.6l4.1 4L18.6 7.4" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  plus: <path d="M12 5.2v13.6M5.2 12h13.6" />,
  minus: <path d="M5.2 12h13.6" />,
  arrowRight: <path d="M4.8 12h14.4M13.6 6.4l5.6 5.6-5.6 5.6" />,
  arrowLeft: <path d="M19.2 12H4.8M10.4 6.4L4.8 12l5.6 5.6" />,
  arrowUpRight: <path d="M7.2 16.8l9.6-9.6M9 7.2h7.8V15" />,
  arrowDownRight: <path d="M7.2 7.2l9.6 9.6M16.8 9v7.8H9" />,
  swap: <path d="M8.4 19V5M4.8 8.6L8.4 5 12 8.6M15.6 5v14M12 15.4l3.6 3.6 3.6-3.6" />,
  holiday: <path d="M3.5 17.5h17M7 17.5a5 5 0 0 1 10 0M12 6.4v2.2M5.7 9.4l1.5 1.5M18.3 9.4l-1.5 1.5M6.5 20.5h11" />,
  pause: <path d="M9.4 6.8v10.4M14.6 6.8v10.4" />,
  trash: <path d="M4.8 7h14.4M9.8 7V4.8h4.4V7M6.9 7l.9 12.2h8.4L17.1 7M10.4 11v4.6M13.6 11v4.6" />,
  download: <path d="M12 4v10.4M7.8 10.6l4.2 4.2 4.2-4.2M4.8 15.6v3.6h14.4v-3.6" />,
  upload: <path d="M12 14.8V4.4M7.8 8.6L12 4.4l4.2 4.2M4.8 15.6v3.6h14.4v-3.6" />,
  copy: (
    <>
      <rect x="8.4" y="8.4" width="11.2" height="11.2" rx="2.6" />
      <path d="M15.6 5.8a2 2 0 0 0-2-1.4H6.4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 1.4 1.9" />
    </>
  ),
  pencil: <path d="M5 19l1-4.2L15.6 5.2a2.1 2.1 0 0 1 3 3L9 17.8 5 19zM13.8 7l3 3" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.6v5.2" />
      <circle cx="12" cy="16.1" r="1.05" fill="currentColor" stroke="none" />
    </>
  ),
  logout: <path d="M10.4 4.8H6.6a1.8 1.8 0 0 0-1.8 1.8v10.8a1.8 1.8 0 0 0 1.8 1.8h3.8M14.4 8l4 4-4 4M18.4 12H9.6" />,
  cloudOff: <path d="M4 4l16 16M9.2 6.4A5.6 5.6 0 0 1 17.4 10a3.8 3.8 0 0 1 2.4 6M15.8 18H7.4a4.2 4.2 0 0 1-1.6-8.1" />,
  sync: <path d="M19.4 11a7.4 7.4 0 0 0-13.3-3.6M4.6 13a7.4 7.4 0 0 0 13.3 3.6M5.6 4.2v3.6h3.6M18.4 19.8v-3.6h-3.6" />,
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, strokeWidth = 1.6, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}

/** Google's own mark, required on a "Continue with Google" button. */
export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
