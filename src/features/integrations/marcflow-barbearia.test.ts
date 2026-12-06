import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  escolherSlug,
  executarProvisionamento,
  filaDoPlano,
  lerPedido,
  slugDeNome,
  urlDeAcesso,
  type MarcflowStore,
} from "./marcflow-barbearia.ts";

const ORIGIN = "https://www.barberagencia.com";

function loja(over: Partial<MarcflowStore> = {}): MarcflowStore & { criou: unknown[] } {
  const criou: unknown[] = [];
  return {
    criou,
    contratoPorEmail: async () => null,
    emailDoTelefone: async () => null,
    slugOcupado: async () => false,
    criar: async (input) => {
      criou.push(input);
      return { ok: true, tenantId: "tenant-1" };
    },
    link: async () => "tok-abc",
    ...over,
  };
}

const pedido = {
  nomeBarbearia: "Navalha Fina",
  nomeResponsavel: "João",
  email: "Joao@Barbearia.com",
  telefone: "+55 11 98888-7766",
  plano: "personal",
};

describe("pedido", () => {
  it("recusa Só Fila antes de qualquer plano padrão", () => {
    for (const plano of ["fila", "so_fila", "só_fila"]) {
      const r = lerPedido({ ...pedido, plano });
      assert.equal(r.ok, false);
      if (!r.ok) assert.equal(r.erro.erro, "plano_sem_criacao_automatica");
    }
  });

  it("recusa cadastro incompleto e plano desconhecido", () => {
    assert.equal(lerPedido({ ...pedido, email: "nao-e-email" }).ok, false);
    const ruim = lerPedido({ ...pedido, plano: "ouro" });
    assert.equal(ruim.ok, false);
    if (!ruim.ok) assert.equal(ruim.erro.erro, "plano_invalido");
  });

  it("normaliza e-mail e telefone", () => {
    const r = lerPedido(pedido);
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.pedido.email, "joao@barbearia.com");
      assert.equal(r.pedido.digitos, "11988887766");
    }
  });
});

describe("slug e fila", () => {
  it("monta o slug e desvia de um ocupado", () => {
    assert.equal(slugDeNome("Navalha Finíssima"), "navalha-finissima");
    assert.equal(escolherSlug("navalha", new Set(["navalha"])), "navalha-2");
  });

  it("só o Personal nasce sem fila", () => {
    assert.equal(filaDoPlano("personal"), false);
    assert.equal(filaDoPlano("essencial"), true);
    assert.equal(filaDoPlano("advance"), true);
  });
});

describe("provisionamento", () => {
  it("cria a barbearia e devolve o link de definir senha, sem senha no corpo", async () => {
    const store = loja();
    const r = await executarProvisionamento(pedido, store, ORIGIN);
    assert.equal(r.status, 200);
    if (r.status !== 200) return;
    assert.equal(r.body.criada, true);
    assert.equal(r.body.contratoStatus, "PENDING");
    assert.equal(r.body.plano, "personal");
    assert.match(r.body.acessoUrl, /^https:\/\/www\.barberagencia\.com\/admin\/auth\/confirm\?type=recovery&token_hash=/);
    assert.equal("password" in r.body, false);
    assert.equal(store.criou.length, 1);
    assert.equal((store.criou[0] as { fila: boolean }).fila, false);
  });

  it("o mesmo e-mail não cria outra barbearia e gera um link novo", async () => {
    const store = loja({
      contratoPorEmail: async () => ({ tenantId: "ja-existe", email: "joao@barbearia.com", plano: "essencial", contratoStatus: "PENDING" }),
    });
    const r = await executarProvisionamento({ ...pedido, plano: "advance" }, store, ORIGIN);
    assert.equal(r.status, 200);
    if (r.status !== 200) return;
    assert.equal(r.body.criada, false);
    assert.equal(r.body.tenantId, "ja-existe");
    assert.equal(r.body.plano, "essencial");
    assert.equal(store.criou.length, 0);
  });

  it("telefone de outro e-mail responde 409 e não revela a outra conta", async () => {
    const store = loja({ emailDoTelefone: async () => "outra@conta.com" });
    const r = await executarProvisionamento(pedido, store, ORIGIN);
    assert.equal(r.status, 409);
    assert.equal(r.body.ok, false);
    if (!r.body.ok) {
      assert.equal(r.body.erro, "telefone_em_outra_conta");
      assert.equal(JSON.stringify(r.body).includes("outra@conta.com"), false);
    }
    assert.equal(store.criou.length, 0);
  });

  it("link do acesso usa o token, não a action_link solta", () => {
    assert.equal(
      urlDeAcesso(ORIGIN, "abc/def"),
      "https://www.barberagencia.com/admin/auth/confirm?type=recovery&token_hash=abc%2Fdef",
    );
  });
});
