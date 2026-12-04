import type { NextConfig } from "next";

// O painel é todo dinâmico (cada tela depende do usuário logado e de dados ao vivo),
// então não usamos Cache Components / prefetch parcial: menos complexidade.
const nextConfig: NextConfig = {
  // Com o certificado da nota fiscal na memória (teste local), nada do que o Next lê vai para o cache em disco.
  experimental: { turbopackFileSystemCacheForDev: !process.env.NFSE_CERTIFICADO },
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
