import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px' },
    extend: {
      colors: {
        page: 'var(--page)',
        surface: 'var(--bg)',
        line: 'var(--border)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        primary: { DEFAULT: 'var(--primary)', h: 'var(--primary-h)' },
        ok: 'var(--ok)',
        'ok-soft': 'var(--ok-bg)',
        warn: 'var(--warn)',
        'warn-soft': 'var(--warn-bg)',
        bad: 'var(--bad)',
        'bad-soft': 'var(--bad-bg)',
        info: 'var(--info)',
        'info-soft': 'var(--info-bg)',
        'neutral-soft': 'var(--neutral-bg)'
      },
      fontFamily: {
        sans: ['Public Sans', 'Noto Sans Devanagari', 'system-ui', 'sans-serif']
      },
      borderRadius: { sm: '4px', DEFAULT: '6px', lg: '8px' },
      fontSize: {
        xs: ['11px', { lineHeight: '1.45' }],
        sm: ['12px', { lineHeight: '1.45' }],
        base: ['13px', { lineHeight: '1.45' }],
        md: ['14px', { lineHeight: '1.45' }],
        lg: ['16px', { lineHeight: '1.45' }],
        xl: ['20px', { lineHeight: '1.45' }],
        '2xl': ['24px', { lineHeight: '1.45' }]
      }
    }
  },
  plugins: []
};

export default config;