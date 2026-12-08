/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        az: {
          50:  '#f0f9f8',
          100: '#d0eeec',
          200: '#a3ddd9',
          300: '#6dc6c0',
          400: '#3da9a3',
          500: '#238c87',
          600: '#1a706c',
          700: '#155a56',
          800: '#124744',
          900: '#103a37',
          950: '#072120',
        },
      },
    },
  },
  plugins: [],
};
