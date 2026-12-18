import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default {
  server: { proxy: { "/api": { target: "http://127.0.0.1:8017", ws: true } } },
  plugins: [react(), tailwind()],
};
