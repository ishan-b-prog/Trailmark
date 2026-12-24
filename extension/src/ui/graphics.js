/**
 * Trailmark — Calm Botanical & Trail Inline SVG Graphics
 * Zero external requests. Adapts cleanly to Light and Dark mode via CSS variables.
 */

export const graphics = {
  /** Subtle horizontal decorative trail banner for empty / overview areas */
  heroTrail: () => `
    <svg class="graphic-hero" viewBox="0 0 640 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M0 92 C140 50, 260 112, 410 68 C510 38, 575 56, 640 30 L640 120 L0 120 Z" fill="var(--accent-soft)" opacity="0.7"/>
      <path d="M0 104 C170 76, 310 118, 470 82 C550 64, 600 72, 640 58 L640 120 L0 120 Z" fill="var(--surface-3)" opacity="0.6"/>
      <path d="M40 84 C160 44, 285 98, 430 56 C520 30, 568 42, 608 26" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round" opacity="0.65"/>
      <circle cx="40" cy="84" r="5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.2"/>
      <circle cx="242" cy="70" r="4.5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/>
      <circle cx="430" cy="56" r="5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.2"/>
      <circle cx="608" cy="26" r="6" fill="var(--accent)"/>
      <circle cx="608" cy="26" r="11" stroke="var(--accent)" stroke-width="1.5" opacity="0.28"/>
      <!-- Soft botanical leaf accents -->
      <path d="M126 62 C118 46, 134 38, 142 52 C136 58, 130 61, 126 62Z" fill="var(--accent)" opacity="0.18"/>
      <path d="M518 44 C512 28, 528 22, 535 36 C529 41, 522 43, 518 44Z" fill="var(--accent)" opacity="0.22"/>
    </svg>
  `,

  /** Empty Saved Workspaces illustration */
  emptySaved: () => `
    <svg width="160" height="104" viewBox="0 0 160 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="20" y="28" width="120" height="62" rx="12" fill="var(--accent-soft)"/>
      <rect x="34" y="18" width="92" height="58" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
      <path d="M48 34 H92" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
      <path d="M48 46 H108" stroke="var(--border-strong)" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M48 56 H84" stroke="var(--border-strong)" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="116" cy="24" r="11" fill="var(--accent)"/>
      <path d="M111.5 24 L114.5 27 L120.5 21" stroke="var(--primary-text)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `,

  /** Empty Live Tabs illustration */
  emptyTabs: () => `
    <svg width="160" height="104" viewBox="0 0 160 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="80" cy="54" r="38" fill="var(--accent-soft)"/>
      <path d="M36 74 C60 40, 92 78, 124 34" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 5"/>
      <circle cx="36" cy="74" r="5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/>
      <circle cx="80" cy="56" r="5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/>
      <circle cx="124" cy="34" r="6" fill="var(--accent)"/>
    </svg>
  `,

  /** Empty Compare illustration */
  emptyCompare: () => `
    <svg width="160" height="104" viewBox="0 0 160 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="22" y="24" width="52" height="62" rx="10" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5"/>
      <rect x="86" y="18" width="52" height="68" rx="10" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.5"/>
      <path d="M34 40 H62" stroke="var(--border-strong)" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M34 52 H56" stroke="var(--border-strong)" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M98 34 H126" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M98 46 H120" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
      <circle cx="112" cy="68" r="8" fill="var(--accent)"/>
      <path d="M108.5 68 L111 70.5 L115.5 65.5" stroke="var(--primary-text)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `,

  /** Error illustration */
  errorState: () => `
    <svg width="84" height="64" viewBox="0 0 84 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="42" cy="32" r="26" fill="var(--red-soft)"/>
      <path d="M42 20 V35" stroke="var(--red)" stroke-width="3" stroke-linecap="round"/>
      <circle cx="42" cy="43" r="2.2" fill="var(--red)"/>
    </svg>
  `
};
