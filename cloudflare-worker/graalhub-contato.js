// Worker "graalhub-contato" — recebe o formulário do site (POST /api/contato)
// e envia por e-mail para contato@graalhub.com via Cloudflare Email Service.
// Binding necessário: send_email com nome EMAIL (destino: contato@graalhub.com).

const DESTINO = "contato@graalhub.com";
const REMETENTE = { email: "site@graalhub.com", name: "Site GRAAL.hub" };
const ORIGENS = /^https:\/\/((www\.)?graalhub\.com|([a-z0-9-]+\.)?graalhub-site\.pages\.dev)$/;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const limpa = (v, max) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);

    const origin = request.headers.get("Origin");
    if (origin && !ORIGENS.test(origin)) return json({ ok: false, error: "origin" }, 403);

    let d;
    try {
      d = await request.json();
    } catch {
      return json({ ok: false, error: "json" }, 400);
    }

    // campo-armadilha para robôs (se existir e vier preenchido, finge sucesso)
    if (d.site) return json({ ok: true });

    const nome = limpa(d.nome, 120);
    const empresa = limpa(d.empresa, 160);
    const email = limpa(d.email, 200);
    const mensagem = limpa(d.mensagem ?? d.msg, 5000);

    if (!nome || !mensagem || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ ok: false, error: "campos" }, 400);
    }

    const texto =
      `Nova mensagem pelo formulário do site graalhub.com\n\n` +
      `Nome: ${nome}\nEmpresa: ${empresa || "—"}\nE-mail: ${email}\n\nMensagem:\n${mensagem}\n`;

    const html =
      `<div style="font-family:Arial,sans-serif;font-size:15px;color:#252020;line-height:1.5">` +
      `<p style="color:#E04030;font-weight:bold;margin:0 0 16px">Nova mensagem pelo site graalhub.com</p>` +
      `<p style="margin:0"><b>Nome:</b> ${esc(nome)}</p>` +
      `<p style="margin:0"><b>Empresa:</b> ${esc(empresa || "—")}</p>` +
      `<p style="margin:0 0 16px"><b>E-mail:</b> <a href="mailto:${esc(email)}">${esc(email)}</a></p>` +
      `<p style="margin:0"><b>Mensagem:</b></p>` +
      `<p style="margin:4px 0 0;white-space:pre-wrap">${esc(mensagem)}</p></div>`;

    try {
      await env.EMAIL.send({
        to: DESTINO,
        from: REMETENTE,
        replyTo: email,
        subject: `Contato pelo site — ${nome}${empresa ? " (" + empresa + ")" : ""}`,
        text: texto,
        html,
      });
      return json({ ok: true });
    } catch (e) {
      console.error("envio falhou", e && e.code, e && e.message);
      return json({ ok: false, error: (e && e.code) || "envio" }, 502);
    }
  },
};
