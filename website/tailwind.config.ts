import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        background: "hsl(190 40% 98%)",
        foreground: "hsl(200 45% 12%)",
        primary: {
          DEFAULT: "hsl(189 62% 29%)", // deep teal
          foreground: "hsl(0 0% 100%)",
        },
        secondary: {
          DEFAULT: "hsl(44 55% 92%)", // warm cream
          foreground: "hsl(200 45% 16%)",
        },
        accent: {
          DEFAULT: "hsl(189 62% 38%)",
          foreground: "hsl(0 0% 100%)",
        },
        destructive: {
          DEFAULT: "hsl(9 55% 45%)",
          foreground: "hsl(0 0% 100%)",
        },
        muted: {
          DEFAULT: "hsl(190 30% 93%)",
          foreground: "hsl(200 20% 40%)",
        },
        card: {
          DEFAULT: "hsl(0 0% 100%)",
          foreground: "hsl(200 45% 12%)",
        },
        border: "hsl(190 25% 86%)",
        ring: "hsl(189 62% 29%)",
      },
      borderRadius: {
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.25rem",
      },
      fontFamily: {
        sans: ['"Inter"', "system-ui", "sans-serif"],
        code: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
