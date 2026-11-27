import type { NextConfig } from "next";

// O painel é todo dinâmico (cada tela depende do usuário logado e de dados ao vivo),
// então não usamos Cache Components / prefetch parcial: menos complexidade.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
