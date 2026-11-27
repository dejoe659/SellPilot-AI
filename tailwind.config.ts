import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#f1f4fa",
          100: "#e1e7f3",
          200: "#c3cfe6",
          300: "#96abd2",
          400: "#6482b8",
          500: "#41609c",
          600: "#314a7f",
          700: "#293c66",
          800: "#1a2748",
          900: "#101a35",
          950: "#0a1128",
        },
        electric: {
          50: "#eef4ff",
          100: "#d9e6ff",
          200: "#bcd3ff",
          300: "#8ebaff",
          400: "#5993ff",
          500: "#2f6bff",
          600: "#1a4ff5",
          700: "#133ce1",
          800: "#1631b6",
          900: "#18308f",
        },
      },
      boxShadow: {
        glow: "0 8px 24px -6px rgba(47,107,255,0.45)",
        card: "0 1px 2px rgba(16,26,53,0.04), 0 8px 24px -12px rgba(16,26,53,0.12)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.45s ease-out both",
        "slide-in": "slide-in 0.25s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
