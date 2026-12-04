import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef5f5',
          100: '#d9e8ea',
          200: '#b5d1d5',
          300: '#8ab4bb',
          400: '#5c939c',
          500: '#3f8290',
          600: '#2f7484',
          700: '#285f6e',
          800: '#244c58',
          900: '#213e52',
          950: '#16282f',
        },
        ink: {
          DEFAULT: '#0b1220',
          soft: '#475569',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.08), 0 4px 16px rgba(15, 23, 42, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
