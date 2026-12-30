# INMAR Business IT Tools — MCP Server, CLI & GitHub Action

Zero-dependency **MCP Server (Remote Streamable HTTP + Local stdio)**, **CLI**, and **GitHub Action** for practical **SMB business IT diagnostics & planning** — built by **[INMAR d.o.o.](https://inmar.hr/)** (Croatia):

1. **Live Business E-mail Security Check (`check_business_email`):** Passive DNS audit covering MX & mail provider detection (Microsoft 365, Google Workspace, hosting), **SPF with RFC 7208 DNS lookup counter (`X/10`)**, 8 common **DKIM** selectors, **DMARC** spoofing protection, **Spamhaus ZEN RBL**, and **MTA-STS/TLS-RPT** — with ready-to-copy DNS TXT records.
2. **3-2-1 Backup, Cloud RTO & Downtime Cost Calculator (`calculate_backup_rto`):** Recommended 30-day 3-2-1 storage size, cloud restore hours vs. local NAS restore speed, and 1-day office downtime cost in EUR.
3. **Business Wi-Fi & POS Network Planner (`plan_business_wifi`):** Enterprise PoE Access Point count by area/floors/wall attenuation, PoE switch sizing, VLAN segmentation (`Business / POS / Guest`), and POS reliability risks.
4. **IT Maintenance & Croatian ZKS/NIS2 Estimator (`estimate_it_maintenance_nis2`):** Outsourced IT maintenance sizing for SMBs (1–25 users), annual savings vs. internal IT, Croatian **ZKS / NIS2** & Supply Chain assessment, and exposed **RDP port 3389** Zero-Trust VPN alerts.

- **Interactive Web Suite (Croatian):** [inmar.hr/alati/](https://inmar.hr/alati/)
- **Remote MCP Endpoint (Zero Install):** `https://inmar.hr/api/tools/mcp.php`
- **Public Knowledge MCP & A2A Docs:** [inmar.hr/za-agente/](https://inmar.hr/za-agente/)
- **No Login / No API Key Required:** Fair-use rate limit of 15 live DNS e-mail checks per 10 minutes per IP; all 3 planning calculators are instant and unlimited.

---

## 1. Connect AI Agents via MCP (Claude, Cursor, Antigravity, Windsurf, Hermes)

### Option A — Remote Streamable HTTP MCP (Recommended, Zero Installation)

```json
{
  "mcpServers": {
    "inmar-it-tools": {
      "url": "https://inmar.hr/api/tools/mcp.php"
    }
  }
}
```

### Option B — Local `stdio` MCP Server (Claude Desktop & Local Agents)

Requires Node.js >= 18, zero npm dependencies:

```bash
git clone https://github.com/kfazon/inmar-it-tools-cli.git
```

```json
{
  "mcpServers": {
    "inmar-it-tools": {
      "command": "node",
      "args": ["/absolute/path/to/inmar-it-tools-cli/bin/inmar-it-mcp.mjs"]
    }
  }
}
```

### Exposed MCP Tools

| Tool | Purpose | Network / Quota |
| :--- | :--- | :--- |
| `check_business_email(domain)` | Passive live audit of MX, SPF (`X/10` lookup limit), DKIM selectors, DMARC, Spamhaus ZEN RBL, MTA-STS + ready-to-copy DNS TXT fixes. | Live DNS (`15 / 10 min` per IP) |
| `calculate_backup_rto(users, data_gb, ...)` | 3-2-1 backup storage sizing, cloud vs. local NAS RTO restore hours, 1-day downtime EUR cost & risk score. | Local (0 quota) |
| `plan_business_wifi(area_m2, ...)` | Enterprise PoE AP count, switch sizing, Business/POS/Guest VLAN plan & POS risk check. | Local (0 quota) |
| `estimate_it_maintenance_nis2(users, ...)` | SMB IT maintenance package sizing, annual savings, Croatian ZKS/NIS2 Supply Chain check & RDP 3389 alert. | Local (0 quota) |

---

## 2. Command-Line Usage (CLI)

```bash
# Instant business e-mail security check with copy-paste SPF/DMARC fixes
node bin/inmar-it-tools.mjs check-email inmar.hr --show-fixes

# Fail CI/CD if e-mail security score drops below 80
node bin/inmar-it-tools.mjs check-email your-company.hr --fail-under 80

# Calculate 3-2-1 backup storage, cloud RTO, and 1-day downtime cost
node bin/inmar-it-tools.mjs backup-rto --users 10 --data-gb 1200 --speed-mbps 100

# Plan office/shop/warehouse Wi-Fi & POS network
node bin/inmar-it-tools.mjs wifi-plan --area 200 --floors 2 --walls concrete --devices 35 --space office

# Estimate SMB IT maintenance & Croatian ZKS/NIS2 readiness
node bin/inmar-it-tools.mjs maintenance-nis2 --users 12 --servers 1 --remote rdp --sector supply_chain
```

Add `--json` to any command for structured JSON output.

---

## 3. Use as a GitHub Action (Continuous E-mail Security Monitoring)

Monitor your company's SPF, DKIM, DMARC, and Spamhaus RBL posture weekly in GitHub Actions:

```yaml
name: Weekly Business E-mail Security Check
on:
  workflow_dispatch:
  schedule:
    - cron: '0 7 * * 1'

jobs:
  email-security:
    runs-on: ubuntu-latest
    steps:
      - name: Check SPF, DKIM, DMARC & Blacklist
        uses: kfazon/inmar-it-tools-cli@main
        with:
          domain: 'your-company.com'
          fail-under: '80'
          show-fixes: 'true'
```

---

## Security & Scope

- **Passive & read-only:** Never probes private IPs, localhost, or internal domains (strict SSRF protection). Zero PII stored.
- **Strictly business IT:** Focused on e-mail trust, backup continuity, business Wi-Fi/POS networks, and SMB IT maintenance/NIS2 (website SEO & web-performance audits live separately at [WebStartHub](https://tools.webstarthub.com/)).

## License

MIT © [INMAR d.o.o.](https://inmar.hr/)
