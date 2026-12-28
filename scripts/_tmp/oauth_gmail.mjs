import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { URL } from "node:url";

process.loadEnvFile(".env");

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const redirectUri =
  process.env.GOOGLE_REDIRECT_URI || "http://localhost:53682/callback";
const scope = "https://www.googleapis.com/auth/gmail.readonly";

if (!clientId || !clientSecret) {
  console.error("Faltan GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET en .env");
  process.exit(1);
}

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.searchParams.set("client_id", clientId);
authUrl.searchParams.set("redirect_uri", redirectUri);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("scope", scope);
authUrl.searchParams.set("access_type", "offline");
authUrl.searchParams.set("prompt", "consent");

console.log("AUTH_URL=" + authUrl.toString());

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", redirectUri);
  if (url.pathname !== "/callback") {
    res.writeHead(404);
    res.end();
    return;
  }

  const error = url.searchParams.get("error");
  const code = url.searchParams.get("code");

  if (error) {
    console.error("OAUTH_ERROR=" + error);
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Error de autorización: " + error);
    server.close();
    return;
  }

  if (!code) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Falta el parámetro code.");
    return;
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const data = await response.json();

    if (!response.ok) {
      console.error("TOKEN_ERROR=" + JSON.stringify(data));
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se pudo canjear el código. Revisa la consola.");
      server.close();
      return;
    }

    if (!data.refresh_token) {
      console.error("NO_REFRESH_TOKEN=" + JSON.stringify(data));
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(
        "Google no devolvió refresh_token. Verifica access_type=offline y prompt=consent.",
      );
      server.close();
      return;
    }

    const env = await readFile(".env", "utf8");
    const updated = env.replace(
      /^GOOGLE_REFRESH_TOKEN=.*$/m,
      `GOOGLE_REFRESH_TOKEN=${data.refresh_token}`,
    );
    await writeFile(".env", updated, "utf8");
    console.log("REFRESH_TOKEN_OK");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      "<h1>Listo</h1><p>Refresh token guardado en .env. Puedes cerrar esta ventana.</p>",
    );
    server.close();
  } catch (fallo) {
    console.error("EXCHANGE_ERROR=" + (fallo?.message ?? fallo));
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Error al canjear el código.");
    server.close();
  }
});

server.listen(53682, "127.0.0.1", () => {
  console.log("LISTENING");
});
