const http = require("http");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;

function escapeHtml(str = "") {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripToBasicHtml(html, baseUrl) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? escapeHtml(titleMatch[1].trim()) : "Retro Proxy";

  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : html;

  // Quita scripts, estilos, iframes, svgs y comentarios pesados
  body = body
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/ on\w+="[^"]*"/gi, "")
    .replace(/ on\w+='[^']*'/gi, "");

  // Reescribe enlaces <a href="..."> para que pasen por el proxy
  body = body.replace(/<a\b([^>]*?)href=["']([^"']+)["']([^>]*?)>/gi, (m, pre, href, post) => {
    if (href.startsWith("javascript:") || href.startsWith("mailto:") || href.startsWith("#")) {
      return m;
    }
    try {
      const resolved = new URL(href, baseUrl).toString();
      return `<a${pre}href="/fetch?url=${encodeURIComponent(resolved)}"${post}>`;
    } catch {
      return m;
    }
  });

  // Reescribe imágenes <img src="..."> a URL absoluta (evita rutas rotas relativas)
  body = body.replace(/<img\b([^>]*?)src=["']([^"']+)["']([^>]*?)>/gi, (m, pre, src, post) => {
    try {
      const resolved = new URL(src, baseUrl).toString();
      return `<img${pre}src="${escapeHtml(resolved)}"${post} style="max-width:100%;height:auto;">`;
    } catch {
      return m;
    }
  });

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <style>
    body{font-family:Helvetica,Arial,sans-serif;margin:10px;line-height:1.4;background:#fff;color:#111}
    .bar{background:#eef;padding:8px;border:1px solid #99c;margin-bottom:12px}
    input[type=text]{width:70%;padding:5px}
    button{padding:5px 8px}
    a{color:#0044cc}
  </style>
</head>
<body>
  <div class="bar">
    <form action="/fetch" method="get">
      <input type="text" name="url" value="${escapeHtml(baseUrl)}" placeholder="https://ejemplo.com">
      <button type="submit">Ir</button>
    </form>
    <small>Fuente: ${escapeHtml(baseUrl)}</small>
  </div>
  ${body}
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (reqUrl.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Retro Proxy iOS 7</title>
</head>
<body style="font-family:Helvetica,Arial,sans-serif;margin:16px">
  <h2>Retro Proxy (Render)</h2>
  <p>Escribe una URL para cargarla en HTML simplificado:</p>
  <form action="/fetch" method="get">
    <input type="text" name="url" placeholder="https://es.wikipedia.org" style="width:100%;padding:8px;box-sizing:border-box;margin-bottom:8px">
    <button type="submit" style="padding:8px 14px">Abrir</button>
  </form>
</body>
</html>`);
    return;
  }

  if (reqUrl.pathname === "/fetch") {
    const target = reqUrl.searchParams.get("url");
    if (!target) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Falta el parametro url");
      return;
    }

    let parsed;
    try {
      parsed = new URL(target);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("Protocolo no permitido");
      }
    } catch {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("URL invalida");
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; RetroProxy/1.0)"
        }
      });
      clearTimeout(timeout);

      const html = await response.text();
      const clean = stripToBasicHtml(html, response.url || parsed.toString());

      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(clean);
    } catch (err) {
      res.writeHead(502, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<h3>Error al cargar</h3><p>${escapeHtml(err.message)}</p><a href="/">Volver</a>`);
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("No encontrado");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Retro Proxy escuchando en puerto ${PORT}`);
});
