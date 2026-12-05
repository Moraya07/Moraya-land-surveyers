import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px' },
    extend: {
      // Colours are exposed as `rgb(var(--x-rgb) / <alpha-value>)` so that
      // opacity modifiers such as `bg-surface/90` or `bg-primary/10` work.
      colors: {
        page: 'rgb(var(--page-rgb) / <alpha-value>)',
        surface: 'rgb(var(--bg-rgb) / <alpha-value>)',
        line: 'rgb(var(--border-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        muted: 'rgb(var(--muted-rgb) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--primary-rgb) / <alpha-value>)',
          h: 'rgb(var(--primary-h-rgb) / <alpha-value>)',
          hover: 'rgb(var(--primary-h-rgb) / <alpha-value>)',
          soft: 'rgb(var(--primary-rgb) / 0.1)'
        },
        ok: 'rgb(var(--ok-rgb) / <alpha-value>)',
        'ok-soft': 'rgb(var(--ok-bg-rgb) / <alpha-value>)',
        warn: 'rgb(var(--warn-rgb) / <alpha-value>)',
        'warn-soft': 'rgb(var(--warn-bg-rgb) / <alpha-value>)',
        bad: 'rgb(var(--bad-rgb) / <alpha-value>)',
        'bad-soft': 'rgb(var(--bad-bg-rgb) / <alpha-value>)',
        info: 'rgb(var(--info-rgb) / <alpha-value>)',
        'info-soft': 'rgb(var(--info-bg-rgb) / <alpha-value>)',
        'neutral-soft': 'rgb(var(--neutral-bg-rgb) / <alpha-value>)'
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        pop: 'var(--shadow-pop)'
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)'
      },
      fontSize: {
        xs: ['var(--fs-xs)', { lineHeight: '1.45' }],
        sm: ['var(--fs-sm)', { lineHeight: '1.45' }],
        base: ['var(--fs-base)', { lineHeight: '1.45' }],
        md: ['var(--fs-md)', { lineHeight: '1.45' }],
        lg: ['var(--fs-lg)', { lineHeight: '1.45' }],
        xl: ['var(--fs-xl)', { lineHeight: '1.45' }],
        '2xl': ['var(--fs-2xl)', { lineHeight: '1.45' }]
      },
      keyframes: {
        'sheet-up': {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' }
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' }
        },
        'dialog-pop': {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' }
        }
      },
      animation: {
        'sheet-up': 'sheet-up 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        'fade-in': 'fade-in 180ms ease-out',
        'dialog-pop': 'dialog-pop 160ms ease-out'
      }
    }
  },
  plugins: []
};

export default config;