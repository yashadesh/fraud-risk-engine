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
        obsidian: "#050816",
        surface: "#0B1120",
        accent: "#38BDF8",
        approved: "#10B981",
        stepup: "#F59E0B",
        blocked: "#F43F5E",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glass: "0 12px 40px -12px rgba(2, 6, 23, 0.85), inset 0 1px 0 0 rgba(56, 189, 248, 0.08)",
        "attack-glow": "0 0 24px -4px rgba(244, 63, 94, 0.55), inset 0 1px 0 0 rgba(255, 255, 255, 0.18)",
      },
    },
  },
  plugins: [],
};
export default config;
