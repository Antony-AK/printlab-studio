/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#141416',
        charcoal: {
          800: '#1E1E22',
          700: '#27272C',
          600: '#35353C'
        },
        'stone-warm': '#F4F1EA',
        surface: '#FAF8F4',
        border: '#E2DDD3',
        amber: {
          500: '#F59E0B',
          600: '#D97706',
          700: '#B45309'
        }
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      }
    }
  },
  plugins: []
};
