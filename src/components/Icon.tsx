import type { CSSProperties } from "react";
export function Icon({
  name,
  size = 24,
  style,
}: {
  name: string;
  size?: number;
  style?: CSSProperties;
}) {
  const paths: Record<string, React.ReactNode> = {
    tracks: <><path d="M3 14v-2a9 9 0 0 1 18 0v2" /><rect x="3" y="12" width="4.5" height="8" rx="1.5" /><rect x="16.5" y="12" width="4.5" height="8" rx="1.5" /></>,
    ear: <path d="M5 10a7 7 0 1 1 14 0c0 4.5-4.2 5-5 8.4a4.2 4.2 0 0 1-8.3-.8M9 10a3 3 0 1 1 6 0c0 2.5-3 3-3 5" />,
    strings: <><path d="M3 5h18M3 12h18M3 19h18" /><path d="M7 3v4m9 3v4m-6 3v4" strokeWidth="3" /></>,
    drums: <><ellipse cx="12" cy="8" rx="8" ry="3" /><path d="M4 8v9c0 4 16 4 16 0V8M4 12l5 7 6-8 5 6M3 2l12 5M21 2l-6 5" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    unlock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 7.5-2M12 14v3" /></>,
    progression: <><rect x="3" y="5" width="5" height="14" rx="1" /><rect x="10" y="8" width="5" height="11" rx="1" /><rect x="17" y="3" width="4" height="16" rx="1" /></>,
    chords: (
      <>
        <path d="M5 4v16M10 4v16M15 4v16M20 4v16M5 7h15M5 12h15M5 17h15" />
        <circle cx="10" cy="9.5" r="1.7" fill="currentColor" />
        <circle cx="15" cy="14.5" r="1.7" fill="currentColor" />
      </>
    ),
    metronome: (
      <>
        <path d="m9 3-5 18h16L15 3ZM7 16h10M12 16l6-12" />
        <circle cx="16" cy="8" r="1.5" fill="currentColor" />
      </>
    ),
    tuner: (
      <>
        <path d="M3 10v4M7 6v12M12 3v18M17 6v12M21 10v4" />
      </>
    ),
    transpose: (
      <>
        <path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4" />
      </>
    ),
    scales: (
      <>
        <path d="M3 6h18M3 12h18M3 18h18M7 4v16M13 4v16M19 4v16" />
        <circle cx="10" cy="6" r="2" fill="currentColor" />
        <circle cx="16" cy="12" r="2" fill="currentColor" />
        <circle cx="4" cy="18" r="2" fill="currentColor" />
      </>
    ),
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    expand: <path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6" />,
    collapse: <path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6" />,
    chevron: <path d="m8 10 4 4 4-4" />,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      {paths[name] ?? paths.arrow}
    </svg>
  );
}
