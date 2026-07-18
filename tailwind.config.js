/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "#003399",
          lavender: "#DABFFF",
          purple: "#907AD6",
          blackberry: "#2C2A4A",
          pool: "#7FDEFF",
          surface: "#F8F7FC",
          border: "#E8E3F2",
          blue: "#003399",
          cobalt: "#003399",
          sky: "#DABFFF",
        },
        clinic: {
          purple: "#907AD6",
          red: "#B42318",
          green: "#027A48",
          amber: "#B54708",
          slate: "#F8F7FC",
          ink: "#2C2A4A",
        },
      },
      boxShadow: {
        panel: "0 18px 50px rgba(44, 42, 74, 0.08)",
        soft: "0 24px 60px rgba(44, 42, 74, 0.16)",
        card: "0 10px 30px rgba(44, 42, 74, 0.08)",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
