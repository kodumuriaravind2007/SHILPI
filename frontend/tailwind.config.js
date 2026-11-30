/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ivory: '#F5F5F0',
        forest: {
          50: '#F2F6F4',
          100: '#E2EBE6',
          200: '#C5D7CE',
          300: '#9BB9AB',
          400: '#6B9582',
          500: '#23483A',
          600: '#1D3C30',
          700: '#173026',
          800: '#12251D',
          900: '#0D1B15',
        },
        brass: {
          50: '#FAF5EE',
          100: '#F3E7D6',
          200: '#E5CCB0',
          300: '#D4AD82',
          400: '#C3996A',
          500: '#B58A59',
          600: '#997043',
          700: '#7D5A34',
        },
        charcoal: '#202925',
        slateMuted: '#6B756F',
        borderSoft: '#E3E5DF',
        brand: {
          50: '#F2F6F4',
          100: '#E2EBE6',
          200: '#C5D7CE',
          300: '#9BB9AB',
          400: '#6B9582',
          500: '#23483A',
          600: '#1D3C30',
          700: '#173026',
          800: '#12251D',
          900: '#0D1B15',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 1px 2px rgba(32, 41, 37, 0.05), 0 4px 12px rgba(32, 41, 37, 0.04)',
        'elevated': '0 8px 24px rgba(32, 41, 37, 0.08)',
        'action': '0 4px 14px rgba(35, 72, 58, 0.22)',
      },
      keyframes: {
        'wave': {
          '0%, 100%': { transform: 'scaleY(0.35)' },
          '50%': { transform: 'scaleY(1)' },
        },
      },
      animation: {
        'wave-1': 'wave 0.7s ease-in-out infinite',
        'wave-2': 'wave 0.7s ease-in-out 0.15s infinite',
        'wave-3': 'wave 0.7s ease-in-out 0.3s infinite',
        'wave-4': 'wave 0.7s ease-in-out 0.45s infinite',
      },
    },
  },
  plugins: [],
}
