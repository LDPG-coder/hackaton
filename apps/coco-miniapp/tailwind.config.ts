import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        coco: {
          bg: "#181818",
          card: "#222222",
          elevated: "#2A2A2A",
          border: "#333333",
          green: "#00AF71",
          greenHover: "#009862",
          text: "#F5F5F5",
          muted: "#A3A3A3",
        },
      },
      fontFamily: {
        sans: ["var(--font-poppins)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
