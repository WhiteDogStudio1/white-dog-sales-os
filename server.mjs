import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import vm from 'node:vm';
import fsSync from 'node:fs';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 4321;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEMOS_DIR = path.join(PUBLIC_DIR, 'demos');
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const STUDIO_FILE = path.join(PUBLIC_DIR, 'data', 'studio-leads.json');
const LABS_FILE = path.join(PUBLIC_DIR, 'data', 'labs-leads.json');
const MARKET_POOL_FILE = path.join(PUBLIC_DIR, 'data', 'market-pool.json');
const DEMOS_REPO_DIR = '/Users/jasonsazovera/.gemini/antigravity/brain/9b3f58b4-bbfb-4baf-b438-31b9c13167c6/scratch/whitedog-demos';
const DEMOS_ASSETS_SRC_DIR = path.join(DEMOS_REPO_DIR, 'assets');
const DEMOS_STOCK_DIR = '/Users/jasonsazovera/Library/CloudStorage/GoogleDrive-jason.sazo.vera@outlook.cl/Mi unidad/1-WHITE DOG STUDIO GENERAL/AGENTE VENTAS ANTIGRAVITY/DEMOS Y STOCK';
const SYNC_SCRIPT = path.join(__dirname, 'scripts', 'sync_excel_backup.py');
const XLSX_PYTHON = '/Users/jasonsazovera/.gemini/antigravity/brain/9b3f58b4-bbfb-4baf-b438-31b9c13167c6/scratch/xlsx_env/bin/python';

let excelSyncTimer = null;
async function runExcelSync() {
  if (!fsSync.existsSync(SYNC_SCRIPT)) {
    return { ok: false, skipped: true, reason: 'Script sync_excel_backup.py no encontrado' };
  }
  if (!fsSync.existsSync(XLSX_PYTHON)) {
    return { ok: false, skipped: true, reason: 'Entorno Python local no disponible (modo nube)' };
  }
  try {
    const { stdout } = await execFileAsync(XLSX_PYTHON, [SYNC_SCRIPT], { timeout: 30000 });
    const lines = String(stdout || '').trim().split('\n').filter(Boolean);
    const last = lines[lines.length - 1] || '{}';
    try {
      return JSON.parse(last);
    } catch {
      return { ok: true, raw: last };
    }
  } catch (err) {
    return { ok: false, skipped: true, reason: err.message };
  }
}

function scheduleExcelSync(delayMs = 1500) {
  if (excelSyncTimer) clearTimeout(excelSyncTimer);
  excelSyncTimer = setTimeout(() => {
    excelSyncTimer = null;
    runExcelSync().then((res) => {
      if (res && !res.ok && !res.skipped) {
        console.error('[excel sync error]', res.reason);
      }
    }).catch(() => {});
  }, delayMs);
}

function extractDemoSlug(lead) {
  const rawUrl = String(lead?.demoUrl || '').trim();
  const m = rawUrl.match(/(?:\/demos\/|demos\.whitedogstudio\.cl\/)([a-z0-9-]+)\.html$/i);
  const candidate = (m ? m[1] : '') || String(lead?.demoDeletedSlug || '').trim() || slugifyDemo(lead?.name || '');
  const slug = String(candidate || '').toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug) || slug === 'index' || slug === 'cname') {
    return '';
  }
  return slug;
}

const demoGenCtx = { globalThis: {} };
demoGenCtx.globalThis = demoGenCtx;
vm.runInNewContext(
  fsSync.readFileSync(path.join(PUBLIC_DIR, 'demo-generator.js'), 'utf8'),
  demoGenCtx,
  { filename: 'demo-generator.js' }
);
const { slugifyDemo, getDemoPhotoAssets, buildDemoHtml } = demoGenCtx.WDSDemoGen;

const OSM_CATEGORY_ES = {
  restaurant: 'Restaurante',
  cafe: 'Cafetería',
  bar: 'Bar & Resto',
  pub: 'Bar & Resto',
  fast_food: 'Comida Rápida',
  bakery: 'Panadería y Pastelería',
  ice_cream: 'Heladería',
  bistro: 'Bistró',
  food_court: 'Patio de Comidas',
  clinic: 'Clínica y Salud',
  hospital: 'Centro Médico',
  dentist: 'Clínica Dental',
  doctors: 'Consulta Médica',
  pharmacy: 'Farmacia',
  beauty: 'Estética y Bienestar',
  hairdresser: 'Salón & Estética',
  hotel: 'Hotelería',
  office: 'Servicios B2B',
  company: 'Empresa B2B',
  construction: 'Construcción / Obra'
};

const OSM_NOISE_TYPES = new Set([
  'construction', 'administrative', 'city', 'suburb',
  'neighbourhood', 'neighborhood', 'road', 'station', 'bus_stop',
  'town', 'village', 'residential', 'parking'
]);

const OSM_NOISE_NAMES = new Set([
  'santiago', 'providencia', 'nunoa', 'las condes', 'vitacura',
  'vina del mar', 'valparaiso', 'rancagua', 'la reina', 'penalolen',
  'estacion central', 'chile', 'region metropolitana'
]);

function translateOsmCategory(rawType, fallbackQuery, unit) {
  const key = String(rawType || '').toLowerCase().trim().replace(/\s+/g, '_');
  if (OSM_CATEGORY_ES[key]) return OSM_CATEGORY_ES[key];
  const fbKey = String(fallbackQuery || '').toLowerCase().trim();
  if (OSM_CATEGORY_ES[fbKey]) return OSM_CATEGORY_ES[fbKey];
  if (fbKey) return fbKey.charAt(0).toUpperCase() + fbKey.slice(1);
  return unit === 'labs' ? 'Empresa B2B' : 'Restaurante';
}

async function writeDemoBundle(lead, slug, html, demoUrlOverride) {
  const demoStockFolder = `DEMOS Y STOCK/${slug}`;
  const assets = typeof getDemoPhotoAssets === 'function' ? getDemoPhotoAssets(lead) : [];
  const photoSourcesSummary = assets.length > 0
    ? `${assets.map((a) => a.filename).join(', ')} (${demoStockFolder}/stock)`
    : `Sin fotos requeridas — diseño interactivo IA (${demoStockFolder})`;

  try {
    const baseParent = path.dirname(DEMOS_STOCK_DIR);
    if (!fsSync.existsSync(baseParent)) {
      return { written: false, demoStockFolder, photoSourcesSummary, assets };
    }
    const folderPath = path.join(DEMOS_STOCK_DIR, slug);
    const stockDir = path.join(folderPath, 'stock');
    await fs.mkdir(stockDir, { recursive: true });
    await fs.writeFile(path.join(folderPath, 'index.html'), html, 'utf8');

    for (const asset of assets) {
      if (!asset?.filename) continue;
      const src = path.join(DEMOS_ASSETS_SRC_DIR, asset.filename);
      const dst = path.join(stockDir, asset.filename);
      try {
        if (fsSync.existsSync(src)) {
          await fs.copyFile(src, dst);
        }
      } catch {}
    }

    const manifest = {
      slug,
      leadId: lead?.id || '',
      name: lead?.name || slug,
      unit: lead?.unit || 'studio',
      category: lead?.category || '',
      comuna: lead?.comuna || '',
      demoUrl: demoUrlOverride || lead?.demoUrl || `/demos/${slug}.html`,
      folderPath,
      stockProvider: 'Catálogo verificado (compatible con Envato Elements MCP)',
      assets,
      updatedAt: new Date().toISOString()
    };
    await fs.writeFile(path.join(folderPath, 'sources.json'), JSON.stringify(manifest, null, 2), 'utf8');
    return { written: true, folderPath, demoStockFolder, photoSourcesSummary, assets };
  } catch (err) {
    console.error('[writeDemoBundle error]', err.message);
    return { written: false, demoStockFolder, photoSourcesSummary, assets };
  }
}

async function writeDemoFile(lead, demoUrlOverride) {
  await fs.mkdir(DEMOS_DIR, { recursive: true });
  const slug = slugifyDemo(lead?.name || lead?.id || 'prospecto');
  const html = buildDemoHtml(lead);
  const filePath = path.join(DEMOS_DIR, `${slug}.html`);
  await fs.writeFile(filePath, html, 'utf8');
  const bundle = await writeDemoBundle(lead, slug, html, demoUrlOverride || `/demos/${slug}.html`);
  return {
    slug,
    demoUrl: `/demos/${slug}.html`,
    filePath,
    html,
    demoStockFolder: bundle.demoStockFolder,
    photoSourcesSummary: bundle.photoSourcesSummary
  };
}

function injectDemoLinkIntoScripts(scripts, demoUrl, leadName) {
  const s = scripts && typeof scripts === 'object' ? { ...scripts } : {};
  const label = leadName ? `para ${leadName}` : 'para su negocio';
  if (s.wa1 && !String(s.wa1).includes('demos.whitedogstudio.cl')) {
    s.wa1 = `${String(s.wa1).trim()}\n\nAcá puedes ver la maqueta interactiva que preparamos ${label}: ${demoUrl}`;
  }
  if (s.emailBody && !String(s.emailBody).includes('demos.whitedogstudio.cl')) {
    s.emailBody = `${String(s.emailBody).trim()}\n\nPropuesta demo interactiva ${label}:\n${demoUrl}`;
  }
  return s;
}

const MAX_BODY_BYTES = 2.5 * 1024 * 1024; // 2.5 MB (allows <2 MB standalone deck HTML)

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
  const overrides = state.overrides && typeof state.overrides === 'object' ? state.overrides : {};
  for (const key of Object.keys(overrides)) {
    if (overrides[key]?.status === 'Reunión 20' + ' min') {
      overrides[key] = { ...overrides[key], status: 'Reunión 30 min' };
    }
  }
  const customLeads = (Array.isArray(state.customLeads) ? state.customLeads : []).map((lead) =>
    lead?.status === 'Reunión 20' + ' min' ? { ...lead, status: 'Reunión 30 min' } : lead
  );
  return {
    overrides,
    customLeads,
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
  const closedOrAdvanced = new Set(['Reunión 30 min', 'Propuesta enviada', 'Cerrado', 'Descartado']);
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

function normalizeName(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractDomain(urlStr) {
  if (!urlStr) return '';
  try {
    const withProto = /^https?:\/\//i.test(String(urlStr).trim())
      ? String(urlStr).trim()
      : `https://${String(urlStr).trim()}`;
    const u = new URL(withProto);
    return u.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function normalizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

function stripTags(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildGeneratedScripts({ unit, name, comuna, weakness, solution, decisionMaker }) {
  const cleanName = String(name || 'su negocio').trim();
  const cleanComuna = String(comuna || 'Chile').trim();
  const cleanDM = String(decisionMaker || '').trim();
  const greet = cleanDM && !/gerencia|dueñ|direcci|equipo|administraci/i.test(cleanDM)
    ? `Hola ${cleanDM.split(/\s+/)[0]}`
    : `Hola, equipo de ${cleanName}`;
  const isLabs = unit === 'labs';

  if (isLabs) {
    return {
      wa1: `${greet}, soy Jason de White Dog Labs. Estuvimos revisando el canal digital de ${cleanName} (${cleanComuna}) y detectamos una oportunidad clara: ${weakness}. Preparamos un diagnóstico breve de cómo recuperar consultas con ${solution}. ¿Te parece una reunión de 30 minutos esta semana?`,
      waDiag: `${greet}, te comparto 3 puntos rápidos sobre ${cleanName}:\n1) ${weakness}\n2) Fuga de consultas fuera de horario y sin seguimiento automático.\n3) Solución recomendada: ${solution}.\n\n¿Agendamos 30 minutos para mostrarte cómo aplicarlo en ${cleanName}?`,
      waDay3: `${greet}, te escribo breve por el diagnóstico que preparé para ${cleanName}. Si te sirve, puedo enviarte la presentación de 6 láminas para que la revises en 2 minutos antes de una reunión de 30 minutos.`,
      waDay7: `${greet}, cierro el seguimiento por ahora para no insistir. Si más adelante quieren evaluar ${solution} en ${cleanName}, acá quedo atento. ¡Éxito!`,
      emailSubject: `Oportunidad comercial para ${cleanName} — ${solution}`,
      emailBody: `${greet},\n\nSoy Jason Sazo de White Dog Labs (labs.whitedogstudio.cl).\n\nRevisando la presencia digital de ${cleanName} en ${cleanComuna}, detectamos una brecha concreta que suele frenar cotizaciones: ${weakness}.\n\nImplementamos sistemas propios (${solution}) orientados a capturar, calificar y hacer seguimiento a cada oportunidad 24/7 sin depender de respuesta manual.\n\n¿Te acomoda una reunión de 30 minutos esta semana para mostrarte un diagnóstico visual de 6 láminas preparado para ${cleanName}?\n\nUn saludo,\nJason Sazo\nWhite Dog Labs · +56 9 8222 6253\ncontacto@whitedogstudio.cl`,
      linkedinNote: `${greet}, revisé ${cleanName} y detecté una brecha en captación digital (${weakness.slice(0, 60)}). ¿Te comparto un diagnóstico breve de 6 láminas sobre ${solution.slice(0, 45)}?`.slice(0, 280),
      linkedin: `${greet}, revisé ${cleanName} y detecté una brecha en captación digital (${weakness.slice(0, 60)}). ¿Te comparto un diagnóstico breve de 6 láminas sobre ${solution.slice(0, 45)}?`.slice(0, 280)
    };
  }

  return {
    wa1: `${greet}, soy Jason de White Dog Studio. Estuvimos revisando cómo se presenta ${cleanName} en ${cleanComuna} y vimos una oportunidad concreta para sumar más reservas directas: ${weakness}. ¿Te parece una reunión de 30 minutos esta semana para mostrártelo?`,
    waDiag: `${greet}, te comparto 3 puntos rápidos que vimos en ${cleanName}:\n1) ${weakness}\n2) Oportunidad de convertir más visitas desde Google e Instagram en reservas directas.\n3) Solución recomendada: ${solution}.\n\n¿Te acomoda una reunión de 30 minutos para revisarlo juntos?`,
    waDay3: `${greet}, te escribo cortito por el diagnóstico que preparamos para ${cleanName}. Si te acomoda, te paso una presentación breve de 6 láminas antes de coordinar 30 minutos.`,
    waDay7: `${greet}, dejo cerrado el seguimiento por ahora para no molestar. Cuando quieran potenciar las reservas y la presencia digital de ${cleanName}, quedo disponible. ¡Mucho éxito!`,
    emailSubject: `Diagnóstico breve para ${cleanName} (${cleanComuna})`,
    emailBody: `${greet},\n\nSoy Jason Sazo de White Dog Studio (whitedogstudio.cl).\n\nRevisamos la presencia digital de ${cleanName} en ${cleanComuna} y detectamos una oportunidad clara para mejorar la conversión a reservas directas: ${weakness}.\n\nPreparamos una presentación visual de 6 láminas con los 3 hallazgos y nuestra propuesta (${solution}).\n\n¿Tendrán 30 minutos esta semana para revisarlo sin compromiso?\n\nUn saludo,\nJason Sazo\nWhite Dog Studio · +56 9 8222 6253\ncontacto@whitedogstudio.cl`,
    linkedinNote: `${greet}, revisé ${cleanName} en ${cleanComuna} y vi oportunidades para aumentar reservas directas. ¿Te comparto un diagnóstico breve de 6 láminas?`.slice(0, 280),
    linkedin: `${greet}, revisé ${cleanName} en ${cleanComuna} y vi oportunidades para aumentar reservas directas. ¿Te comparto un diagnóstico breve de 6 láminas?`.slice(0, 280)
  };
}

async function auditUrlLead(rawUrl, unit) {
  const targetUrl = normalizeUrl(rawUrl);
  const domain = extractDomain(targetUrl) || rawUrl;
  const fallbackName = domain
    .split('.')[0]
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Prospecto Web';
  const isHttps = targetUrl.startsWith('https://');
  const isLabs = unit === 'labs';

  let httpStatus = 0;
  let title = '';
  let description = '';
  let hasWa = false;
  let instagramUrl = '';
  let linkedinUrl = '';
  let email = '';
  let phone = '';
  let whatsappDigits = '';
  let unreachable = false;
  let errReason = '';

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': 'WhiteDogPlataformaComercial/1.0 (contacto@whitedogstudio.cl)',
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
      }
    });
    httpStatus = res.status;
    if (!res.ok) {
      unreachable = true;
      errReason = `Respuesta HTTP ${res.status}`;
    }
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('text/html') || ct.includes('xhtml')) {
      const html = (await res.text()).slice(0, 180000);
      const tMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (tMatch) title = stripTags(tMatch[1]).slice(0, 80);

      const dMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
      if (dMatch) description = stripTags(dMatch[1]).slice(0, 180);

      hasWa = /wa\.me\/|api\.whatsapp\.com|whatsapp\.com\/send/i.test(html);

      const igMatch = html.match(/https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9._-]+/i);
      if (igMatch) instagramUrl = igMatch[0];

      const liMatch = html.match(/https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|in)\/[a-zA-Z0-9._%-]+/i);
      if (liMatch) linkedinUrl = liMatch[0];

      const mailMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i)
        || html.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
      if (mailMatch && !/example\.|sentry|wixpress|schema\.org|png|jpg/i.test(mailMatch[1])) {
        email = mailMatch[1].toLowerCase();
      }

      const waDigitsMatch = html.match(/wa\.me\/(569\d{8})/i) || html.match(/phone=(569\d{8})/i);
      if (waDigitsMatch) {
        whatsappDigits = waDigitsMatch[1];
        phone = `+56 9 ${whatsappDigits.slice(3, 7)} ${whatsappDigits.slice(7)}`;
      } else {
        const clPhoneMatch = html.match(/(?:\+?56[\s.-]?)?9[\s.-]?\d{4}[\s.-]?\d{4}/);
        if (clPhoneMatch) {
          const digits = cleanPhoneDigits(clPhoneMatch[0]);
          if (digits) {
            whatsappDigits = digits;
            phone = `+56 9 ${digits.slice(3, 7)} ${digits.slice(7)}`;
          }
        }
      }
    }
  } catch (err) {
    unreachable = true;
    errReason = err?.name === 'TimeoutError'
      ? 'Tiempo de espera excedido (>4,5 s)'
      : 'No responde o error de conexión';
  }

  const displayName = title
    ? title.split(/[|\-–—]/)[0].trim().slice(0, 56) || fallbackName
    : fallbackName;

  const findings = [];
  if (unreachable) {
    findings.push({
      title: 'Sitio web inaccesible o lento',
      detail: `${errReason} al auditar ${targetUrl}. Riesgo directo de perder clientes que buscan información inmediata.`
    });
  } else {
    if (!isHttps) {
      findings.push({
        title: 'Sin certificado seguro HTTPS',
        detail: 'El sitio carga por HTTP no seguro, lo que genera alertas en navegadores y reduce la confianza.'
      });
    }
    if (!hasWa) {
      findings.push({
        title: 'Sin botón directo de WhatsApp',
        detail: 'No se detectaron enlaces a WhatsApp en la portada para atención o cierre inmediato desde el móvil.'
      });
    }
    if (!description) {
      findings.push({
        title: 'Presentación incompleta en buscadores',
        detail: 'No se encontró descripción comercial clara para destacar en Google frente a la competencia local.'
      });
    }
    if (!email && !phone) {
      findings.push({
        title: 'Datos de contacto poco visibles',
        detail: 'No se detectó teléfono móvil ni correo directo en la portada para agilizar solicitudes.'
      });
    }
  }

  while (findings.length < 3) {
    if (findings.length === 1) {
      findings.push({
        title: isLabs ? 'Captación sin automatización 24/7' : 'Fuga de reservas fuera de horario',
        detail: isLabs
          ? 'Consultas entrantes dependen de respuesta manual en horario hábil, perdiendo oportunidades de alto valor.'
          : 'Quienes buscan mesa o carta desde el celular no cuentan con un recorrido directo a reserva.'
      });
    } else {
      findings.push({
        title: isLabs ? 'Seguimiento comercial no estructurado' : 'Reputación y redes desconectadas',
        detail: isLabs
          ? 'Sin flujo ordenado de respuesta, calificación y seguimiento en los primeros minutos.'
          : 'Oportunidad de integrar carta visual, reseñas de Google y contacto directo en un solo lugar.'
      });
    }
  }

  const score = unreachable ? 94 : Math.min(96, 74 + findings.length * 6 + (!hasWa ? 4 : 0));
  const weakness = findings[0].title;
  const solution = isLabs
    ? 'Asistente IA 24/7 + Automatización de seguimiento'
    : 'Motor de Ventas 4 flujos + Sitio orientado a reservas';

  return {
    id: `${unit}-url-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    unit,
    priority: score >= 82 ? 'Alta' : 'Media',
    score,
    name: displayName,
    category: isLabs ? 'Empresa B2B (Auditoría)' : 'Negocio Gastronómico',
    address: '',
    comuna: 'Chile',
    region: 'Chile',
    decisionMaker: isLabs ? 'Gerencia Comercial' : 'Dueño / Administración',
    phone,
    whatsappDigits,
    email,
    website: targetUrl,
    demoUrl: '',
    googleMapsUrl: `https://www.google.com/maps/search/${encodeURIComponent(displayName + ' Chile')}`,
    instagramUrl,
    linkedinSearchUrl: linkedinUrl || `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(displayName)}`,
    googleRating: '',
    ticketLabel: isLabs ? '$1.200.000 - $2.500.000' : '$550.000 - $950.000',
    badge: 'NUEVO HOY',
    sourceTag: 'Auditoría web en vivo',
    findings: findings.slice(0, 3),
    weakness,
    salesAngle: description
      ? `Propuesta ajustada a "${description.slice(0, 90)}"`
      : `Auditoría técnica rápida detectó ${findings.length} oportunidades de mejora.`,
    solution,
    status: 'Por contactar',
    scripts: buildGeneratedScripts({
      unit,
      name: displayName,
      comuna: 'Chile',
      weakness,
      solution,
      decisionMaker: isLabs ? 'Gerencia Comercial' : 'Administración'
    })
  };
}

async function searchNominatimLive({ unit, query, zone, limit = 10, dedupNames, dedupDomains }) {
  const isLabs = unit === 'labs';
  const qTerm = String(query || (isLabs ? 'clínica' : 'restaurante')).trim();
  const zTerm = String(zone || 'Santiago').trim();
  const fullQuery = `${qTerm} ${zTerm} Chile`;
  const endpoint = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&limit=${limit}&q=${encodeURIComponent(fullQuery)}`;

  let rows = [];
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': 'WhiteDogPlataformaComercial/1.0 (contacto@whitedogstudio.cl)',
        'Accept': 'application/json'
      }
    });
    if (!res.ok) return [];
    const data = await res.json();
    rows = Array.isArray(data) ? data : [];
  } catch {
    return [];
  }

  const out = [];
  for (const item of rows) {
    const rawType = String(item.type || '').toLowerCase().trim();
    const rawClass = String(item.class || '').toLowerCase().trim();
    if (OSM_NOISE_TYPES.has(rawType) || OSM_NOISE_TYPES.has(rawClass)) continue;

    const rawName = String(item.name || '').trim()
      || String(item.display_name || '').split(',')[0].trim();
    if (!rawName || rawName.length < 3) continue;
    if (/^(ampliaci[oó]n|construcci[oó]n)\s+/i.test(rawName)) continue;

    const norm = normalizeName(rawName);
    if (!norm || OSM_NOISE_NAMES.has(norm) || dedupNames.has(norm)) continue;

    const extra = item.extratags && typeof item.extratags === 'object' ? item.extratags : {};
    const addr = item.address && typeof item.address === 'object' ? item.address : {};
    const website = extra.website || extra['contact:website'] || '';
    const domain = extractDomain(website);
    if (domain && dedupDomains.has(domain)) continue;

    const phone = String(extra.phone || extra['contact:phone'] || extra['contact:whatsapp'] || '').trim();
    const whatsappDigits = cleanPhoneDigits(extra['contact:whatsapp'] || phone);
    const email = String(extra.email || extra['contact:email'] || '').trim();
    const igRaw = extra['contact:instagram'] || '';
    const instagramUrl = igRaw
      ? (/^https?:\/\//i.test(igRaw) ? igRaw : `https://instagram.com/${igRaw.replace(/^@/, '')}`)
      : '';

    const road = [addr.road, addr.house_number].filter(Boolean).join(' ');
    const comuna = addr.suburb || addr.city_district || addr.city || addr.town || addr.municipality || zTerm;
    const region = addr.state || 'Región Metropolitana';
    const address = road || String(item.display_name || '').split(',').slice(1, 3).join(',').trim();

    const mapsUrl = (item.lat && item.lon)
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${rawName} ${comuna}`)}`
      : `https://www.google.com/maps/search/${encodeURIComponent(`${rawName} ${comuna} Chile`)}`;

    const hasWeb = Boolean(website);
    const weakness = isLabs
      ? (hasWeb ? 'Captación digital sin atención IA 24/7' : 'Sin canal web propio para calificar cotizaciones')
      : (hasWeb ? 'Oportunidad de mejorar reservas directas desde móvil' : 'Sin sitio web propio para reservas y carta');

    const solution = isLabs
      ? 'Asistente IA 24/7 + Sistema de Reputación Google'
      : 'Motor de Ventas 4 flujos + Sitio para reservas directas';

    const findings = isLabs
      ? [
          { title: weakness, detail: `Detectado en búsqueda en vivo en ${comuna}. Riesgo de perder consultas fuera de horario.` },
          { title: 'Seguimiento comercial mejorable', detail: 'Potencial de automatizar respuesta inicial y agenda de reuniones de 30 minutos.' },
          { title: 'Presencia en Google Maps activa', detail: 'Ideal para potenciar reseñas verificadas y captar demanda orgánica local.' }
        ]
      : [
          { title: weakness, detail: `Negocio activo en ${comuna} con espacio para convertir más búsquedas en reservas directas.` },
          { title: 'Experiencia móvil y carta visual', detail: 'Ordenar fotos, propuesta de valor y acceso directo a WhatsApp o reserva.' },
          { title: 'Reseñas y visibilidad local', detail: 'Aprovechar la ubicación en Google Maps para atraer nuevos clientes de la zona.' }
        ];

    const score = hasWeb ? 83 : 89;
    dedupNames.add(norm);
    if (domain) dedupDomains.add(domain);

    out.push({
      id: `${unit}-live-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      unit,
      priority: score >= 84 ? 'Alta' : 'Media',
      score,
      name: rawName,
      category: translateOsmCategory(item.type, qTerm, unit),
      address,
      comuna,
      region,
      decisionMaker: isLabs ? 'Gerencia Comercial' : 'Dueño / Administración',
      phone,
      whatsappDigits,
      email,
      website,
      demoUrl: '',
      googleMapsUrl: mapsUrl,
      instagramUrl,
      linkedinSearchUrl: `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(`${rawName} ${comuna}`)}`,
      googleRating: '',
      ticketLabel: isLabs ? '$1.200.000 - $2.400.000' : '$480.000 - $890.000',
      badge: 'NUEVO HOY',
      sourceTag: 'Búsqueda en vivo',
      findings,
      weakness,
      salesAngle: `Prospecto detectado en vivo en ${comuna} para "${qTerm}".`,
      solution,
      status: 'Por contactar',
      scripts: buildGeneratedScripts({
        unit,
        name: rawName,
        comuna,
        weakness,
        solution,
        decisionMaker: isLabs ? 'Gerencia Comercial' : 'Administración'
      })
    });
  }

  return out;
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
    'Notas',
    'Estado Demo Web',
    'Fecha Eliminación Demo'
  ];

  const rows = leads.map((l) => {
    const demoState = l.demoStatus === 'Eliminada'
      ? 'Eliminada'
      : String(l.demoUrl || '').includes('demos.whitedogstudio.cl')
        ? 'Publicada en vivo'
        : l.demoUrl
          ? 'Activa en servidor'
          : 'Sin demo';
    return [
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
      l.notes || '',
      demoState,
      l.demoDeletedAt || ''
    ].map(csvCell).join(',');
  });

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

  if (pathname === '/api/market-search' && method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendError(res, 400, err.message);
    }

    const unit = body.unit === 'labs' ? 'labs' : 'studio';
    const query = String(body.query || '').trim();
    const zone = String(body.zone || '').trim();
    const rawUrl = String(body.url || '').trim();
    const count = Math.max(1, Math.min(10, Number(body.count) || 5));

    const [datasets, state, marketPool] = await Promise.all([
      loadDatasets(),
      loadState(),
      readJsonSafe(MARKET_POOL_FILE, { studio: [], labs: [] })
    ]);

    const dedupNames = new Set();
    const dedupDomains = new Set();
    const existingAll = [
      ...(datasets.studio?.leads || []),
      ...(datasets.labs?.leads || []),
      ...(state.customLeads || [])
    ];
    for (const lead of existingAll) {
      const n = normalizeName(lead?.name);
      if (n) dedupNames.add(n);
      const d = extractDomain(lead?.website);
      if (d) dedupDomains.add(d);
    }

    // Mode A: Single URL Audit
    if (rawUrl) {
      const audited = await auditUrlLead(rawUrl, unit);
      return sendJson(res, 200, {
        ok: true,
        mode: 'url',
        unit,
        query: rawUrl,
        zone: '',
        liveCount: 1,
        poolCount: 0,
        total: 1,
        results: [audited]
      });
    }

    // Mode B: Verified Market Pool FIRST + Live Nominatim Search to complete
    const results = [];
    let poolCount = 0;

    const poolList = Array.isArray(marketPool?.[unit]) ? marketPool[unit] : [];
    const qNorm = normalizeName(query);
    const zNorm = normalizeName(zone);

    const availablePool = poolList.filter((item) => {
      const n = normalizeName(item?.name);
      if (!n || dedupNames.has(n)) return false;
      const d = extractDomain(item?.website);
      if (d && dedupDomains.has(d)) return false;
      return true;
    });

    const scoredPool = availablePool.map((item) => {
      const hay = normalizeName([item.name, item.category, item.weakness, item.solution].join(' '));
      const loc = normalizeName([item.comuna, item.region, item.address].join(' '));
      const matchQ = qNorm ? hay.includes(qNorm) : true;
      const matchZ = zNorm ? loc.includes(zNorm) : true;
      let rank = Number(item.score) || 80;
      if (qNorm && matchQ) rank += 45;
      if (zNorm && matchZ) rank += 40;
      return { item, rank, strongMatch: (!qNorm && !zNorm) || matchQ || matchZ };
    }).sort((a, b) => b.rank - a.rank);

    for (const { item } of scoredPool) {
      if (results.length >= count) break;
      const n = normalizeName(item.name);
      const d = extractDomain(item.website);
      dedupNames.add(n);
      if (d) dedupDomains.add(d);
      results.push({
        ...item,
        unit,
        badge: item.badge || 'NUEVO HOY',
        sourceTag: item.sourceTag || 'Catálogo verificado',
        status: item.status || 'Por contactar'
      });
      poolCount++;
    }

    let liveCount = 0;
    if (results.length < count) {
      const liveCandidates = await searchNominatimLive({
        unit,
        query,
        zone,
        limit: 12,
        dedupNames,
        dedupDomains
      });
      for (const item of liveCandidates) {
        if (results.length >= count) break;
        results.push(item);
        liveCount++;
      }
    }

    return sendJson(res, 200, {
      ok: true,
      mode: 'market',
      unit,
      query,
      zone,
      liveCount,
      poolCount,
      total: results.length,
      results
    });
  }

  if (pathname === '/api/sync-excel' && method === 'POST') {
    const result = await runExcelSync();
    return sendJson(res, 200, result);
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

    if (body.autoGenerateDemo !== false && !newLead.demoUrl) {
      try {
        const gen = await writeDemoFile(newLead);
        newLead.demoUrl = gen.demoUrl;
        newLead.demoStockFolder = gen.demoStockFolder;
        if (!newLead.photoSources) newLead.photoSources = gen.photoSourcesSummary;
      } catch (err) {
        console.error('[autoGenerateDemo error]', err);
      }
    }

    const state = await loadState();
    state.customLeads.unshift(newLead);
    await saveState(state);
    scheduleExcelSync();

    return sendJson(res, 201, { ok: true, lead: newLead });
  }

  const genDemoMatch = pathname.match(/^\/api\/leads\/([^/]+)\/generate-demo$/);
  if (genDemoMatch && method === 'POST') {
    const id = decodeURIComponent(genDemoMatch[1]);
    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    const found = findLeadById(id, datasets, state);
    if (!found) return sendError(res, 404, `Lead no encontrado: ${id}`);

    const { slug, demoUrl, demoStockFolder, photoSourcesSummary } = await writeDemoFile(found.lead);
    const nowIso = new Date().toISOString();
    const patch = { demoUrl, demoStockFolder, photoSources: photoSourcesSummary, demoStatus: '', updatedAt: nowIso };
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
    scheduleExcelSync();
    return sendJson(res, 200, { ok: true, demoUrl, slug, demoStockFolder, lead: updatedLead });
  }

  const pubDemoMatch = pathname.match(/^\/api\/leads\/([^/]+)\/publish-demo$/);
  if (pubDemoMatch && method === 'POST') {
    const id = decodeURIComponent(pubDemoMatch[1]);
    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    const found = findLeadById(id, datasets, state);
    if (!found) return sendError(res, 404, `Lead no encontrado: ${id}`);

    const preSlug = slugifyDemo(found.lead?.name || found.lead?.id || 'prospecto');
    const publicUrl = `https://demos.whitedogstudio.cl/${preSlug}.html`;
    const { slug, filePath, demoStockFolder, photoSourcesSummary } = await writeDemoFile(found.lead, publicUrl);
    const targetFile = path.join(DEMOS_REPO_DIR, `${slug}.html`);
    await fs.mkdir(DEMOS_REPO_DIR, { recursive: true });
    await fs.copyFile(filePath, targetFile);

    try {
      await execFileAsync('git', ['add', `${slug}.html`], { cwd: DEMOS_REPO_DIR });
      try {
        await execFileAsync('git', ['commit', '-m', `Add demo ${slug}`], { cwd: DEMOS_REPO_DIR });
      } catch (commitErr) {
        const msg = String(commitErr?.stdout || '') + String(commitErr?.stderr || '');
        if (!/nothing to commit|no changes added/i.test(msg)) throw commitErr;
      }
      await execFileAsync('git', ['push', 'origin', 'main'], { cwd: DEMOS_REPO_DIR });
    } catch (gitErr) {
      return sendError(res, 500, `Error al publicar demo en Git: ${gitErr.message}`);
    }

    const nowIso = new Date().toISOString();
    const updatedScripts = injectDemoLinkIntoScripts(found.lead.scripts, publicUrl, found.lead.name);
    const pubPatch = {
      demoUrl: publicUrl,
      demoStockFolder,
      photoSources: photoSourcesSummary,
      demoStatus: '',
      scripts: updatedScripts,
      updatedAt: nowIso
    };
    let updatedLead;
    if (found.type === 'custom') {
      state.customLeads[found.index] = { ...state.customLeads[found.index], ...pubPatch };
      updatedLead = state.customLeads[found.index];
    } else {
      const existingOv = state.overrides[id] || {};
      state.overrides[id] = { ...existingOv, ...pubPatch };
      updatedLead = { ...found.base, ...state.overrides[id] };
    }
    await saveState(state);
    scheduleExcelSync();
    return sendJson(res, 200, { ok: true, demoUrl: publicUrl, slug, demoStockFolder, published: true, lead: updatedLead });
  }

  const delDemoMatch = pathname.match(/^\/api\/leads\/([^/]+)\/demo$/);
  if (delDemoMatch && method === 'DELETE') {
    const id = decodeURIComponent(delDemoMatch[1]);
    const includeDeck = searchParams.get('includeDeck') === '1';
    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    const found = findLeadById(id, datasets, state);
    if (!found) return sendError(res, 404, `Lead no encontrado: ${id}`);

    const slug = extractDemoSlug(found.lead);
    if (!slug) return sendError(res, 400, 'No se pudo determinar un nombre de archivo demo válido');

    let removedFromServer = false;
    const localTargets = [`${slug}.html`];
    if (includeDeck) localTargets.push(`analisis-${slug}.html`);
    for (const fname of localTargets) {
      const fp = path.join(DEMOS_DIR, fname);
      try {
        await fs.unlink(fp);
        removedFromServer = true;
      } catch {}
    }

    let removedFromDomain = false;
    const repoToRemove = [];
    for (const fname of localTargets) {
      const rfp = path.join(DEMOS_REPO_DIR, fname);
      if (fsSync.existsSync(rfp)) {
        repoToRemove.push(fname);
      }
    }
    if (repoToRemove.length > 0) {
      try {
        await execFileAsync('git', ['rm', '-f', ...repoToRemove], { cwd: DEMOS_REPO_DIR });
        await execFileAsync('git', ['commit', '-m', `Remove demo ${slug}`], { cwd: DEMOS_REPO_DIR });
        await execFileAsync('git', ['push', 'origin', 'main'], { cwd: DEMOS_REPO_DIR });
        removedFromDomain = true;
      } catch (gitErr) {
        return sendError(res, 500, `Error al eliminar demo del dominio público: ${gitErr.message}`);
      }
    }

    let removedStockFolder = false;
    const stockTarget = path.resolve(DEMOS_STOCK_DIR, slug);
    const safePrefix = path.resolve(DEMOS_STOCK_DIR) + path.sep;
    if (/^[a-z0-9-]+$/.test(slug) && stockTarget.startsWith(safePrefix) && fsSync.existsSync(stockTarget)) {
      try {
        await fs.rm(stockTarget, { recursive: true, force: true });
        removedStockFolder = true;
      } catch (rmErr) {
        console.error('[remove stock folder error]', rmErr.message);
      }
    }

    const nowIso = new Date().toISOString();
    const publicDemoUrl = `https://demos.whitedogstudio.cl/${slug}.html`;
    const cleanScripts = found.lead.scripts && typeof found.lead.scripts === 'object'
      ? { ...found.lead.scripts }
      : {};
    for (const key of ['wa1', 'emailBody']) {
      if (typeof cleanScripts[key] === 'string' && cleanScripts[key].includes(publicDemoUrl)) {
        cleanScripts[key] = cleanScripts[key]
          .split('\n')
          .filter((line) => !line.includes(publicDemoUrl))
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      }
    }

    const demoPatch = {
      demoUrl: '',
      demoStatus: 'Eliminada',
      demoDeletedAt: nowIso,
      demoDeletedSlug: slug,
      demoStockFolder: '',
      demoHtmlGenerated: false,
      scripts: cleanScripts,
      updatedAt: nowIso
    };
    if (includeDeck) demoPatch.deckPublicUrl = '';

    let updatedLead;
    if (found.type === 'custom') {
      state.customLeads[found.index] = { ...state.customLeads[found.index], ...demoPatch };
      updatedLead = state.customLeads[found.index];
    } else {
      const existingOv = state.overrides[id] || {};
      state.overrides[id] = { ...existingOv, ...demoPatch };
      updatedLead = { ...found.base, ...state.overrides[id] };
    }

    state.touches.unshift({
      id: `tch-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      leadId: id,
      unit: found.lead.unit || found.unit || 'studio',
      channel: 'demo',
      stage: 'demo-deleted',
      note: 'Página web demo eliminada por completo (servidor y dominio)',
      at: nowIso
    });
    if (state.touches.length > 1000) state.touches.length = 1000;

    await saveState(state);
    scheduleExcelSync();

    return sendJson(res, 200, {
      ok: true,
      slug,
      removedFromServer,
      removedFromDomain,
      removedStockFolder,
      demoStatus: 'Eliminada',
      demoDeletedAt: nowIso,
      lead: updatedLead
    });
  }

  const pubDeckMatch = pathname.match(/^\/api\/leads\/([^/]+)\/publish-deck$/);
  if (pubDeckMatch && method === 'POST') {
    const id = decodeURIComponent(pubDeckMatch[1]);
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendError(res, 400, err.message);
    }

    const html = String(body.html || '');
    if (!/<!doctype\s+html>/i.test(html)) {
      return sendError(res, 400, 'El HTML de la presentación debe incluir <!DOCTYPE html>');
    }
    if (Buffer.byteLength(html, 'utf8') >= 2 * 1024 * 1024) {
      return sendError(res, 400, 'El HTML de la presentación supera el límite de 2 MB');
    }

    const [datasets, state] = await Promise.all([loadDatasets(), loadState()]);
    const found = findLeadById(id, datasets, state);
    if (!found) return sendError(res, 404, `Lead no encontrado: ${id}`);

    const slug = slugifyDemo(found.lead.name || id);
    const filename = `analisis-${slug}.html`;
    await fs.mkdir(DEMOS_DIR, { recursive: true });
    await fs.mkdir(DEMOS_REPO_DIR, { recursive: true });
    const localFilePath = path.join(DEMOS_DIR, filename);
    const repoFilePath = path.join(DEMOS_REPO_DIR, filename);
    await fs.writeFile(localFilePath, html, 'utf8');
    await fs.copyFile(localFilePath, repoFilePath);

    try {
      await execFileAsync('git', ['add', filename], { cwd: DEMOS_REPO_DIR });
      try {
        await execFileAsync('git', ['commit', '-m', `Add client deck analisis-${slug}`], { cwd: DEMOS_REPO_DIR });
      } catch (commitErr) {
        const msg = String(commitErr?.stdout || '') + String(commitErr?.stderr || '');
        if (!/nothing to commit|no changes added/i.test(msg)) throw commitErr;
      }
      await execFileAsync('git', ['push', 'origin', 'main'], { cwd: DEMOS_REPO_DIR });
    } catch (gitErr) {
      return sendError(res, 500, `Error al publicar presentación en Git: ${gitErr.message}`);
    }

    const deckPublicUrl = `https://demos.whitedogstudio.cl/${filename}`;
    const localUrl = `/demos/${filename}`;
    const nowIso = new Date().toISOString();
    let updatedLead;
    if (found.type === 'custom') {
      state.customLeads[found.index] = {
        ...state.customLeads[found.index],
        deckPublicUrl,
        updatedAt: nowIso
      };
      updatedLead = state.customLeads[found.index];
    } else {
      const existingOv = state.overrides[id] || {};
      state.overrides[id] = {
        ...existingOv,
        deckPublicUrl,
        updatedAt: nowIso
      };
      updatedLead = { ...found.base, ...state.overrides[id] };
    }
    await saveState(state);
    scheduleExcelSync();
    return sendJson(res, 200, { ok: true, url: deckPublicUrl, localUrl, slug, lead: updatedLead });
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
    scheduleExcelSync();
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
        'badge', 'weakness', 'salesAngle', 'solution', 'photoSources', 'scripts', 'findings',
        'deckPublicUrl', 'demoStatus', 'demoDeletedAt', 'demoDeletedSlug', 'demoStockFolder'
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
      scheduleExcelSync();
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
    const isMutable = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json';
    const headers = {
      'Content-Type': contentType,
      'Cache-Control': isMutable ? 'no-store, no-cache, must-revalidate' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    };
    if (isMutable) headers['Pragma'] = 'no-cache';

    res.writeHead(200, headers);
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
