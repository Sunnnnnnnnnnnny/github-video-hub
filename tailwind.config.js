/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    screens: {
      xs: '360px',
      sm: '600px',
      md: '900px',
      lg: '1024px',
      xl: '1280px',
    },
    extend: {
      colors: {
        bg: 'var(--gvh-bg)',
        surface: {
          DEFAULT: 'var(--gvh-surface)',
          2: 'var(--gvh-surface-2)',
          3: 'var(--gvh-surface-3)',
        },
        border: {
          DEFAULT: 'var(--gvh-border)',
          control: 'var(--gvh-border-control)',
          strong: 'var(--gvh-border-strong)',
        },
        text: {
          DEFAULT: 'var(--gvh-text)',
          secondary: 'var(--gvh-text-secondary)',
          muted: 'var(--gvh-text-muted)',
          'on-brand': 'var(--gvh-text-on-brand)',
          inverse: 'var(--gvh-text-inverse)',
        },
        brand: {
          DEFAULT: 'var(--gvh-brand)',
          strong: 'var(--gvh-brand-strong)',
          hover: 'var(--gvh-brand-hover)',
          pressed: 'var(--gvh-brand-pressed)',
          soft: 'var(--gvh-brand-soft)',
        },
        success: 'var(--gvh-success)',
        warning: 'var(--gvh-warning)',
        danger: 'var(--gvh-danger)',
        'danger-strong': 'var(--gvh-danger-strong)',
        info: 'var(--gvh-info)',
      },
      spacing: {
        touch: '44px',
        nav: '56px',
        topbar: '56px',
      },
      minWidth: {
        touch: '44px',
      },
      minHeight: {
        touch: '44px',
      },
      borderRadius: {
        xs: 'var(--gvh-radius-xs)',
        sm: 'var(--gvh-radius-sm)',
        md: 'var(--gvh-radius-md)',
        lg: 'var(--gvh-radius-lg)',
        xl: 'var(--gvh-radius-xl)',
      },
      boxShadow: {
        sm: 'var(--gvh-shadow-sm)',
        md: 'var(--gvh-shadow-md)',
        lg: 'var(--gvh-shadow-lg)',
        player: 'var(--gvh-shadow-player)',
        focus: 'var(--gvh-focus-ring)',
        'focus-inset': 'var(--gvh-focus-ring-inset)',
      },
      transitionDuration: {
        instant: 'var(--gvh-dur-instant)',
        fast: 'var(--gvh-dur-fast)',
        base: 'var(--gvh-dur-base)',
        slow: 'var(--gvh-dur-slow)',
      },
      transitionTimingFunction: {
        standard: 'var(--gvh-ease-standard)',
        decelerate: 'var(--gvh-ease-decelerate)',
        accelerate: 'var(--gvh-ease-accelerate)',
        linear: 'var(--gvh-ease-linear)',
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '16px', fontWeight: '500' }],
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['14px', { lineHeight: '20px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['18px', { lineHeight: '26px', fontWeight: '600' }],
        xl: ['20px', { lineHeight: '28px', fontWeight: '600' }],
        '2xl': ['24px', { lineHeight: '32px', fontWeight: '700' }],
        '3xl': ['30px', { lineHeight: '38px', fontWeight: '700' }],
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Noto Sans SC"',
          'sans-serif',
        ],
      },
      zIndex: {
        sticky: '10',
        bottomnav: '20',
        sidebar: '30',
        player: '40',
        toast: '50',
        sheet: '60',
        dialog: '70',
        'player-controls': '80',
      },
      keyframes: {
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        spin: {
          to: { transform: 'rotate(360deg)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1400ms linear infinite',
        spinner: 'spin 1000ms linear infinite',
      },
    },
  },
  plugins: [],
};
