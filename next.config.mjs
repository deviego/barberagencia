import { assertPreviewEnv } from "./scripts/check-preview-env.mjs";

// Content-Security-Policy compatível com o app:
// - script inline do tema + hidratação do Next → 'unsafe-inline' (e 'unsafe-eval' p/ dev)
// - next/font é self-hosted (sem fonts.googleapis); estilos inline (Tailwind/styled-jsx)
// - Supabase: REST/Storage (https) + Realtime (wss); QR/canvas usam data:/blob:
// - lh3.googleusercontent.com: foto do perfil de quem entra com Google (ADR 0005)
// - Meta Pixel (landing): connect.facebook.net + facebook.com (script, img, beacon)
// - Demonstração da home: iframe do YouTube (só depois do clique) ou arquivo https (mp4/webm)
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://www.facebook.com https://*.facebook.com",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  "frame-src https://www.youtube-nocookie.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.facebook.com https://connect.facebook.net https://*.facebook.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Preview do Vercel: sem o ambiente de homologação completo o build quebra aqui
// (em vez de subir e falhar só em runtime). Fora do preview não confere nada.
assertPreviewEnv(process.env);

// Host exato do nosso projeto Supabase (sem curinga *.supabase.co, que deixaria o
// Image Optimizer buscar imagens de qualquer projeto Supabase de terceiros).
// Fail closed: sem URL válida do projeto do ambiente, nenhum padrão remoto é liberado.
// Preview usa só o projeto de homologação (mesma regra de src/lib/supabase/env.ts).
function supabaseImagePatterns() {
  const raw =
    process.env.VERCEL_ENV === "preview"
      ? process.env.NEXT_PUBLIC_STAGING_SUPABASE_URL
      : process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return [];
  try {
    const { protocol, hostname, port } = new URL(raw);
    if (protocol !== "https:" && protocol !== "http:") return [];
    // Só URLs públicas do Storage (getPublicUrl → /storage/v1/object/public/<bucket>/<key>).
    return [{ protocol: protocol.slice(0, -1), hostname, port, pathname: "/storage/v1/object/public/**" }];
  } catch {
    return [];
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Cópia de VERCEL_ENV gravada no bundle: é por ela que o navegador sabe o ambiente
  // (src/lib/supabase/env.ts). Não depende do prefixo automático do Vercel.
  env: { NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV ?? "" },
  // Buscadores e crawlers de IA recebem title/description/canonical/OG no <head> (sem streaming de metadata).
  // A lista padrão do Next não inclui GPTBot, ClaudeBot, PerplexityBot etc.
  htmlLimitedBots:
    /Googlebot|Google-InspectionTool|Google-Extended|Bingbot|BingPreview|Applebot|DuckDuckBot|YandexBot|Baiduspider|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|PerplexityBot|Perplexity-User|CCBot|Amazonbot|Bytespider|meta-externalagent|facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|TelegramBot/i,
  images: {
    // Logos/branding e avatares vêm do Supabase Storage (URLs públicas).
    remotePatterns: supabaseImagePatterns(),
  },
  experimental: {
    // Server Actions are enabled by default in Next 15
  },
  async headers() {
    // Áreas logadas, apps white-label das barbearias e rotas técnicas: nunca indexar.
    const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    const PRIVATE = [
      "/admin/:path*", "/master/:path*", "/distributor/:path*", "/client/:path*", "/rede/:path*",
      "/b/:path*", "/convite/:path*", "/design-system/:path*", "/api/:path*",
    ];
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      ...PRIVATE.map((source) => ({ source, headers: NOINDEX })),
    ];
  },
  async rewrites() {
    // URL limpa para a documentação (arquivo estático em /public).
    return [{ source: "/documentacao", destination: "/documentacao.html" }];
  },
};

export default nextConfig;
