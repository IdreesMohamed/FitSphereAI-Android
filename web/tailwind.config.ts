import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        porcelain: "#F8FAFC",
        porcelainEdge: "#F1F5F9",
        slateNavy: "#0F172A",
        slateGray: "#64748B",
        azureSky: "#0284C7",
        azureWash: "#E0F2FE",
        azureDeep: "#0369A1",
        vitalityTeal: "#0D9488",
        sageEmerald: "#10B981",
        formPass: "#16A34A",
        formWarn: "#D97706",
        formError: "#DC2626",
        borderSoft: "#E2E8F0",
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        display: ["var(--font-plus-jakarta)", "var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-inter)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #0D9488 0%, #10B981 100%)",
        "brand-gradient-h": "linear-gradient(90deg, #0D9488 0%, #10B981 100%)",
        "teal-azure": "linear-gradient(135deg, #0D9488 0%, #0284C7 100%)",
      },
      boxShadow: {
        "teal-glow": "0 8px 24px -6px rgba(13, 148, 136, 0.32), 0 2px 6px -1px rgba(16, 185, 129, 0.18)",
        "teal-glow-lg": "0 14px 34px -6px rgba(13, 148, 136, 0.38), 0 4px 12px -2px rgba(16, 185, 129, 0.2)",
        "glass-soft": "0 12px 32px -4px rgba(15, 23, 42, 0.06)",
        "glass-card": "0 4px 20px -2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.03)",
      },
      keyframes: {
        "voice-bar": {
          "0%, 100%": { transform: "scaleY(0.28)" },
          "50%": { transform: "scaleY(1)" },
        },
      },
      animation: {
        "voice-bar": "voice-bar 0.75s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
