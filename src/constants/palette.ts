/**
 * Colours for things Tailwind classes can't reach: icon colours and inline styles.
 * Keep these in step with the `dark:` classes used on screens.
 *
 * Page         bg-[#F4F6F9]  / dark:bg-slate-950
 * Card         bg-white      / dark:bg-slate-900
 * Raised fill  bg-slate-100  / dark:bg-slate-800
 * Border       border-slate-100 / dark:border-slate-800
 * Main text    text-slate-800 / dark:text-slate-100
 * Muted text   text-slate-500 / dark:text-slate-400
 */
export const palette = {
  light: {
    page: '#F4F6F9',
    card: '#FFFFFF',
    border: '#F1F5F9',
    /** Strong icons, such as a back arrow. */
    iconStrong: '#1E293B',
    /** Everyday icons. */
    icon: '#64748B',
    /** Faint icons, such as chevrons and search glyphs. */
    iconFaint: '#94A3B8',
    placeholder: '#94A3B8',
    skeleton: '#E2E8F0',
    tabInactiveIcon: '#94A3B8',
    tabInactiveLabel: '#64748B',
    shadow: '#64748B',
    /** Fills for chips, inputs and dashed boxes. */
    fill: '#F1F5F9',
    fillSoft: '#F8FAFC',
    outline: '#E2E8F0',
    outlineStrong: '#CBD5E1',
    text: '#1E293B',
    textMedium: '#475569',
  },
  dark: {
    page: '#020617',
    card: '#0F172A',
    border: '#1E293B',
    iconStrong: '#F1F5F9',
    icon: '#94A3B8',
    iconFaint: '#64748B',
    placeholder: '#64748B',
    skeleton: '#1E293B',
    tabInactiveIcon: '#64748B',
    tabInactiveLabel: '#94A3B8',
    shadow: '#000000',
    fill: '#1E293B',
    fillSoft: '#0F172A',
    outline: '#334155',
    outlineStrong: '#475569',
    text: '#F1F5F9',
    textMedium: '#CBD5E1',
  },
} as const;

export type Palette = { [K in keyof (typeof palette)['light']]: string };
