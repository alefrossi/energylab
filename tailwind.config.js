/** @type {import('tailwindcss').Config} */
// Tokeni dizajn sistema v3 "živi tehnički crtež". Vidi DESIGN.md, poglavlje 4.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        scene: '#20262A',
        bg: '#20262A',
        panel: '#171B1E',
        raised: '#1E2428',
        hover: '#283035',
        ink: '#E9ECED',
        'ink-2': '#A7B0B5',
        'ink-3': '#87929A',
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
      borderColor: { line: '#30383D', line2: '#434D53' },
      backgroundColor: { line: '#30383D' },
      borderRadius: { DEFAULT: '0', sm: '0', md: '0' },
      // samo četiri veličine
      fontSize: { s1: ['12px', '16px'], s2: ['14px', '20px'], s3: ['18px', '24px'], s4: ['28px', '32px'] },
    },
  },
  plugins: [],
};
