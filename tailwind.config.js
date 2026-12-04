/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    // Bahi-khata at night: square-ish corners only (max 4px), plus `full` for the mic seal.
    borderRadius: {
      none: '0',
      sm: '2px',
      DEFAULT: '2px',
      md: '4px',
      full: '9999px',
    },
    extend: {
      colors: {
        ink: 'var(--ink)',
        surface: 'var(--surface)',
        tape: 'var(--tape)',
        rule: 'var(--rule)',
        'rule-strong': 'var(--rule-strong)',
        paper: 'var(--paper)',
        muted: 'var(--muted)',
        neel: 'var(--neel)',
        'neel-deep': 'var(--neel-deep)',
        sindoor: 'var(--sindoor)',
        'sindoor-tx': 'var(--sindoor-tx)',
        tulsi: 'var(--tulsi)',
        amber: 'var(--amber)',
      },
      fontFamily: {
        serif: ['"Fraunces Variable"', 'Georgia', 'serif'],
        sans: ['"Hanken Grotesk"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        deva: ['"Noto Sans Devanagari"', '"Hanken Grotesk"', 'sans-serif'],
      },
      boxShadow: {
        edge: '2px 2px 0 0 var(--rule-strong)',
        'edge-neel': '2px 2px 0 0 var(--neel-deep)',
        none: 'none',
      },
      screens: {
        xs: '380px',
      },
    },
  },
  plugins: [],
};
