# Chaos Club on Oracle Cloud (Always Free, Mumbai)

A free server that does not sleep, in Mumbai. You do steps 1 to 5 once (about an hour); after that every
`git push` reaches the server by itself within about 3 minutes, like Render.

**Good to know first**
- You choose your **home region** when you sign up and **cannot change it later**. Pick **India West (Mumbai)**.
- Oracle asks for a card to check you are a real person. Always Free things are not charged.
- Oracle may **stop a free server that looks idle for 7 days** (very low CPU, network and memory use). A game
  server is idle most of the week, so this can happen. Oracle emails you a week before. If it is stopped, open
  Compute > Instances and press **Start**; nothing is lost. To stop it happening at all, you can turn the account
  into **Pay As You Go**: Always Free things stay free, idle servers are no longer stopped, but anything you create
  that is NOT marked "Always Free" would be charged. If you do this, set a budget alert of 1 rupee (Billing >
  Budgets) so you hear at once if anything costs money.

## 1. Sign up
1. Go to https://cloud.oracle.com/free and press **Start for free**.
2. Home region: **India West (Mumbai)**.
3. Finish the card check and wait for the "your account is ready" email (minutes, sometimes longer).

## 2. Make an SSH key on your laptop (lets you log in to the server)
In PowerShell, one line at a time (press Enter at every question):
```
ssh-keygen -t ed25519
type $env:USERPROFILE\.ssh\id_ed25519.pub
```
Copy the line that starts with `ssh-ed25519` (it is your *public* key; it is safe to paste into Oracle).
Never share the file without `.pub` (that one is private).

## 3. Create the server
In the Oracle console: **menu > Compute > Instances > Create instance**.
1. Name: `chaos-club`.
2. **Image and shape > Edit**:
   - Image: **Canonical Ubuntu 24.04** (any 22.04 or 24.04 is fine).
   - Shape: **Ampere > VM.Standard.A1.Flex**, **1 OCPU, 6 GB** memory (it must say "Always Free-eligible").
     If it says *Out of capacity*, try again later, or use **Specialty and previous generation >
     VM.Standard.E2.1.Micro** (smaller, also free, usually available).
3. **Networking**: create a new virtual cloud network and public subnet (the defaults), and keep
   **Assign a public IPv4 address** switched on.
4. **Add SSH keys > Paste public keys**: paste the `ssh-ed25519 ...` line from step 2.
5. **Create**. When it shows **Running**, copy the **Public IP address** (like `140.245.12.34`).

## 4. Open the web ports in Oracle's network
On the instance page: click the **subnet** name > **Security** (or **Security Lists**) > the default security list
> **Add Ingress Rules**:
- Source CIDR `0.0.0.0/0`, IP protocol **TCP**, destination port range **80,443** > **Add**.

(The setup script opens the same ports in the server's own firewall.)

## 5. Log in and run the setup
In PowerShell (use your IP):
```
ssh ubuntu@140.245.12.34
```
Type `yes` the first time. You are now on the server (the prompt shows `ubuntu@chaos-club`). Run:
```
curl -fsSL https://raw.githubusercontent.com/yash09vedak-droid/gravity-kart/main/deploy/oracle/setup.sh | bash
```
It takes about 5 to 10 minutes (longer on the small E2 Micro). At the end it prints the game's address, like
`https://140-245-12-34.sslip.io`. Open it; the first visit can take a minute while the free https certificate
is issued. That is the new link for your friends.

Type `exit` to leave the server.

## Everyday use
- **Updates**: just `git push` as now. Within about 3 minutes the server pulls, builds and restarts.
  If a build fails, it keeps the old version running.
- **Is it running?** `ssh ubuntu@<ip>` then `sudo systemctl status chaos-club`
- **Logs**: `sudo journalctl -u chaos-club -n 50` (game) and `sudo journalctl -u chaos-club-update -n 30` (updates)
- **Restart**: `sudo systemctl restart chaos-club`
- **Secrets** (for example the Neon `DATABASE_URL` later): put them only in `/etc/chaos-club.env` on the server
  (`sudo nano /etc/chaos-club.env`, one `NAME=value` per line, then restart). Never in chat or GitHub.

## A nicer name (optional)
`<ip>.sslip.io` works with no sign-up. For a name like `chaosclub.duckdns.org`: sign in at https://www.duckdns.org,
create the name, set it to your server's IP, then on the server run
`DOMAIN=chaosclub.duckdns.org bash ~/gravity-kart/deploy/oracle/setup.sh`.

## Render
You can keep Render as a backup (it costs nothing) or delete it later. The two servers do not share rooms:
everyone in a room must use the same link.
