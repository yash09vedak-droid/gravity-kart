# v1.71.2 (21 Dec 2026): Oracle Cloud hosting (Always Free, Mumbai)

No game changes. Render's free server stopped waking up on 21 Dec (deploy "Live", no logs, 502, usage well inside
the free limits), so Yash chose Oracle Cloud Always Free in Mumbai.

- `deploy/oracle/README.md`: step-by-step guide (sign-up with home region Mumbai, SSH key on Windows, the
  A1.Flex 1 OCPU / 6 GB server or the E2.1.Micro fallback, ports 80/443, one-line setup, everyday commands,
  DuckDNS name, the idle-reclaim rule and the Pay As You Go option).
- `deploy/oracle/setup.sh` (run once on the server): 2 GB swap, Node 22, clone + build, `chaos-club` systemd
  service (restarts on crash and at boot, `/etc/chaos-club.env` for secrets), VM firewall 80/443, Caddy https
  on `<ip>.sslip.io` (or `DOMAIN=...`), and a timer that runs the updater every 3 minutes.
- `deploy/oracle/update.sh`: when GitHub main has a new commit: pull, `npm ci`, build, restart. A failed build goes
  back to the last good commit and that commit is not tried again until a new push. Tested here with a fake repo
  (no change / new commit / broken build / fix).
- Not tested on a real Oracle VM (Claude cannot reach one).
