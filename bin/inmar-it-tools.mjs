#!/usr/bin/env node
/**
 * INMAR Business IT Tools — Zero-Dependency CLI (Node >= 18)
 *
 * Commands:
 *   inmar-it-tools check-email <domain> [--show-fixes] [--fail-under <0-100>] [--json]
 *   inmar-it-tools backup-rto --users 10 --data-gb 1000 [--speed-mbps 100] [--hourly-eur 22] [--json]
 *   inmar-it-tools wifi-plan --area 180 [--floors 1] [--walls brick] [--devices 25] [--space office] [--json]
 *   inmar-it-tools maintenance-nis2 --users 10 [--servers 1] [--sites 1] [--remote vpn|rdp|none] [--sector standard|supply_chain|regulated] [--json]
 */

import { appendFileSync } from 'node:fs';

const API_URL = process.env.INMAR_TOOLS_API_URL || 'https://inmar.hr/api/domain-check.php';

export function calcBackupRto(opts = {}) {
  const users = Math.max(1, Math.min(100, Number(opts.users ?? 8)));
  const dataGb = Math.max(10, Math.min(50000, Number(opts.data_gb ?? opts.dataGb ?? 500)));
  const speedMbps = Math.max(5, Math.min(10000, Number(opts.speed_mbps ?? opts.speedMbps ?? 100)));
  const hourlyEur = Math.max(5, Math.min(200, Number(opts.hourly_eur ?? opts.hourlyEur ?? 22)));
  const hasOffsite = Boolean(opts.has_offsite ?? opts.hasOffsite ?? false);
  const hasRestoreTest = Boolean(opts.has_restore_test ?? opts.hasRestoreTest ?? false);
  const hasMonitor = Boolean(opts.has_monitor ?? opts.hasMonitor ?? false);
  const hasImmutable = Boolean(opts.has_immutable ?? opts.hasImmutable ?? false);
  const hasUps = Boolean(opts.has_ups ?? opts.hasUps ?? false);

  const neededGb = Math.round(dataGb * 1.65);
  const gbPerHour = Math.max(2, speedMbps * 0.3375);
  const cloudRtoHours = Number(Math.max(0.5, dataGb / gbPerHour).toFixed(1));
  const localRtoHours = Number(Math.max(0.3, dataGb / 320).toFixed(1));
  const dayCostEur = Math.round(users * 8 * hourlyEur);
  const restoreDays = Math.max(1, Math.ceil(cloudRtoHours / 8));
  const worstCaseEur = dayCostEur * Math.min(5, restoreDays);

  let risk = 0;
  const gaps = [];
  if (!hasOffsite) { risk += 32; gaps.push('Missing encrypted off-site 3-2-1 copy.'); }
  if (!hasRestoreTest) { risk += 28; gaps.push('No verified restore test in the last 90 days.'); }
  if (!hasMonitor) { risk += 18; gaps.push('No automated daily backup failure alert.'); }
  if (!hasImmutable) { risk += 12; gaps.push('Backups not isolated from shared network folders (ransomware risk).'); }
  if (!hasUps) { risk += 10; gaps.push('Server/NAS lacks verified UPS graceful shutdown.'); }

  let rec;
  if (risk >= 60 && users >= 6) {
    const pkg = users > 15 ? 'kontinuitet-veci-opseg' : 'kontinuitet-team';
    rec = {
      service: 'odrzavanje',
      package: pkg,
      title: users > 15 ? 'Extended Scope (Managed IT + 3-2-1 Backup)' : 'Continuity Team (Managed IT + 3-2-1 Backup)',
      price: users > 15 ? 'from €650/mo' : 'from €490/mo',
    };
  } else if (!hasOffsite || !hasMonitor || !hasRestoreTest) {
    rec = {
      service: 'backup',
      package: 'idea-backup-nadzor',
      title: '3-2-1 Backup & 24h Monitoring',
      price: 'from €79/mo (setup from €290)',
    };
  } else {
    rec = {
      service: 'it-pregled',
      package: 'provjera-poslovnog-it-a',
      title: 'Business IT Entry Audit & SHA-256 Restore Verification',
      price: '€390',
    };
  }
  rec.contact_url = `https://inmar.hr/kontakt/?usluga=${rec.service}&paket=${rec.package}`;

  return {
    ok: true,
    inputs: { users, data_gb: dataGb, speed_mbps: speedMbps, hourly_eur: hourlyEur },
    recommended_321_storage_gb: neededGb,
    cloud_rto_hours: cloudRtoHours,
    local_nas_rto_hours: localRtoHours,
    one_day_downtime_cost_eur: dayCostEur,
    worst_case_cloud_restore_cost_eur: worstCaseEur,
    risk_score: risk,
    gaps,
    recommended_inmar_service: rec,
    tool_url: 'https://inmar.hr/alati/kalkulator-backupa-i-zastoja/',
  };
}

export function planBusinessWifi(opts = {}) {
  const area = Math.max(20, Math.min(10000, Number(opts.area_m2 ?? opts.area ?? 160)));
  const floors = Math.max(1, Math.min(10, Number(opts.floors ?? 1)));
  const rawWalls = String(opts.walls ?? 'brick').toLowerCase();
  const walls = ['open', 'drywall', 'brick', 'concrete'].includes(rawWalls) ? rawWalls : 'brick';
  const rawSpace = String(opts.space_type ?? opts.spaceType ?? 'office').toLowerCase();
  const space = ['office', 'retail', 'hospitality', 'warehouse'].includes(rawSpace) ? rawSpace : 'office';
  const devices = Math.max(1, Math.min(500, Number(opts.devices ?? 25)));
  const ispOnly = opts.isp_only !== undefined ? Boolean(opts.isp_only) : true;
  const posWifi = opts.pos_wifi !== undefined ? Boolean(opts.pos_wifi) : true;
  const guestsShared = opts.guests_shared !== undefined ? Boolean(opts.guests_shared) : true;
  const no4g = opts.no_4g !== undefined ? Boolean(opts.no_4g) : true;

  const cov = { open: 150, drywall: 110, brick: 75, concrete: 50 }[walls];
  const apsByArea = Math.ceil((area / floors) / cov) * floors;
  const apsByDensity = Math.ceil(devices / (space === 'hospitality' ? 28 : 32));
  const apCount = Math.max(floors, apsByArea, apsByDensity);

  const risks = [];
  if (ispOnly) risks.push('Single ISP router bottleneck for business traffic and DNS stability.');
  if (posWifi) risks.push('POS/fiscalization on shared Wi-Fi risks checkout drops (recommend wired or dedicated POS VLAN).');
  if (guestsShared) risks.push('Guests/personal phones share LAN with office PCs and POS (security & congestion risk).');
  if (no4g) risks.push('No automatic 4G/LTE failover during ISP outages.');
  if (walls === 'concrete' && apCount >= 2) risks.push('Reinforced concrete severely attenuates 5 GHz — wired PoE APs mandatory (no repeaters).');

  return {
    ok: true,
    inputs: { area_m2: area, floors, walls, devices, space_type: space },
    recommended_poe_ap_count: apCount,
    recommended_switch: apCount <= 4 ? '1× managed 8-port PoE switch' : '1× managed 16-port PoE switch',
    vlan_plan: (posWifi || guestsShared)
      ? '3 isolated VLANs: Business LAN, POS/Fiscalization, Guest Wi-Fi'
      : '2 isolated VLANs: Business LAN, Guest Wi-Fi',
    risks,
    recommended_inmar_service: {
      service: 'wifi-pos',
      package: 'wifi-pos-dijagnostika',
      title: 'On-Site Business Wi-Fi & POS Diagnostics',
      price: 'from €290',
      contact_url: 'https://inmar.hr/kontakt/?usluga=wifi-pos&paket=wifi-pos-dijagnostika',
    },
    tool_url: 'https://inmar.hr/alati/planer-poslovnog-wifi-i-pos-mreze/',
  };
}

export function estimateMaintenanceNis2(opts = {}) {
  const users = Math.max(1, Math.min(25, Number(opts.users ?? 10)));
  const servers = Math.max(0, Math.min(10, Number(opts.servers ?? 1)));
  const sites = Math.max(1, Math.min(10, Number(opts.sites ?? 1)));
  const remote = ['none', 'vpn', 'rdp'].includes(opts.remote_mode ?? opts.remote) ? (opts.remote_mode ?? opts.remote) : 'vpn';
  const sector = ['standard', 'supply_chain', 'regulated'].includes(opts.sector) ? opts.sector : 'supply_chain';
  const backup321 = Boolean(opts.backup321 ?? false);
  const mfa = Boolean(opts.mfa ?? false);
  const emailAuth = Boolean(opts.email_auth ?? opts.emailAuth ?? false);
  const docs = Boolean(opts.docs ?? false);

  let pkgId = 'kontinuitet-team';
  let pkgName = 'Continuity Team';
  let monthly = 490;
  if (users <= 5 && servers === 0 && sites === 1) {
    pkgId = 'kontinuitet-start';
    pkgName = 'Continuity Start';
    monthly = 290;
  } else if (users > 15 || servers >= 2 || sites >= 2) {
    pkgId = 'kontinuitet-veci-opseg';
    pkgName = 'Extended Scope (16-25 users / multi-site)';
    monthly = 650;
  }

  const nisMap = {
    regulated: 'Possible direct EU/Croatian NIS2 (ZKS) obligation (24h early warning, 72h incident report, 30d final report)',
    supply_chain: 'Indirect NIS2 Supply Chain exposure (larger enterprise/public partners request written backup, MFA & access evidence)',
    standard: 'No direct NIS2 registration expected; baseline cyber hygiene recommended',
  };

  const gaps = [];
  if (remote === 'rdp') gaps.push('CRITICAL: Exposed RDP (port 3389) — top SMB ransomware entry vector. Replace with Zero-Trust VPN immediately.');
  if (!backup321) gaps.push('Missing verified 3-2-1 backup & quarterly restore test.');
  if (!mfa) gaps.push('Key mail and admin accounts lack MFA.');
  if (!emailAuth) gaps.push('Business domain lacks verified SPF/DKIM/DMARC.');
  if (!docs) gaps.push('Missing written IT Passport & access inventory owned by the company.');

  let secondary;
  if (remote === 'rdp') {
    secondary = { service: 'pristupi', package: 'idea-zero-trust-vpn', title: 'Secure Remote Work (Zero-Trust VPN)', price: 'from €240' };
  } else if (sector !== 'standard' && gaps.length >= 2) {
    secondary = { service: 'it-pregled', package: 'idea-kiberneticka-higijena', title: 'Baseline Cyber Hygiene Hardening', price: 'from €490' };
  } else {
    secondary = {
      service: 'it-pregled',
      package: users > 10 ? 'prosirena-provjera' : 'provjera-poslovnog-it-a',
      title: users > 10 ? 'Extended Business IT Audit' : 'Business IT Entry Audit',
      price: users > 10 ? 'from €590' : '€390',
    };
  }
  secondary.contact_url = `https://inmar.hr/kontakt/?usluga=${secondary.service}&paket=${secondary.package}`;

  return {
    ok: true,
    inputs: { users, servers, sites, remote_mode: remote, sector },
    recommended_package: {
      id: pkgId,
      name: pkgName,
      monthly_from_eur: monthly,
      price_display: `from €${monthly}/mo (VAT-exempt final price)`,
      per_user_eur_month: Math.round(monthly / users),
      estimated_annual_savings_vs_internal_it_eur: Math.max(0, (2200 - monthly) * 12),
      contact_url: `https://inmar.hr/kontakt/?usluga=odrzavanje&paket=${pkgId}`,
    },
    nis2_zks_assessment: nisMap[sector],
    security_gaps: gaps,
    recommended_first_step: secondary,
    tool_url: 'https://inmar.hr/alati/kalkulator-it-odrzavanja/',
  };
}

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(tok);
    }
  }
  return { flags, positional };
}

async function runCli() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(`INMAR Business IT Tools CLI v1.0.0 (https://inmar.hr/alati/)

Usage:
  inmar-it-tools check-email <domain> [--show-fixes] [--fail-under <0-100>] [--json]
  inmar-it-tools backup-rto --users 10 --data-gb 1000 [--speed-mbps 100] [--hourly-eur 22] [--json]
  inmar-it-tools wifi-plan --area 180 [--floors 1] [--walls open|drywall|brick|concrete] [--devices 25] [--space office|retail|hospitality|warehouse] [--json]
  inmar-it-tools maintenance-nis2 --users 10 [--servers 1] [--sites 1] [--remote vpn|rdp|none] [--sector standard|supply_chain|regulated] [--json]
`);
    process.exit(0);
  }

  const { flags, positional } = parseFlags(rest);
  const asJson = Boolean(flags.json);

  if (cmd === 'check-email') {
    const domain = positional[0] || flags.domain;
    if (!domain) {
      console.error('Error: domain is required (e.g. inmar-it-tools check-email inmar.hr)');
      process.exit(2);
    }
    const res = await fetch(API_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'inmar-it-tools-cli/1.0.0 (+https://github.com/kfazon/inmar-it-tools-cli)',
      },
      body: JSON.stringify({ domain, mode: 'email', lang: 'en' }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      console.error('Audit failed:', data.error || `HTTP ${res.status}`);
      process.exit(1);
    }
    if (flags['github-output'] && process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `score=${data.score}\ngrade=${data.grade}\nissues_count=${data.issues_count}\n`);
    }
    if (asJson) {
      console.log(JSON.stringify(data, null, 2));
    } else {
      console.log(`\nINMAR Business E-mail Security Check — ${data.domain}`);
      console.log(`Score: ${data.score}/100 (Grade ${data.grade}) | Provider: ${data.provider}`);
      console.log(`${data.verdict}\n`);
      for (const it of data.items || []) {
        const icon = it.status === 'ok' ? 'PASS' : it.status === 'warn' ? 'WARN' : 'FAIL';
        console.log(`  [${icon}] ${it.label}: ${it.value}`);
        console.log(`         ${it.why}`);
      }
      if (flags['show-fixes'] && Array.isArray(data.dns_suggestions) && data.dns_suggestions.length) {
        console.log('\nRecommended DNS TXT records:');
        for (const s of data.dns_suggestions) {
          console.log(`  - ${s.label} (${s.type} ${s.host}): ${s.value}`);
        }
      }
      console.log(`\nInteractive report: ${data.tool_url}`);
      if (data.cta?.title) console.log(`Suggested remediation: ${data.cta.title} (${data.cta.price}) -> ${data.cta.contact_url}\n`);
    }
    const minScore = Number(flags['fail-under'] || 0);
    if (minScore > 0 && Number(data.score) < minScore) {
      console.error(`Score ${data.score} is below --fail-under ${minScore}`);
      process.exit(1);
    }
    return;
  }

  if (cmd === 'backup-rto') {
    const out = calcBackupRto({
      users: flags.users,
      data_gb: flags['data-gb'] ?? flags.dataGb,
      speed_mbps: flags['speed-mbps'],
      hourly_eur: flags['hourly-eur'],
      has_offsite: flags.offsite,
      has_restore_test: flags['restore-test'],
      has_monitor: flags.monitor,
      has_immutable: flags.immutable,
      has_ups: flags.ups,
    });
    console.log(asJson ? JSON.stringify(out, null, 2) : `3-2-1 Storage: ${out.recommended_321_storage_gb} GB | Cloud RTO: ${out.cloud_rto_hours} h (Local NAS: ${out.local_nas_rto_hours} h) | 1-Day Downtime Cost: ~€${out.one_day_downtime_cost_eur} | Risk: ${out.risk_score}/100 | Service: ${out.recommended_inmar_service.title} (${out.recommended_inmar_service.price})`);
    return;
  }

  if (cmd === 'wifi-plan') {
    const out = planBusinessWifi({
      area_m2: flags.area ?? flags['area-m2'],
      floors: flags.floors,
      walls: flags.walls,
      devices: flags.devices,
      space_type: flags.space,
    });
    console.log(asJson ? JSON.stringify(out, null, 2) : `Recommended APs: ${out.recommended_poe_ap_count}× PoE AP | Switch: ${out.recommended_switch} | VLANs: ${out.vlan_plan} | Service: ${out.recommended_inmar_service.title} (${out.recommended_inmar_service.price})`);
    return;
  }

  if (cmd === 'maintenance-nis2') {
    const out = estimateMaintenanceNis2({
      users: flags.users,
      servers: flags.servers,
      sites: flags.sites,
      remote_mode: flags.remote,
      sector: flags.sector,
      backup321: flags.backup321,
      mfa: flags.mfa,
      email_auth: flags['email-auth'],
      docs: flags.docs,
    });
    console.log(asJson ? JSON.stringify(out, null, 2) : `Package: ${out.recommended_package.name} (${out.recommended_package.price_display}) | NIS2: ${out.nis2_zks_assessment} | First step: ${out.recommended_first_step.title} (${out.recommended_first_step.price})`);
    return;
  }

  console.error(`Unknown command: ${cmd}. Run --help for usage.`);
  process.exit(2);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
