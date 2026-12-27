# Cloud vault server

Keeps MöbiusCAD vaults on a computer of your own and lets you in with Cloudflare Access (free for up to 50 people).
One small Node program without packages; the files stay plain folders you can copy at any time.

- `https://<your site>/vault/connect` is the sign-in page. **Only this path is behind Cloudflare Access.** The server
  checks Cloudflare's signed token itself (signature, team, application, time) and the e-mail against its own list.
- `https://<your site>/vault/api/…` is what the app talks to. Every device gets a key of its own when you press Allow
  on the sign-in page; the server keeps only the key's hash. A device not used for 60 days has to sign in again, and
  you can sign one out in **Vault ▸ Manage cloud vaults… ▸ Signed-in devices**.

## Set it up

1. **Cloudflare**: Zero Trust ▸ Access ▸ Applications ▸ Add an application ▸ Self-hosted. Domain = your site, path =
   `vault/connect`. Policy: Allow, Emails, your address. After saving, copy the **Application Audience (AUD) tag**.
2. **Settings**: a file with these lines (`chmod 600`):

   ```
   ACCESS_TEAM=yourteam.cloudflareaccess.com
   ACCESS_AUD=<the AUD tag>
   VAULT_USERS=you@example.com=Your name
   VAULT_LIMIT_GB=5
   ```

   `VAULT_USERS` is a comma-separated list; the part after `=` is the name shown in the vault. Taking an address off the
   list (and restarting) shuts all its devices out.
3. **Run it**: `docker build -t mobiuscad-vault . && docker run -d --restart unless-stopped --env-file vault.env
   -v /path/to/data:/data -p 127.0.0.1:8080:8080 mobiuscad-vault` (the data folder must be writable by user 1000).
4. **Web server**: pass `/vault/` to it unchanged, with `X-Real-IP` set to the visitor and a body limit of at least 20 MB.
   Better still, run it in a closed network, as below.
5. In MöbiusCAD: **Vault ▸ Connect a cloud vault…**, type your site's address.

## Closed network

The server needs the internet for one thing: Cloudflare's public keys. Let the computer itself fetch them, say hourly
from cron, into a folder of their own (write a new file, then rename it):
`https://<your team>.cloudflareaccess.com/cdn-cgi/access/certs`. Mount that folder read-only and set
`ACCESS_KEYS_FILE=/keys/certs.json`. Then the vault can live in a Docker network made with `--internal`, where a
break-in reaches neither the other containers, nor the computer, nor your home network, nor the internet. Put only the
web server in that network, run the container with `--read-only --cap-drop ALL --security-opt no-new-privileges` as a
user that exists nowhere else, and mount nothing but those two folders. Cloudflare changes its keys every few weeks and
keeps the old one valid for a week, so a few missed fetches do no harm.

## The data folder

`vaults/<name>/` holds the working files and `.mcadvault/` (versions, records, history), the same layout as a vault in
a folder. `trash/` holds deleted vaults for 30 days, `state/` the devices and an index. Equal files share one place on
the disk (hard links), so copy with `rsync -aH` or `cp -a`, and do not edit files there in place. Back the folder up:
the server keeps one copy.

`npm test` runs the server's tests.
