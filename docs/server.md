# Your own server

From an empty Ubuntu 24.04 server, such as a Hetzner CX23, to a logbook your friends can open. Claude Code
runs on the server and does most of it. You need a Claude subscription and, for https, a domain. It is easier on a computer
than on a phone.

## 1. Connect

Hetzner sends the address and the root password by email. Open a terminal (on Windows: PowerShell) and type,
with your address:

```bash
ssh root@203.0.113.10
```

Answer `yes`, then enter the password. Nothing appears while you type it. The server asks for the old
password once more and then for a new one. Choose a long one and keep it in your password manager.

If the server refuses the password, open the server in the Hetzner Console and log in with the console
button at the top right.

## 2. Set it up

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/JoelLeupp/climbing-logbook/main/deploy/setup.sh)"
```

After a few minutes it shows a link. Open it, sign in to Claude and paste the code back into the terminal.
Then answer both questions with `y`, and press Ctrl+C when a claude.ai link appears.

The [script](../deploy/setup.sh) updates Ubuntu, closes everything except SSH and the web, installs Docker and
Claude Code, and keeps Claude connected, also after a restart. Claude may do everything on this server, so
protect your Claude account well. If Claude is ever signed out, run `connect-claude` on the server.

## 3. Let Claude do the rest

At the company where you bought the domain, add an `A` record that points to the address of the server.
Then open the session **Server** at [claude.ai/code](https://claude.ai/code) or in the Code tab of the Claude
app, and write, with your domain:

> Set up the climbing logbook at logbook.example.com. Follow docs/server.md in its repository.

Create your account in the logbook as soon as it is online. The first account needs no invite code, all others do.

## For Claude: the logbook on this server

1. Clone the repository to `/srv/climbing-logbook`. Write `.env` there with `BIND=127.0.0.1` and
   `REGISTRATION=invite`. Start it with `docker compose up -d --build --wait`.
2. Check that the domain points to this server. Install Caddy from its official Ubuntu packages and add the
   block from [hosting.md](hosting.md#https). Check `https://<domain>/api/health` from outside.
3. Ask the owner to create the first account now.
4. Back up every night, the way [hosting.md](hosting.md#backup) describes. Keep 7 days, watch the disk space,
   and restore one backup into a second container to see that it works. A copy on the same server does not
   help when the server is lost, so ask the owner to turn on Backups in the Hetzner Console, which costs
   extra, or to choose another place.
5. Suggest turning off SSH login with a password. Remote Control and the Hetzner Console still work without it.
   Do it only after the owner has agreed.
6. To update: back up, `git pull`, then the command from step 1. The server first, the Android app after it.
