import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 4321;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const STUDIO_FILE = path.join(PUBLIC_DIR, 'data', 'studio-leads.json');
const LABS_FILE = path.join(PUBLIC_DIR, 'data', 'labs-leads.json');

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf'
};

const EMPTY_STATE = () => ({
  overrides: {},
  customLeads: [],
  touches: []
});

const EMPTY_DATASET = (unit) => ({
  unit,
  meta: {
    title: unit === 'labs' ? 'White Dog Labs · IA & Soluciones B2B' : 'White Dog Studio · Gastronomía',
    subtitle: '',
    web: unit === 'labs' ? 'https://labs.whitedogstudio.cl' : 'https://whitedogstudio.cl',
    updatedAt: new Date().toISOString().slice(0, 10)
  },
  routes: [],
  script: [],
  objections: [],
  leads: []
});

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function loadState() {
  await ensureDataDir();
  const state = await readJsonSafe(STATE_FILE, null);
  if (!state || typeof state !== 'object') {
    return EMPTY_STATE();
  }
  return {
    overrides: state.overrides && typeof state.overrides === 'object' ? state.overrides : {},
    customLeads: Array.isArray(state.customLeads) ? state.customLeads : [],
    touches: Array.isArray(state.touches) ? state.touches : []
  };
}

let writeQueue = Promise.resolve();
async function saveState(state) {
  await ensureDataDir();
  const payload = JSON.stringify(state, null, 2);
  const tmpFile = `${STATE_FILE}.${process.pid}.${Date.now()}.tmp`;
  writeQueue = writeQueue.then(async () => {
    await fs.writeFile(tmpFile, payload, 'utf8');
    await fs.rename(tmpFile, STATE_FILE);
  });
  return writeQueue;
}

async function loadDatasets() {
  const [studio, labs] = await Promise.all([
    readJsonSafe(STUDIO_FILE, EMPTY_DATASET('studio')),
    readJsonSafe(LABS_FILE, EMPTY_DATASET('labs'))
  ]);
  return { studio, labs };
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { ok: false, error: message });
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function cleanPhoneDigits(value) {
  if (!value) return '';
  const digits = String(value).replace(/\D+/g, '');
  if (digits.length === 11 && digits.startsWith('569')) return digits;
  if (digits.length === 9 && digits.startsWith('9')) return `56${digits}`;
  return '';
}

function addDaysIso(baseDate, days) {
  const d = new Date(baseDate.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

function computeNextFollowUp(stage, now = new Date()) {
  const s = String(stage || '').toLowerCase();
  if (s === 'waday3' || s === 'day3' || s === 'dia3' || s === 'día 3') {
    return addDaysIso(now, 4);
  }
  if (s === 'waday7' || s === 'day7' || s === 'dia7' || s === 'día 7') {
    return addDaysIso(now, 7);
  }
  // First touch (wa1, email, linkedin) and diagnóstico follow-up in +3 days
  return addDaysIso(now, 3);
}

function computeNextStatus(currentStatus, stage) {
  const curr = String(currentStatus || 'Por contactar').trim();
  const s = String(stage || '').toLowerCase();
  const isDiag = s.includes('diag');
  const closedOrAdvanced = new Set(['Reunión 20 min', 'Propuesta enviada', 'Cerrado', 'Descartado']);
  if (closedOrAdvanced.has(curr)) return curr;
  if (isDiag) return 'Diagnóstico enviado';
  if (curr === 'Por contactar') return 'Contactado';
  return curr;
}

function mergeLeadWithState(baseLead, state) {
  const ov = state.overrides[baseLead.id] || {};
  return { ...baseLead, ...ov };
}

function findLeadById(id, datasets, state) {
  const customIdx = state.customLeads.findIndex((l) => l.id === id);
  if (customIdx !== -1) {
    return { type: 'custom', index: customIdx, lead: state.customLeads[customIdx] };
  }
  const studioBase = (datasets.studio.leads || []).find((l) => l.id === id);
  if (studioBase) {
    return { type: 'base', unit: 'studio', base: studioBase, lead: mergeLeadWithState(studioBase, state) };
  }
  const labsBase = (datasets.labs.leads || []).find((l) => l.id === id);
  if (labsBase) {
    return { type: 'base', unit: 'labs', base: labsBase, lead: mergeLeadWithState(labsBase, state) };
  }
  return null;
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(leads) {
  const headers = [
    'ID',
    'Unidad',
    'Prioridad',
    'Score',
    'Estado',
    'Nombre',
    'Categoría',
    'Comuna / Ubicación',
    'Dirección',
    'Decisor',
    'Teléfono',
    'WhatsApp (569)',
    'Email',
    'Sitio Web',
    'Demo Web',
    'Instagram',
    'LinkedIn',
    'Google Maps',
    'Rating Google',
    'Ticket Estimado',
    'Debilidad Principal',
    'Ángulo Comercial',
    'Solución Recomendada',
    'Último Contacto',
    'Próximo Seguimiento',
    'Notas'
  ];

  const rows = leads.map((l) => [
    l.id,
    l.unit,
    l.priority,
    l.score,
    l.status || 'Por contactar',
    l.name,
    l.category,
    l.comuna,
    l.address,
    l.decisionMaker,
    l.phone,
    l.whatsappDigits,
    l.email,
    l.website,
    l.demoUrl,
    l.instagramUrl,
    l.linkedinSearchUrl,
    l.googleMapsUrl,
    l.googleRating,
    l.ticketLabel,
    l.weakness,
    l.salesAngle,
    l.solution,
    l.lastTouchAt || '',
    l.nextFollowUpAt || '',
    l.notes || ''
  ].map(csvCell).join(','));

  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}

async function handleApi(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;
  const method = req.method || 'GET';

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      service: 'white-dog-sales-os',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  }

  if (pathname === '/api/state' && method === 'GET') {
    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    return sendJson(res, 200, {
      studio: datasets.studio,
      labs: datasets.labs,
      state
    });
  }

  if (pathname === '/api/leads' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendError(res, 400, err.message);
    }

    const name = String(body.name || '').trim();
    if (!name) return sendError(res, 400, 'El nombre del lead es obligatorio');

    const unit = body.unit === 'labs' ? 'labs' : 'studio';
    const id = body.id && typeof body.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(body.id)
      ? body.id
      : `${unit}-custom-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;

    const phone = String(body.phone || '').trim();
    const whatsappDigits = body.whatsappDigits
      ? cleanPhoneDigits(body.whatsappDigits)
      : cleanPhoneDigits(phone);

    const newLead = {
      id,
      unit,
      isCustom: true,
      priority: body.priority === 'Media' ? 'Media' : 'Alta',
      score: Number.isFinite(Number(body.score)) ? Math.max(0, Math.min(100, Number(body.score))) : 80,
      name,
      category: String(body.category || (unit === 'labs' ? 'B2B / Servicios' : 'Restaurante')).trim(),
      address: String(body.address || '').trim(),
      comuna: String(body.comuna || 'Santiago').trim(),
      decisionMaker: String(body.decisionMaker || 'Gerencia / Dirección').trim(),
      phone,
      whatsappDigits,
      email: String(body.email || '').trim(),
      website: String(body.website || '').trim(),
      demoUrl: String(body.demoUrl || '').trim(),
      googleMapsUrl: String(body.googleMapsUrl || '').trim(),
      instagramUrl: String(body.instagramUrl || '').trim(),
      linkedinSearchUrl: String(body.linkedinSearchUrl || '').trim(),
      googleRating: String(body.googleRating || '').trim(),
      ticketLabel: String(body.ticketLabel || '').trim(),
      badge: String(body.badge || 'Nuevo Lead').trim(),
      findings: Array.isArray(body.findings) ? body.findings : [],
      weakness: String(body.weakness || '').trim(),
      salesAngle: String(body.salesAngle || '').trim(),
      solution: String(body.solution || '').trim(),
      photoSources: String(body.photoSources || '').trim(),
      status: String(body.status || 'Por contactar').trim(),
      notes: String(body.notes || '').trim(),
      lastTouchAt: body.lastTouchAt || null,
      nextFollowUpAt: body.nextFollowUpAt || null,
      scripts: body.scripts && typeof body.scripts === 'object' ? body.scripts : {},
      createdAt: new Date().toISOString()
    };

    const state = await loadState();
    state.customLeads.unshift(newLead);
    await saveState(state);

    return sendJson(res, 201, { ok: true, lead: newLead });
  }

  const touchMatch = pathname.match(/^\/api\/leads\/([^/]+)\/touch$/);
  if (touchMatch && method === 'POST') {
    const id = decodeURIComponent(touchMatch[1]);
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendError(res, 400, err.message);
    }

    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    const found = findLeadById(id, datasets, state);
    if (!found) return sendError(res, 404, `Lead no encontrado: ${id}`);

    const now = new Date();
    const nowIso = now.toISOString();
    const channel = String(body.channel || 'whatsapp').trim();
    const stage = String(body.stage || 'wa1').trim();
    const note = String(body.note || '').trim();
    const nextFollowUpAt = body.nextFollowUpAt || computeNextFollowUp(stage, now);
    const status = body.status || computeNextStatus(found.lead.status, stage);

    const touch = {
      id: `tch-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      leadId: id,
      unit: found.lead.unit || found.unit || 'studio',
      channel,
      stage,
      note,
      at: nowIso
    };

    state.touches.unshift(touch);
    // Keep last 1000 touches to keep state.json compact
    if (state.touches.length > 1000) {
      state.touches.length = 1000;
    }

    let updatedLead;
    if (found.type === 'custom') {
      state.customLeads[found.index] = {
        ...state.customLeads[found.index],
        lastTouchAt: nowIso,
        nextFollowUpAt,
        status,
        updatedAt: nowIso
      };
      updatedLead = state.customLeads[found.index];
    } else {
      const existingOv = state.overrides[id] || {};
      state.overrides[id] = {
        ...existingOv,
        lastTouchAt: nowIso,
        nextFollowUpAt,
        status,
        updatedAt: nowIso
      };
      updatedLead = { ...found.base, ...state.overrides[id] };
    }

    await saveState(state);
    return sendJson(res, 200, {
      ok: true,
      touch,
      lead: updatedLead,
      lastTouchAt: nowIso,
      nextFollowUpAt,
      status
    });
  }

  const leadMatch = pathname.match(/^\/api\/leads\/([^/]+)$/);
  if (leadMatch) {
    const id = decodeURIComponent(leadMatch[1]);

    if (method === 'PATCH') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendError(res, 400, err.message);
      }

      const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
      const found = findLeadById(id, datasets, state);
      if (!found) return sendError(res, 404, `Lead no encontrado: ${id}`);

      const patch = {};
      const allowedFields = [
        'status', 'notes', 'nextFollowUpAt', 'lastTouchAt', 'priority', 'score',
        'name', 'category', 'address', 'comuna', 'decisionMaker', 'phone',
        'whatsappDigits', 'email', 'website', 'demoUrl', 'googleMapsUrl',
        'instagramUrl', 'linkedinSearchUrl', 'googleRating', 'ticketLabel',
        'badge', 'weakness', 'salesAngle', 'solution', 'photoSources', 'scripts', 'findings'
      ];
      for (const key of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(body, key)) {
          patch[key] = body[key];
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'phone') && !Object.prototype.hasOwnProperty.call(patch, 'whatsappDigits')) {
        patch.whatsappDigits = cleanPhoneDigits(patch.phone);
      }
      patch.updatedAt = new Date().toISOString();

      let updatedLead;
      if (found.type === 'custom') {
        state.customLeads[found.index] = { ...state.customLeads[found.index], ...patch };
        updatedLead = state.customLeads[found.index];
      } else {
        const existingOv = state.overrides[id] || {};
        state.overrides[id] = { ...existingOv, ...patch };
        updatedLead = { ...found.base, ...state.overrides[id] };
      }

      await saveState(state);
      return sendJson(res, 200, { ok: true, id, lead: updatedLead });
    }

    if (method === 'DELETE') {
      const state = await loadState();
      const idx = state.customLeads.findIndex((l) => l.id === id);
      if (idx === -1) {
        return sendError(res, 404, 'Solo se pueden eliminar leads personalizados creados por el usuario');
      }
      const [removed] = state.customLeads.splice(idx, 1);
      delete state.overrides[id];
      state.touches = state.touches.filter((t) => t.leadId !== id);
      await saveState(state);
      return sendJson(res, 200, { ok: true, deletedId: removed.id });
    }
  }

  if (pathname === '/api/export.csv' && method === 'GET') {
    const unit = searchParams.get('unit') === 'labs' ? 'labs' : 'studio';
    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    const baseLeads = (datasets[unit]?.leads || []).map((l) => mergeLeadWithState(l, state));
    const customLeads = state.customLeads.filter((l) => l.unit === unit);
    const merged = [...customLeads, ...baseLeads];
    const csv = buildCsv(merged);
    const dateTag = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="white-dog-${unit}-leads-${dateTag}.csv"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(csv);
    return;
  }

  return sendError(res, 404, `Endpoint no encontrado: ${method} ${pathname}`);
}

async function handleStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const normalized = path.normalize(path.join(PUBLIC_DIR, reqPath));
  if (!normalized.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = normalized;
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch {
    // SPA fallback for extension-less routes
    if (!path.extname(reqPath)) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  }

  try {
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const data = await fs.readFile(filePath);
    const cacheHeader = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json'
      ? 'no-cache'
      : 'public, max-age=86400';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheHeader,
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      await handleStatic(req, res, urlObj);
    }
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      sendError(res, 500, 'Error interno del servidor');
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`White Dog Sales OS running at http://localhost:${PORT}`);
});
