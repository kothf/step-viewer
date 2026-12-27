// The sign-in page the person sees in the browser after Cloudflare let them in (English or Russian).
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const T = {
  title: ["Sign in to the cloud vault", "Вход в облачное хранилище"],
  code: ["Check that MöbiusCAD shows the same code:", "Проверьте, что MöbiusCAD показывает тот же код:"],
  device: ["Device", "Устройство"],
  who: ["Signed in as", "Вы вошли как"],
  warn: ["Someone sent you this link? Press Cancel: allowing it opens your files to them.", "Ссылку вам кто-то прислал? Нажмите «Отмена»: иначе этот человек получит доступ к вашим файлам."],
  allow: ["Allow this device", "Разрешить устройству"],
  cancel: ["Cancel", "Отмена"],
  done: [["This device is signed in", "Close this page and go back to MöbiusCAD."], ["Устройство подключено", "Закройте эту страницу и вернитесь в MöbiusCAD."]],
  denied: [["Sign-in cancelled", "The device got no access. You can close this page."], ["Вход отменён", "Устройство не получило доступа. Страницу можно закрыть."]],
  old: [["This sign-in link no longer works", "Links work once, for 10 minutes. Go back to MöbiusCAD and start the sign-in again."], ["Ссылка для входа больше не действует", "Ссылка работает один раз в течение 10 минут. Вернитесь в MöbiusCAD и начните вход заново."]],
  notyou: [["This account has no access", "{email} is not on the vault's list. Ask the vault's owner to add it to VAULT_USERS."], ["У этой учётной записи нет доступа", "{email} нет в списке хранилища. Попросите владельца добавить адрес в VAULT_USERS."]],
  noaccess: [["Cloudflare did not confirm who you are", "This page must be behind Cloudflare Access. The owner should check that the Access application covers /vault/connect and that its AUD tag is the one in the server's settings."], ["Cloudflare не подтвердил, кто вы", "Эта страница должна быть защищена Cloudflare Access. Владельцу нужно проверить, что приложение Access закрывает адрес /vault/connect и что его AUD указан в настройках сервера."]],
};

const shell = (ru, title, body) => `<!doctype html><html lang="${ru ? "ru" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
:root{color-scheme:light dark;--bg:#f1f5f9;--card:#fff;--fg:#0f172a;--mut:#475569;--line:#cbd5e1;--pri:#1d4ed8;--pri-fg:#fff;--warn:#7c2d12;--warn-bg:#ffedd5}
@media (prefers-color-scheme:dark){:root{--bg:#0f172a;--card:#1e293b;--fg:#f1f5f9;--mut:#cbd5e1;--line:#475569;--pri:#93c5fd;--pri-fg:#0f172a;--warn:#fed7aa;--warn-bg:#431407}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
main{width:100%;max-width:440px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px}
h1{font-size:20px;line-height:1.3;margin:0 0 12px}p{margin:0 0 12px}.code{font:600 28px/1.2 ui-monospace,monospace;letter-spacing:.08em;margin:0 0 16px}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 16px}dt{color:var(--mut)}dd{margin:0;overflow-wrap:anywhere}
.warn{background:var(--warn-bg);color:var(--warn);border-radius:8px;padding:8px 12px}form{display:flex;flex-wrap:wrap;gap:12px;justify-content:flex-end}
button{font:inherit;min-height:44px;padding:0 16px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}
button.p{background:var(--pri);border-color:var(--pri);color:var(--pri-fg);font-weight:600}button:focus-visible{outline:3px solid var(--pri);outline-offset:2px}
</style></head><body><main>${body}</main></body></html>`;

export function connectPage({ code, device, email, stamp, action, ru }) {
  const t = k => esc(T[k][ru ? 1 : 0]);
  return shell(ru, T.title[ru ? 1 : 0], `<h1>${t("title")}</h1><p>${t("code")}</p><p class="code">${esc(code)}</p>
<dl><dt>${t("device")}</dt><dd>${esc(device)}</dd><dt>${t("who")}</dt><dd>${esc(email)}</dd></dl><p class="warn">${t("warn")}</p>
<form method="post" action="${esc(action)}"><input type="hidden" name="code" value="${esc(code)}"><input type="hidden" name="stamp" value="${esc(stamp)}"><button name="answer" value="cancel">${t("cancel")}</button><button class="p" name="answer" value="allow">${t("allow")}</button></form>`);
}
export function messagePage(kind, ru, email = "") {
  const [h, p] = T[kind][ru ? 1 : 0];
  return shell(ru, h, `<h1>${esc(h)}</h1><p>${esc(p.replace("{email}", email))}</p>`);
}
