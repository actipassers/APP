import type { Config } from "tailwindcss";
import colors from "tailwindcss/colors";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-poppins)", "Poppins", "system-ui", "sans-serif"],
      },
      // Keep informational and success states on the same ACTI teal palette.
      // Red remains available for errors, rejections, and destructive actions.
      colors: {
        amber: colors.teal,
        blue: colors.teal,
        cyan: colors.teal,
        emerald: colors.teal,
        green: colors.teal,
        sky: colors.teal,
      },
    },
  },
  plugins: [],
};

export default config;
