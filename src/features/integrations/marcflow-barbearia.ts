/**
 * Pedido da Camila (MarcFlow) para abrir uma barbearia.
 * Esta parte não fala com o Supabase: o teste cobre a decisão, a rota só executa.
 * Fila e Só Fila não entram. Plano desconhecido não pode cair no Advance.
 */

export const PLANOS_MARCFLOW = ["personal", "essencial", "advance"] as const;
export type PlanoMarcflow = (typeof PLANOS_MARCFLOW)[number];

/** Igual a PLANS[plano].features.queue em entitlements.ts. Personal não tem fila. */
export function filaDoPlano(plano: PlanoMarcflow): boolean {
  return plano !== "personal";
}

export type PedidoMarcflow = {
  nome: string;
  responsavel: string;
  email: string;
  telefone: string;
  digitos: string;
  plano: PlanoMarcflow;
};

export type ErroPedido = { status: 400 | 422; erro: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function digitosTelefone(raw: string): string {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  return d.slice(0, 11);
}

export function slugDeNome(nome: string): string {
  const base = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return base.length >= 2 ? base : "barbearia";
}

export function escolherSlug(base: string, ocupados: Set<string>): string {
  const limpo = base.slice(0, 40);
  if (!ocupados.has(limpo)) return limpo;
  for (let i = 2; i <= 30; i++) {
    const s = `${limpo.slice(0, 36)}-${i}`.replace(/-+$/g, "").slice(0, 40);
    if (!ocupados.has(s)) return s;
  }
  return `${limpo.slice(0, 28)}-extra`.slice(0, 40);
}

export function lerPedido(body: unknown): { ok: true; pedido: PedidoMarcflow } | { ok: false; erro: ErroPedido } {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const nome = String(b.nomeBarbearia ?? "").trim();
  const responsavel = String(b.nomeResponsavel ?? "").trim();
  const email = String(b.email ?? "").trim().toLowerCase();
  const telefone = String(b.telefone ?? "").trim();
  const plano = String(b.plano ?? "").trim().toLowerCase();
  const digitos = digitosTelefone(telefone);
  if (!nome || nome.length > 80 || !responsavel || responsavel.length > 80 || !EMAIL.test(email) || digitos.length < 10) {
    return { ok: false, erro: { status: 400, erro: "cadastro_invalido" } };
  }
  if (plano === "fila" || plano === "so_fila" || plano === "só_fila" || plano === "so-fila") {
    return { ok: false, erro: { status: 422, erro: "plano_sem_criacao_automatica" } };
  }
  if (!PLANOS_MARCFLOW.includes(plano as PlanoMarcflow)) {
    return { ok: false, erro: { status: 422, erro: "plano_invalido" } };
  }
  return { ok: true, pedido: { nome, responsavel, email, telefone, digitos, plano: plano as PlanoMarcflow } };
}

export function urlDeAcesso(origin: string, hashedToken: string): string {
  const base = origin.replace(/\/$/, "");
  return `${base}/admin/auth/confirm?type=recovery&token_hash=${encodeURIComponent(hashedToken)}`;
}

export type ContratoExistente = {
  tenantId: string;
  email: string;
  plano: string;
  contratoStatus: string;
};

export type CriarInput = {
  nome: string;
  slug: string;
  plano: PlanoMarcflow;
  email: string;
  responsavel: string;
  telefone: string;
  fila: boolean;
};

export interface MarcflowStore {
  contratoPorEmail(email: string): Promise<ContratoExistente | null>;
  /** E-mail de outra conta que já usa este telefone. null se o telefone está livre ou é desta conta. */
  emailDoTelefone(digitos: string, emailDestaConta: string): Promise<string | null>;
  slugOcupado(slug: string): Promise<boolean>;
  criar(input: CriarInput): Promise<{ ok: true; tenantId: string } | { ok: false; erro: "email_em_uso" | "falha" }>;
  link(email: string): Promise<string | null>;
}

export type RespostaMarcflow =
  | {
      status: 200;
      body: {
        ok: true;
        criada: boolean;
        tenantId: string;
        plano: string;
        contratoStatus: string;
        acessoUrl: string;
      };
    }
  | { status: 400 | 409 | 422 | 502; body: { ok: false; erro: string } };

export async function executarProvisionamento(
  body: unknown,
  store: MarcflowStore,
  origin: string,
): Promise<RespostaMarcflow> {
  const lido = lerPedido(body);
  if (!lido.ok) return { status: lido.erro.status, body: { ok: false, erro: lido.erro.erro } };
  const pedido = lido.pedido;

  const existente = await store.contratoPorEmail(pedido.email);
  if (existente) {
    const token = await store.link(pedido.email);
    if (!token) return { status: 502, body: { ok: false, erro: "link_nao_gerado" } };
    return {
      status: 200,
      body: {
        ok: true,
        criada: false,
        tenantId: existente.tenantId,
        plano: existente.plano,
        contratoStatus: existente.contratoStatus,
        acessoUrl: urlDeAcesso(origin, token),
      },
    };
  }

  const outro = await store.emailDoTelefone(pedido.digitos, pedido.email);
  if (outro) return { status: 409, body: { ok: false, erro: "telefone_em_outra_conta" } };

  const ocupados = new Set<string>();
  let slug = escolherSlug(slugDeNome(pedido.nome), ocupados);
  for (let i = 0; i < 8 && (await store.slugOcupado(slug)); i++) {
    ocupados.add(slug);
    slug = escolherSlug(slugDeNome(pedido.nome), ocupados);
  }
  if (await store.slugOcupado(slug)) return { status: 502, body: { ok: false, erro: "slug_indisponivel" } };

  const criada = await store.criar({
    nome: pedido.nome,
    slug,
    plano: pedido.plano,
    email: pedido.email,
    responsavel: pedido.responsavel,
    telefone: pedido.digitos,
    fila: filaDoPlano(pedido.plano),
  });
  if (!criada.ok) {
    const status = criada.erro === "email_em_uso" ? 409 : 502;
    return { status, body: { ok: false, erro: criada.erro } };
  }

  const token = await store.link(pedido.email);
  if (!token) return { status: 502, body: { ok: false, erro: "link_nao_gerado" } };
  return {
    status: 200,
    body: {
      ok: true,
      criada: true,
      tenantId: criada.tenantId,
      plano: pedido.plano,
      contratoStatus: "PENDING",
      acessoUrl: urlDeAcesso(origin, token),
    },
  };
}
