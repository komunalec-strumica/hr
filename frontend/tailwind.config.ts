import type { Config } from "tailwindcss"

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Komunalec blue, #093558 at 500
        brand: {
          50: "#e6eef5",
          100: "#b3cde0",
          200: "#80abcb",
          300: "#4d89b6",
          400: "#1a67a1",
          500: "#093558",
          600: "#072c49",
          700: "#05223a",
        },
        // The app's tokens (app/globals.css), which follow light and dark.
        page: "var(--bg)",
        surface: { DEFAULT: "var(--surface)", 2: "var(--surface-2)" },
        line: { DEFAULT: "var(--line)", 2: "var(--line-2)" },
        ink: { DEFAULT: "var(--text)", 2: "var(--text-2)", 3: "var(--text-3)" },
        accent: "var(--accent)",
        series: "var(--s1)",
        warn: { DEFAULT: "var(--warn)", bg: "var(--warn-bg)", line: "var(--warn-line)" },
        ok: { DEFAULT: "var(--ok)", bg: "var(--ok-bg)" },
        info: { DEFAULT: "var(--info)", bg: "var(--info-bg)" },
        bad: { DEFAULT: "var(--bad)", bg: "var(--bad-bg)" },
        note: { DEFAULT: "var(--note)", bg: "var(--note-bg)" },
      },
      fontFamily: {
        sans: ['"Segoe UI"', "system-ui", "-apple-system", "Roboto", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
}

export default config
