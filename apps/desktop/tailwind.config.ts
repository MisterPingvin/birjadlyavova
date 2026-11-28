import type { Config } from "tailwindcss";

function themed(name: string, shades: number[]) {
  return Object.fromEntries(
    shades.map((shade) => [shade, `rgb(var(--${name}-${shade}) / <alpha-value>)`])
  );
}

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Відтінки, що залежать від теми, задаються CSS-змінними в index.css.
        slate: themed("slate", [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        emerald: themed("emerald", [200, 300, 400]),
        rose: themed("rose", [200, 300, 400]),
        amber: themed("amber", [300, 400]),
        indigo: themed("indigo", [300, 400]),
        sky: themed("sky", [300, 400]),
        purple: themed("purple", [300]),
        brand: {
          50: "#eef2ff",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
