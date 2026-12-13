/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0A0B0D',
        panel: '#101216',
        raised: '#161A1F',
        hover: '#1C2026',
        ink: '#E9E6DF',
        'ink-2': '#8C919A',
        'ink-3': '#565B64',
        amber: '#F2A93B',
        supply: '#FF5B2E',
        ret: '#2E9BFF',
        ok: '#58B88A',
        warn: '#F2A93B',
        crit: '#FF3D3D',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderColor: { line: 'rgba(255,255,255,0.07)', line2: 'rgba(255,255,255,0.12)' },
      borderRadius: { DEFAULT: '2px', sm: '2px', md: '3px' },
      fontSize: { '2xs': ['10.5px', '14px'], xs: ['11.5px', '16px'], sm: ['12.5px', '18px'] },
    },
  },
  plugins: [],
};
