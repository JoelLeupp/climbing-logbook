#!/usr/bin/env bash
# Sets up a fresh Ubuntu server for this and other apps. See docs/server.md.
# Running it again is safe.
set -euo pipefail
umask 022

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

packages() {
  say 'Updating Ubuntu'
  # A new server is still busy with its own first start.
  if command -v cloud-init > /dev/null; then cloud-init status --wait > /dev/null || true; fi
  export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
  apt=(apt-get -y -q -o DPkg::Lock::Timeout=600 -o Dpkg::Options::=--force-confold)
  "${apt[@]}" update
  "${apt[@]}" upgrade
  "${apt[@]}" install ca-certificates curl fail2ban git python3-systemd sqlite3 sudo ufw unattended-upgrades

  # Security updates install themselves. A restart happens at night, only when an update needs it.
  cat > /etc/apt/apt.conf.d/60-server <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-WithUsers "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:00";
CONF
}

swap() {
  # Building an app next to running ones can need more than the memory of a small server.
  if [ -n "$(swapon --noheadings --show)" ] || [ -e /swapfile ]; then return; fi
  say 'Adding 2 GB of swap'
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile > /dev/null
  if swapon /swapfile; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else
    echo 'This server cannot use swap. Going on without it.'
    rm /swapfile
  fi
}

firewall() {
  say 'Closing everything except SSH and the web'
  ufw allow OpenSSH
  ufw allow 80/tcp
  ufw allow 443
  ufw --force enable
  # Blocks an address for a while after several wrong passwords.
  printf '[sshd]\nenabled = true\nbackend = systemd\n' > /etc/fail2ban/jail.d/sshd.local
  systemctl enable fail2ban
  systemctl restart fail2ban
}

docker_engine() {
  if docker compose version > /dev/null 2>&1; then return; fi
  say 'Installing Docker'
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  # shellcheck source=/dev/null
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc]" \
    "https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  "${apt[@]}" update
  "${apt[@]}" install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  if [ ! -e /etc/docker/daemon.json ]; then
    # Without a limit, the logs of an app grow until the disk is full.
    echo '{ "log-driver": "local" }' > /etc/docker/daemon.json
    systemctl restart docker
  fi
}

claude_code() {
  say 'Installing Claude Code'
  if ! id claude > /dev/null 2>&1; then useradd --create-home --shell /bin/bash claude; fi
  usermod -aG docker claude
  # Claude manages the whole server, so it may do everything here.
  echo 'claude ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/claude
  chmod 440 /etc/sudoers.d/claude
  chown claude:claude /srv
  if [ ! -x /home/claude/.local/bin/claude ]; then
    sudo -iu claude bash -o pipefail -c 'curl -fsSL https://claude.ai/install.sh | bash'
  fi

  cat > /etc/systemd/system/claude.service <<'CONF'
[Unit]
Description=Claude Code Remote Control
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=0

[Service]
User=claude
WorkingDirectory=/srv
Environment=PATH=/home/claude/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ExecStart=/home/claude/.local/bin/claude remote-control --name Server --spawn same-dir
Restart=always
RestartSec=30

[Install]
WantedBy=multi-user.target
CONF
  systemctl daemon-reload

  cat > /usr/local/bin/connect-claude <<'CONF'
#!/usr/bin/env bash
# Signs Claude Code in and keeps it reachable from claude.ai/code and the Claude app.
set -euo pipefail
if [ "$(id -u)" != 0 ]; then exec sudo "$0"; fi
as_claude() { sudo -iu claude bash -lc "export PATH=\$HOME/.local/bin:\$PATH; cd /srv; $1"; }

systemctl stop claude
if ! as_claude 'claude auth status' > /dev/null 2>&1; then
  printf '\nOpen the link below, sign in to Claude, and paste the code here.\n\n'
  as_claude 'claude auth login'
fi
printf '\nAnswer each question with y. When you see a claude.ai link, press Ctrl+C.\n\n'
trap : INT
as_claude 'claude remote-control --name Server --spawn same-dir' || true
trap - INT

systemctl enable claude
systemctl restart claude
sleep 15
if [ "$(systemctl show claude -p ActiveState --value)" != active ]; then
  printf '\nClaude did not stay connected. Its last messages:\n\n'
  journalctl -u claude -n 20 --no-pager
  printf '\nRun connect-claude to try again.\n'
  exit 1
fi
printf '\nDone. Open claude.ai/code or the Code tab of the Claude app: the session is called Server.\n'
CONF
  chmod 755 /usr/local/bin/connect-claude

  if [ ! -e /srv/CLAUDE.md ]; then
    cat > /srv/CLAUDE.md <<'CONF'
# This server

A small Ubuntu server for several personal apps. You manage it, with `sudo` and Docker. The owner reads
along on a phone and is not a server administrator, so explain in plain words.

- One folder for each app: `/srv/<app>`, started with Docker Compose.
- Docker goes around the firewall. Publish ports only on `127.0.0.1`, never on all addresses.
- Caddy, installed on the server itself, is the only way in. It gets the https certificates. One block per app.
- Open so far: SSH, 80 and 443. Security updates of Ubuntu install themselves, restarts happen at 03:00 UTC.
- Passwords and keys stay in `.env` files here. Never commit them or show them in the chat.
- Ask before you delete data, change how to log in, or open a port.
- Keep this file up to date when something changes.

The first app is https://github.com/JoelLeupp/climbing-logbook. `docs/server.md` there lists what to do.
CONF
    chown claude:claude /srv/CLAUDE.md
  fi
}

main() {
  if [ "$(id -u)" != 0 ]; then echo 'Run this as root.' >&2; exit 1; fi
  if ! grep -qx 'ID=ubuntu' /etc/os-release; then echo 'This script is for Ubuntu.' >&2; exit 1; fi
  packages
  swap
  firewall
  docker_engine
  claude_code
  say 'The server is ready'
  if [ -t 0 ]; then
    connect-claude
  else
    echo 'Now run: connect-claude'
  fi
}

# Last, so that an interrupted download does nothing.
main
