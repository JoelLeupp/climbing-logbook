# Hosting

```bash
docker compose up -d --build
```

The server listens on port 8787 and stores everything in the volume `logbook`. To update, pull the new
version and run the same command again. The database updates itself.

To start with an empty rented server, follow [server.md](server.md).

## Settings

| Variable       | Default                           | Meaning                                                      |
| -------------- | --------------------------------- | ------------------------------------------------------------ |
| `REGISTRATION` | `open`                            | `invite`: after the first account, only people with a code can register |
| `PORT`         | `8787`                            |                                                              |
| `HOST`         | `127.0.0.1`, in Docker `0.0.0.0`  | `0.0.0.0` lets other devices connect                         |
| `DATA_DIR`     | `data`, in Docker `/data`         | Database, photos, videos                                     |
| `BIND`         | `0.0.0.0`                         | Only for Docker: `127.0.0.1` lets only this computer connect, for use behind a reverse proxy |

With Docker, put `REGISTRATION` and `BIND` in a file named `.env` next to `compose.yaml`.

If the server is reachable from the internet, create your account first and then set
`REGISTRATION=invite`.

## https

Browsers allow GPS, installing and offline use only on https (and on `localhost`). Put the server behind a
reverse proxy with a certificate. With [Caddy](https://caddyserver.com) this is the whole configuration:

```
logbook.example.com {
    reverse_proxy localhost:8787
}
```

With nginx, also set `client_max_body_size 200m;` for photos and videos.

In a home network without a certificate, the browser version still works while connected, and the Android
app works fully.

## Disk space

Videos need by far the most: about 20 MB a minute, so 1000 minutes are 20 GB. A photo needs less than 1 MB. Over plain http,
browsers cannot make videos smaller and send them as they are, up to 200 MB each. See how much is used with
`docker compose exec logbook du -sh /data`.

## Backup

Stop the container for a moment and copy the volume:

```bash
docker compose stop
docker compose cp logbook:/data ./logbook-backup
docker compose start
```

Each person can also save their own backup under Settings in the app.

## Forgotten password

```bash
docker compose exec logbook node server/src/reset-password.ts someone@example.com
```

This prints a new password and logs the person out everywhere.
