/**
 * Sites de agendamento. O host da listagem (ou um link dentro de um agregador)
 * casa com o domínio ou com um subdomínio.
 */
export const BOOKING_PLATFORMS = [
  ["booksy.com", "Booksy"],
  ["booksy.pm", "Booksy"],
  ["trinks.com", "Trinks"],
  ["trinks.com.br", "Trinks"],
  ["appbarber.com", "AppBarber"],
  ["appbarber.com.br", "AppBarber"],
  ["avec.app", "Avec"],
  ["avec.com.br", "Avec"],
  ["agendapro.com", "Agendapro"],
  ["agendapro.com.br", "Agendapro"],
  ["simplesagenda.com.br", "Simples Agenda"],
  ["bestbarbers.com.br", "BestBarbers"],
  ["cashbarber.com.br", "Cash Barber"],
  ["onebeleza.com.br", "OneBeleza"],
  ["salao99.com.br", "Salao99"],
  ["agendor.com.br", "Agendor"],
  ["fresha.com", "Fresha"],
  ["belasis.com.br", "Belasis"],
];

const AGGREGATORS = ["linktr.ee", "linktree.com", "beacons.ai", "bio.site", "taplink.cc", "lnk.bio", "campsite.bio"];

const SOCIAL = ["facebook.com", "fb.com", "wa.me", "whatsapp.com", "api.whatsapp.com", "t.me", "tiktok.com", "youtube.com"];

function hostOf(hostname) {
  return String(hostname || "").toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
}

function hostIs(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

export function bookingPlatform(hostname) {
  const host = hostOf(hostname);
  for (const [domain, name] of BOOKING_PLATFORMS) {
    if (hostIs(host, domain)) return name;
  }
  return "";
}

export function isInstagramHost(hostname) {
  const host = hostOf(hostname);
  return hostIs(host, "instagram.com") || host === "instagr.am";
}

function isAggregator(hostname) {
  const host = hostOf(hostname);
  return AGGREGATORS.some((domain) => hostIs(host, domain));
}

function isOtherSocial(hostname) {
  const host = hostOf(hostname);
  return SOCIAL.some((domain) => hostIs(host, domain));
}

const HANDLE_BLOCK = new Set(["p", "reel", "reels", "explore", "stories", "tv", "accounts", "direct"]);

export function instagramHandle(url) {
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0].replace(/^@/, "");
  if (HANDLE_BLOCK.has(first.toLowerCase())) return "";
  if (!/^[A-Za-z0-9._]{1,30}$/.test(first)) return "";
  return `@${first}`;
}

function discarded(reason) {
  return { instagramVitrine: false, instagram: "", reason, discarded: true, ambiguous: false };
}

function vitrine(instagram, reason) {
  return { instagramVitrine: true, instagram, reason, discarded: false, ambiguous: false };
}

/**
 * Classifica o campo website da listagem.
 * instagram_vitrine = sem site, ou o site é o Instagram.
 * Qualquer domínio próprio ou app de agendamento sai da lista.
 */
export function classifyUrl(website) {
  const raw = String(website ?? "").trim();
  if (!raw) return vitrine("", "instagram_vitrine:sem_site");

  let url;
  try {
    url = new URL(raw.includes("://") ? raw : `https://${raw}`);
  } catch {
    return discarded("descartada:site_invalido");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return discarded("descartada:site_invalido");

  const host = hostOf(url.hostname);
  if (isInstagramHost(host)) {
    const handle = instagramHandle(url);
    return vitrine(handle, handle ? `instagram_vitrine:${handle}` : "instagram_vitrine:instagram");
  }
  const platform = bookingPlatform(host);
  if (platform) return discarded(`descartada:app:${platform}`);
  if (isOtherSocial(host)) return discarded(`descartada:rede_social:${host}`);
  if (isAggregator(host)) {
    return { instagramVitrine: false, instagram: "", reason: `descartada:agregador:${host}`, discarded: true, ambiguous: true };
  }
  return discarded(`descartada:site:${host}`);
}

const HTML_URL = /https?:\/\/[^\s"'<>]+/gi;

function cleanUrl(raw) {
  return raw.replace(/[),.;]+$/g, "");
}

/** Lê links de um HTML já baixado (agregador ou widget). Não busca a rede. */
export function signalsFromHtml(html) {
  const matches = String(html || "").match(HTML_URL) || [];
  const platforms = [];
  let instagram = "";
  const otherHosts = [];
  const seenPlatform = new Set();
  const seenOther = new Set();
  for (const raw of matches) {
    let url;
    try {
      url = new URL(cleanUrl(raw));
    } catch {
      continue;
    }
    const host = hostOf(url.hostname);
    const platform = bookingPlatform(host);
    if (platform) {
      if (!seenPlatform.has(platform)) platforms.push(platform);
      seenPlatform.add(platform);
      continue;
    }
    if (isInstagramHost(host)) {
      if (!instagram) instagram = instagramHandle(url);
      continue;
    }
    if (isOtherSocial(host) || isAggregator(host) || hostIs(host, "google.com") || hostIs(host, "gstatic.com") || hostIs(host, "schema.org")) {
      continue;
    }
    if (!seenOther.has(host)) otherHosts.push(host);
    seenOther.add(host);
  }
  return { platforms, instagram, otherHosts };
}

/** Só muda o veredito de agregador (Linktree e similares), quando o HTML foi lido. */
export function refineWithHtml(base, html) {
  if (!base?.ambiguous) return base;
  const signals = signalsFromHtml(html);
  if (signals.platforms.length > 0) return discarded(`descartada:app:${signals.platforms[0]}`);
  if (signals.otherHosts.length > 0) return discarded(`descartada:site:${signals.otherHosts[0]}`);
  if (signals.instagram) return vitrine(signals.instagram, `instagram_vitrine:${signals.instagram}`);
  return base;
}

export function qualifyPlace(place) {
  if (place?.businessStatus === "CLOSED_PERMANENTLY") {
    return discarded("descartada:fechada");
  }
  return classifyUrl(place?.websiteUri || "");
}
