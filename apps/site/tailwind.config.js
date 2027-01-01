/** @type {import("tailwindcss").Config} */
export default {
  content: ["./scripts/**/*.{js,mjs}", "./dist/**/*.html"],
  theme: {
    extend: {
      colors: {
        ink: "#10211c",
        muted: "#5b6b64",
        paper: "#f4f7f6",
        panel: "#ffffff",
        line: "#d5e0db",
        accent: "#0f766e",
        "accent-soft": "#e6f4f1",
        warn: "#9a5b12",
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Plus Jakarta Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 18px 40px rgba(16, 33, 28, 0.06)",
      },
    },
  },
  plugins: [],
};
