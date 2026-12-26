/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FDFBF7',
          100: '#F6F0E6',
          200: '#E9DFD0',
          300: '#DACAB3',
        },
        forest: {
          800: '#3F2B20',
          900: '#2B1D16',
          950: '#1D130E',
        },
        sage: {
          400: '#D4A373',
          500: '#BA8252',
          600: '#9C663B',
        },
        olive: {
          600: '#A0522D',
          700: '#823F1F',
        },
        cherry: {
          500: '#C75348',
          600: '#B7473D',
          700: '#9B3930',
        },
        warmbrown: {
          500: '#7C5D47',
          600: '#654936',
        },
      },
      fontFamily: {
        serif: ['"Poppins"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

