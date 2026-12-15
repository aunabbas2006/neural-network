/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /** Decision-boundary gradient: cool iron (negative) → warm ash → molten copper (positive). */
        positive: "#C6F432",
        negative: "#8B7CFF",
        neutral: "#1E2023",
        /** Graphite + lime: neutral graphite chrome, white text, electric lime accent. */
        pg: {
          bg: "#111214",
          panel: "#16181B",
          raised: "#1A1C1F",
          border: "#2A2D31",
          text: "#F2F3F5",
          muted: "#B4B8BF",
          dim: "#7C818A",
        },
        accent: {
          50: "#F8FFE5", 100: "#EEFFC2", 200: "#E0FC8C", 300: "#D3F95C", 400: "#CBF645",
          500: "#C6F432", 600: "#A3CC1F", 700: "#7B9A17", 800: "#4A5A12", 900: "#2E380C", 950: "#1A2006",
        },
        ash: {
          50: "#F7F8F9", 100: "#F2F3F5", 200: "#D9DCE0", 300: "#B4B8BF", 400: "#8E939B",
          500: "#6B7078", 600: "#4C5057", 700: "#35383D", 800: "#24262A", 900: "#1A1C1F", 950: "#111214",
        },
        violet2: "#8B7CFF",
        coral: "#FF6B6B",
      },
      fontFamily: {
        sans: ["Onest", "system-ui", "sans-serif"],
        display: ['"Archivo Wide"', "Archivo", "system-ui", "sans-serif"],
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(.94)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "slide-in-right": {
          "0%": { opacity: "0", transform: "translateX(24px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(1)", opacity: ".55" },
          "100%": { transform: "scale(1.7)", opacity: "0" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        pop: {
          "0%": { transform: "scale(.6)", opacity: "0" },
          "70%": { transform: "scale(1.08)", opacity: "1" },
          "100%": { transform: "scale(1)" },
        },
      },
      animation: {
        "fade-up": "fade-up .5s cubic-bezier(.2,.8,.2,1) both",
        "fade-in": "fade-in .35s ease-out both",
        "scale-in": "scale-in .28s cubic-bezier(.2,.8,.2,1) both",
        "slide-in-right": "slide-in-right .35s cubic-bezier(.2,.8,.2,1) both",
        "pulse-ring": "pulse-ring 1.4s cubic-bezier(.2,.6,.4,1) infinite",
        shimmer: "shimmer 1.6s linear infinite",
        float: "float 3s ease-in-out infinite",
        pop: "pop .35s cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [],
};
