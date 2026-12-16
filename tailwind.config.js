/** @type {import('tailwindcss').Config} */
// Tokeni dizajn sistema v3 "živi tehnički crtež". Vidi DESIGN.md, poglavlje 4.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        scene: '#2B2F32',
        bg: '#2B2F32',
        panel: '#1B1E20',
        raised: '#25292C',
        hover: '#2E3336',
        ink: '#E6E8E8',
        'ink-2': '#A3A9AC',
        'ink-3': '#838A8E',
        amber: '#E9A23B', // samo aktivna kontrola; kao upozorenje uvijek uz znak trougla
        supply: '#FF6A3D',
        ret: '#4AA8FF',
        ok: '#6FBF95',
        warn: '#E9A23B',
        crit: '#F0524A',
      },
      fontFamily: {
        sans: ['"Barlow Semi Condensed"', 'Bahnschrift', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'], // samo formule
      },
      borderColor: { line: '#383D41', line2: '#4B5155' },
      backgroundColor: { line: '#383D41' },
      borderRadius: { DEFAULT: '0', sm: '0', md: '0' },
      // samo četiri veličine
      fontSize: { s1: ['12px', '16px'], s2: ['14px', '20px'], s3: ['18px', '24px'], s4: ['28px', '32px'] },
    },
  },
  plugins: [],
};
