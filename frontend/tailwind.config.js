/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#4CAF50',
        success: '#4CAF50',
        warning: '#FF9800',
        danger: '#f44336',
        info: '#2196F3',
      },
    },
  },
  plugins: [],
  darkMode: 'class',
}