import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const pages = mode === "pages";
  return {
    base: pages ? "/ZoneSight-UI/" : "/",
    server: { port: 5173 },
    build: pages
      ? {
          outDir: "dist-pages",
          rolldownOptions: { input: ["index.html", "server.html"] },
        }
      : {},
    plugins: [
      react(),
      {
        name: "camera-privacy",
        transformIndexHtml(html, ctx) {
          if (!pages || !ctx.filename.endsWith("index.html")) return;
          // The inline blob worker inherits this policy. The separate server page
          // only connects to an HTTPS endpoint entered by the operator.
          const rules = [
            "default-src 'none'",
            "base-uri 'none'",
            "connect-src 'self'",
            "script-src 'self' 'wasm-unsafe-eval'",
            "worker-src 'self' blob:",
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self'",
            "img-src 'self' blob: data:",
            "media-src 'self' blob:",
            "form-action 'none'",
          ];
          return html.replace(
            '<meta charset="UTF-8" />',
            '<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="' +
              rules.join("; ") +
              '" />',
          );
        },
      },
    ],
  };
});
