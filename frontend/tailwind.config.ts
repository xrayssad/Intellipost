import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        pine: {
          DEFAULT: "#36A372",
          50: "#E8F6EF",
          100: "#D1EDDF",
          200: "#A3DBBF",
          300: "#75C99F",
          400: "#47B77F",
          500: "#36A372",
          600: "#2B825B",
          700: "#206244",
          800: "#16412E",
          900: "#0B2117",
        },
        stone: {
          DEFAULT: "#F0EBE9",
          50: "#F9F7F6",
          100: "#F0EBE9",
          200: "#E5DDD9",
          300: "#D4C8C2",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
