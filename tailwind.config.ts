import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0e1013',
        bg2: '#15181d',
        bg3: '#16191e',
        bg4: '#1e2329',
        gold: { DEFAULT: '#f0c75c', 2: '#f3cf68', 3: '#cf9a26' },
        green: { DEFAULT: '#4ade80' },
        red: { DEFAULT: '#f87171' },
        text: { DEFAULT: '#eef1f3', 2: '#8a949d', 3: '#4a5260' },
        border: 'rgba(255,255,255,.08)',
      },
      fontFamily: {
        sans: ['Manrope', 'sans-serif'],
        condensed: ['"Saira Condensed"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
