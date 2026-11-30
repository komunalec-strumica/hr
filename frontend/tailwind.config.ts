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
      },
      fontFamily: {
        sans: ['"Segoe UI"', "system-ui", "-apple-system", "Roboto", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
}

export default config
