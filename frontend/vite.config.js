import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Where `python manage.py runserver` / daphne listens during development.
  const backend = env.VITE_DEV_BACKEND || "http://127.0.0.1:8000";

  return {
    plugins: [react(), tailwindcss()],

    // In development the browser talks only to Vite; Vite forwards the API
    // and the messenger WebSocket to Django. That mirrors production (one
    // address for everything) so no CORS setup is needed either way.
    server: {
      proxy: {
        "/api": { target: backend, changeOrigin: false },
        "/ws": { target: backend, ws: true, changeOrigin: false },
      },
    },

    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          // Heavy libraries get their own long-cached files.
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("recharts") || id.includes("d3-")) return "charts";
            if (id.includes("xlsx")) return "xlsx";
            if (id.includes("react-router")) return "router";
            return undefined;
          },
        },
      },
    },
  };
});
