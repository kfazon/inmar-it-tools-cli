#!/usr/bin/env node
/**
 * INMAR Business IT Tools — Local stdio MCP Server (zero dependencies, Node >= 18)
 *
 * Implements Model Context Protocol (JSON-RPC 2.0 over stdio) for Claude Desktop,
 * Cursor, Antigravity, Windsurf, Hermes, and any MCP-compatible AI agent.
 *
 * Tools exposed:
 *   - check_business_email(domain)           -> forwarded to https://inmar.hr/api/tools/mcp.php
 *   - calculate_backup_rto(users, data_gb)   -> computed locally (0 network calls)
 *   - plan_business_wifi(area_m2, ...)       -> computed locally (0 network calls)
 *   - estimate_it_maintenance_nis2(users)    -> computed locally (0 network calls)
 */

import readline from 'node:readline';
import { calcBackupRto, planBusinessWifi, estimateMaintenanceNis2 } from './inmar-it-tools.mjs';

const REMOTE_MCP_URL = process.env.INMAR_TOOLS_MCP_URL || 'https://inmar.hr/api/tools/mcp.php';
const VERSION = '1.0.0';
const SUPPORTED_PROTOCOLS = new Set(['2025-03-26', '2025-06-18', '2025-11-25', '2026-07-28']);

const TOOLS = [
  {
    name: 'check_business_email',
    description:
      'Run a live passive DNS audit of a business domain e-mail setup: MX & provider detection (Microsoft 365, Google Workspace, hosting), SPF with RFC 7208 DNS lookup counter (X/10), 8 common DKIM selectors, DMARC spoofing protection, Spamhaus ZEN RBL, MTA-STS/TLS-RPT, and copy-paste DNS TXT fixes. Fair use: 15 checks / 10 min per IP.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          minLength: 3,
          maxLength: 190,
          description: 'Public business domain or e-mail address (e.g. "inmar.hr" or "info@company.com"). Private/local domains are blocked.',
        },
        lang: {
          type: 'string',
          enum: ['en', 'hr'],
          default: 'en',
          description: 'Output language: "en" (default) or "hr".',
        },
      },
      required: ['domain'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'calculate_backup_rto',
    description:
      'Calculate recommended 3-2-1 backup capacity (30-day version retention), realistic cloud restore time (RTO) vs. local NAS restore time by internet speed, 1-day office downtime cost in EUR, risk score, and matching INMAR service. Computed locally with zero quota usage.',
    inputSchema: {
      type: 'object',
      properties: {
        users: { type: 'integer', minimum: 1, maximum: 100 },
        data_gb: { type: 'number', minimum: 10, maximum: 50000 },
        speed_mbps: { type: 'number', minimum: 5, maximum: 10000, default: 100 },
        hourly_eur: { type: 'number', minimum: 5, maximum: 200, default: 22 },
        has_offsite: { type: 'boolean', default: false },
        has_restore_test: { type: 'boolean', default: false },
        has_monitor: { type: 'boolean', default: false },
        has_immutable: { type: 'boolean', default: false },
        has_ups: { type: 'boolean', default: false },
      },
      required: ['users', 'data_gb'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'plan_business_wifi',
    description:
      'Estimate enterprise PoE Access Point count, PoE switch sizing, VLAN segmentation (Business / POS / Guest), and POS/Wi-Fi reliability risks for offices, retail shops, hospitality venues, or warehouses. Computed locally.',
    inputSchema: {
      type: 'object',
      properties: {
        area_m2: { type: 'number', minimum: 20, maximum: 10000 },
        floors: { type: 'integer', minimum: 1, maximum: 10, default: 1 },
        walls: { type: 'string', enum: ['open', 'drywall', 'brick', 'concrete'], default: 'brick', description: 'Wall attenuation material: open, drywall, brick, or concrete.' },
        devices: { type: 'integer', minimum: 1, maximum: 500, default: 25 },
        space_type: { type: 'string', enum: ['office', 'retail', 'hospitality', 'warehouse'], default: 'office' },
        isp_only: { type: 'boolean', default: true },
        pos_wifi: { type: 'boolean', default: true },
        guests_shared: { type: 'boolean', default: true },
        no_4g: { type: 'boolean', default: true },
      },
      required: ['area_m2'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'estimate_it_maintenance_nis2',
    description:
      'Estimate monthly outsourced IT maintenance package for Croatian SMBs (1-25 users), per-user cost, annual savings vs. hiring internal IT, Croatian ZKS / NIS2 & Supply Chain exposure, and RDP port 3389 Zero-Trust VPN alert. Computed locally.',
    inputSchema: {
      type: 'object',
      properties: {
        users: { type: 'integer', minimum: 1, maximum: 25 },
        servers: { type: 'integer', minimum: 0, maximum: 10, default: 1 },
        sites: { type: 'integer', minimum: 1, maximum: 10, default: 1 },
        remote_mode: { type: 'string', enum: ['none', 'vpn', 'rdp'], default: 'vpn' },
        sector: { type: 'string', enum: ['standard', 'supply_chain', 'regulated'], default: 'supply_chain' },
        backup321: { type: 'boolean', default: false },
        mfa: { type: 'boolean', default: false },
        email_auth: { type: 'boolean', default: false },
        docs: { type: 'boolean', default: false },
      },
      required: ['users'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleRequest(req) {
  const id = req?.id ?? null;
  const method = req?.method;
  const params = req?.params || {};

  if (!('id' in req)) return; // Notification

  if (method === 'initialize') {
    const pv = SUPPORTED_PROTOCOLS.has(params.protocolVersion) ? params.protocolVersion : '2025-06-18';
    return send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: pv,
        serverInfo: { name: 'inmar-business-it-tools', title: 'INMAR Business IT Tools MCP', version: VERSION },
        capabilities: { tools: {} },
        instructions: 'Read-only SMB business IT diagnostic and planning tools by INMAR d.o.o. (https://inmar.hr/alati/).',
      },
    });
  }

  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });

  if (method === 'tools/call') {
    const name = params.name;
    const args = params.arguments || {};

    if (name === 'calculate_backup_rto') {
      const out = calcBackupRto(args);
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false } });
    }
    if (name === 'plan_business_wifi') {
      const out = planBusinessWifi(args);
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false } });
    }
    if (name === 'estimate_it_maintenance_nis2') {
      const out = estimateMaintenanceNis2(args);
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false } });
    }
    if (name === 'check_business_email') {
      try {
        const res = await fetch(REMOTE_MCP_URL, {
          method: 'POST',
          signal: AbortSignal.timeout(20000),
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            'User-Agent': `inmar-it-mcp/${VERSION} (+https://github.com/kfazon/inmar-it-tools-cli)`,
          },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { lang: 'en', ...args } } }),
        });
        const data = await res.json();
        if (data?.result) return send({ jsonrpc: '2.0', id, result: data.result });
        return send({ jsonrpc: '2.0', id, error: data?.error || { code: -32000, message: 'Remote MCP call failed' } });
      } catch (err) {
        return send({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: `Remote audit error: ${err instanceof Error ? err.message : String(err)}` }], isError: true },
        });
      }
    }
    return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${name}` } });
  }

  return send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    handleRequest(req).catch((err) => {
      send({ jsonrpc: '2.0', id: req?.id ?? null, error: { code: -32603, message: String(err) } });
    });
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }
});
