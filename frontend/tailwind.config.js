/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        display: ['Instrument Serif', 'Iowan Old Style', 'Georgia', 'serif'],
      },
      colors: {
        // Landing page palette. `slate` is remapped onto it so the whole app
        // shares one set of surface / text / hairline values.
        ink: {
          950: '#08080a',
          900: '#0a0a0b',
          850: '#0d0e10',
          800: '#121316',
          750: '#17181c',
        },
        paper: {
          DEFAULT: '#f3f0ea',
          200: '#d6d1c7',
          400: '#9a948a',
          500: '#736e66',
        },
        brand: {
          300: '#a5b4fc',
          400: '#818cf8',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
        },
        slate: {
          50: '#f8f6f1',
          100: '#f1ede5',
          200: '#e3ded3',
          300: '#c8c2b6',
          400: '#9a948a',
          500: '#736e66',
          600: '#56514a',
          700: '#24262a',
          750: '#1e2023',
          800: '#191b1e',
          850: '#121316',
          900: '#0d0e10',
          950: '#0a0a0b',
        },
      },
    },
  },
  plugins: [],
};
