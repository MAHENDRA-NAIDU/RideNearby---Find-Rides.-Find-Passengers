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
          100: '#F6F0E6', // Warm Beige Cream Primary Surface
          200: '#E9DFD0',
          300: '#DACAB3',
        },
        forest: {
          800: '#3F2B20', // Rich Dark Roast Brown
          900: '#2B1D16', // Deep Espresso Brown Primary
          950: '#1D130E',
        },
        sage: {
          400: '#D4A373', // Caramel Amber Brown
          500: '#BA8252', // Warm Golden Brown Accent (Replaced light green)
          600: '#9C663B', // Rich Amber Brown
        },
        olive: {
          600: '#A0522D', // Terracotta / Sienna Brown (Replaced olive green)
          700: '#823F1F',
        },
        cherry: {
          500: '#C75348',
          600: '#B7473D', // Cherry Red Callouts / Status
          700: '#9B3930',
        },
        warmbrown: {
          500: '#7C5D47', // Warm Muted Brown Text / Borders
          600: '#654936',
        },
      },
      fontFamily: {
        serif: ['"Poppins"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        telugu: ['"Noto Sans Telugu"', '"Plus Jakarta Sans"', 'sans-serif'],
        devanagari: ['"Noto Sans Devanagari"', '"Plus Jakarta Sans"', 'sans-serif'],
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(36, 61, 50, 0.08)',
        'elevated': '0 12px 36px -4px rgba(36, 61, 50, 0.12)',
      },
    },
  },
  plugins: [],
}
