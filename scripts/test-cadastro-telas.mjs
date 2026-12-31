// Testes das telas do e-mail de contato e da recuperação de senha (#177). Sem banco e sem rede.
// Roda com: node scripts/test-cadastro-telas.mjs  (Node 23.6+ remove tipos do .ts sozinho)
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");

registerHooks({
  resolve(specifier, context, next) {
    let target = null;
    if (specifier.startsWith("@/")) target = path.join(SRC, specifier.slice(2));
    if (target && !path.extname(target)) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        if (existsSync(target + ext)) return next(pathToFileURL(target + ext).href, context);
      }
    }
    return next(specifier, context);
  },
});

const { contactLinkResult, CONTACT_SCREEN_COPY } = await import("@/features/auth/contact-screen-copy");
const { CONTACT_EMAIL_MESSAGES } = await import("@/features/auth/contact-types");
const read = (rel) => readFileSync(path.join(SRC, rel), "utf8");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

test("?contato=: só os dois resultados do contrato", () => {
  assert.equal(contactLinkResult("confirmado"), "confirmado");
  assert.equal(contactLinkResult("link-invalido"), "link-invalido");
  for (const v of [undefined, "", "enviado", "CONFIRMADO", "__proto__", "<b>x</b>", ["confirmado"], ["confirmado", "link-invalido"]]) {
    assert.equal(contactLinkResult(v), null, `valor ${JSON.stringify(v)}`);
  }
});

test("perfil: não mostra mais o e-mail de login (pode ser técnico)", () => {
  const form = read("features/client/components/perfil-form.tsx");
  assert.ok(!/<Input value=\{email\} disabled/.test(form), "campo de e-mail de login voltou ao perfil");
  const page = read("app/client/(app)/perfil/page.tsx");
  assert.ok(page.includes("email={contact.email"), "perfil deveria usar o e-mail de contato");
});

test("cadastro: aviso só quando informou e-mail", () => {
  const signup = read("features/auth/components/signup-form.tsx");
  assert.ok(signup.includes('form.email.trim() ? "/client?contato=enviado" : "/client"'));
  const home = read("app/client/(app)/page.tsx");
  assert.ok(home.includes('params.contato === "enviado" && <ContactEmailNotice />'));
});

test("recuperar senha: só telefone com DDD, teclado de telefone, e só reage a ?error=link", () => {
  const form = read("features/auth/components/forgot-form.tsx");
  assert.ok(/type="tel"/.test(form), "campo precisa ser type=tel");
  assert.ok(/inputMode="tel"/.test(form), "teclado de telefone no celular");
  assert.ok(/autoComplete="tel"/.test(form), "autocomplete de telefone");
  assert.ok(!/type="email"/.test(form), "campo type=email não cabe neste fluxo");
  assert.ok(!/e-?mail/i.test(form), "a tela do cliente não fala em e-mail");
  const page = read("app/client/(guest)/recuperar-senha/page.tsx");
  assert.ok(page.includes('.error === "link"'));
  assert.ok(!/e-?mail/i.test(page), "a página do cliente não fala em e-mail");
});

test("copy da recuperação do cliente: WhatsApp, sem e-mail e sem 'hoje'", () => {
  for (const k of ["resetLinkInvalid", "resetSubtitle", "resetLabel", "resetPhoneInvalid", "resetSent", "resetNoArrival", "resetAgain", "resetBack"]) {
    const t = CONTACT_SCREEN_COPY[k];
    assert.ok(!/e-?mail/i.test(t), `${k} ainda fala em e-mail`);
    assert.ok(!/\bhoje\b/i.test(t), `${k} usa hoje`);
    assert.ok(!/@\w|\d{4,}/.test(t), `${k} parece ter dado pessoal`);
  }
  assert.equal(
    CONTACT_SCREEN_COPY.resetSubtitle,
    "Digite seu telefone com DDD. O link para criar uma senha nova chega no seu WhatsApp."
  );
  assert.equal(
    CONTACT_SCREEN_COPY.resetSent,
    "Se esse telefone tiver uma conta, o link chega no seu WhatsApp em alguns minutos."
  );
  assert.equal(CONTACT_SCREEN_COPY.resetNoArrival, "Não chegou nada? Fale com a barbearia.");
});

test("cadastro e perfil: e-mail de contato não promete recuperar a senha", () => {
  for (const t of [
    CONTACT_SCREEN_COPY.signupHint,
    CONTACT_SCREEN_COPY.signupNotice,
    CONTACT_EMAIL_MESSAGES.noEmail,
    CONTACT_EMAIL_MESSAGES.pending,
    CONTACT_EMAIL_MESSAGES.confirmed,
  ]) {
    assert.ok(!/recuperar a senha/i.test(t), t);
    assert.ok(!/\bhoje\b/i.test(t), t);
  }
});

test("copy: sem promessa de código por SMS/WhatsApp e sem dado pessoal", () => {
  for (const [k, raw] of Object.entries(CONTACT_SCREEN_COPY)) {
    if (k.startsWith("reset")) continue;
    const t = typeof raw === "function" ? raw("Barbearia Teste") : raw;
    assert.ok(!/sms|whatsapp|c[oó]digo/i.test(t), `${k} promete canal que não existe`);
    assert.ok(!/@\w|\d{4,}/.test(t), `${k} parece ter dado pessoal`);
  }
});

test("recuperação da barbearia: continua por e-mail", () => {
  const form = read("features/auth/components/admin-forgot-form.tsx");
  assert.ok(/type="email"/.test(form));
  const page = read("app/(admin)/admin/recuperar-senha/page.tsx");
  assert.ok(/e-mail de acesso/i.test(page));
});

test("convite: cadastro com convite pendente conclui dentro de /client", () => {
  const form = read("features/auth/components/accept-invite-form.tsx");
  assert.ok(!form.includes("completeInviteAcceptance"), "a ação não enxerga a sessão em /convite");
  assert.ok(form.includes("/client/concluir-convite/"));
  const flow = read("features/auth/components/complete-invite.tsx");
  for (const code of ["NOT_SIGNED_IN", "INVALID_INVITE"]) assert.ok(flow.includes(code), `sem tratamento de ${code}`);
  assert.ok(flow.includes('router.replace("/client")'), "ok deveria seguir para o app");
});

test("perfil: link velho com e-mail confirmado não pede Reenviar", () => {
  const card = read("features/auth/components/contact-email-card.tsx");
  assert.ok(card.includes("linkResult && state.verified"));
});

test("convite: quem não está logado volta ao convite depois do login", () => {
  const mw = read("middleware.ts");
  assert.ok(mw.includes('url.searchParams.set("next", path + request.nextUrl.search)'));
  const login = read("app/client/(guest)/login/page.tsx");
  assert.ok(login.includes("safeNext(") && login.includes("<LoginForm dest={dest} />"));
});

console.log(`\n${passed} testes passaram.`);
