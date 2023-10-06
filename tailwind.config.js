/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ["./src/**/*.{html,js,ts,jsx,tsx}"],
  theme: {
    fontFamily: {},
    extend: {
      fontFamily: {
        audiowide: ["regular"],
      },
    },
  },
  plugins: [],
};
