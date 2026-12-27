import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#f8fafc',
        surface: '#ffffff',
        ink: '#0f172a',
        muted: '#64748b',
        border: '#e2e8f0',
        brand: {
          DEFAULT: '#1d4ed8',
          hover: '#1e40af',
          soft: '#eff6ff',
        },
        fixed: '#0f172a',
        flexible: '#0369a1',
        warning: '#b45309',
        danger: '#b91c1c',
      },
    },
  },
  plugins: [],
};

export default config;
