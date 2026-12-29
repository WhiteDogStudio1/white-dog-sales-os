/* ============================================================================
   White Dog Sales OS — Full Interactive Frontend Application
   Supports dual persistence: live REST API (/api/*) + standalone localStorage
   ============================================================================ */
(function () {
  'use strict';

  const STORAGE_KEY = 'wds_sales_os_state_v1';
  const PIPELINE_STAGES = [
    'Por contactar',
    'Contactado',
    'Diagnóstico enviado',
    'Reunión 20 min',
    'Propuesta enviada',
    'Cerrado',
    'Descartado',
  ];

  const VIEW_LABELS = {
    'view-overview': 'Resumen',
    'view-leads': 'Leads',
    'view-today': 'Hoy / Seguimientos',
    'view-pipeline': 'Pipeline Comercial',
    'view-playbook': 'Rutas & Playbook',
    'view-decks': 'Presentaciones',
  };

  const STAGE_LABELS = {
    wa1: '1. Primer contacto',
    waDiag: '2. Diagnóstico 3 pts',
    waDay3: '3. Día 3',
    waDay7: '4. Día 7',
  };

  const appState = {
    unit: 'studio',
    view: 'view-overview',
    apiAvailable: false,
    datasets: { studio: null, labs: null },
    overrides: {},
    customLeads: [],
    touches: [],
    filters: {
      search: '',
      priority: '',
      status: '',
      channel: '',
      sort: 'score-desc',
    },
    selectedWaStage: {}, // leadId -> wa1|waDiag|waDay3|waDay7
    detailScriptTab: 'wa1',
    currentDetailLeadId: null,
  };

  /* --------------------------------------------------------------------------
     Utilities (XSS-safe escaping, dates, phone validation, URLs)
     -------------------------------------------------------------------------- */
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw) {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) return val;
    if (/^[\w.-]+\.[a-z]{2,}/i.test(val)) return `https://${val}`;
    return '';
  }

  function extractChileanMobileDigits(phone) {
    const digits = String(phone ?? '').replace(/\D+/g, '');
    if (/^569\d{8}$/.test(digits)) return digits;
    if (/^9\d{8}$/.test(digits)) return `56${digits}`;
    return '';
  }

  function hasValidWhatsapp(lead) {
    const d = String(lead.whatsappDigits || '').replace(/\D+/g, '');
    return /^569\d{8}$/.test(d);
  }

  function telHref(phone) {
    const cleaned = String(phone ?? '').replace(/[^\d+]/g, '');
    return cleaned ? `tel:${cleaned}` : '';
  }

  function todayStartMs() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function todayEndMs() {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }

  function addDaysIso(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString();
  }

  function formatShortDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: 'short',
    }).format(d);
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }

  function followUpBadgeInfo(lead) {
    if (!lead.nextFollowUpAt) return null;
    const ts = new Date(lead.nextFollowUpAt).getTime();
    if (Number.isNaN(ts)) return null;
    if (ts < todayStartMs()) return { kind: 'overdue', label: `Vencido (${formatShortDate(lead.nextFollowUpAt)})` };
    if (ts <= todayEndMs()) return { kind: 'today', label: 'Hoy' };
    return { kind: 'future', label: formatShortDate(lead.nextFollowUpAt) };
  }

  function computeFollowUpIso(stage) {
    if (stage === 'waDay3') return addDaysIso(4);
    if (stage === 'waDay7') return addDaysIso(7);
    return addDaysIso(3);
  }

  function showToast(message, type = 'default') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'ok' ? 'toast-ok' : type === 'warn' ? 'toast-warn' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  async function copyToClipboard(text, successMsg) {
    const str = String(text ?? '');
    if (!str) return false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(str);
      } else {
        const ta = document.createElement('textarea');
        ta.value = str;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      if (successMsg) showToast(successMsg, 'ok');
      return true;
    } catch {
      showToast('No se pudo copiar automáticamente. Usa el cuadro de texto.', 'warn');
      return false;
    }
  }

  /* --------------------------------------------------------------------------
     Data Loading & Dual Persistence (API / localStorage fallback)
     -------------------------------------------------------------------------- */
  function readLocalOverlay() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { overrides: {}, customLeads: [], touches: [] };
      const parsed = JSON.parse(raw);
      return {
        overrides: parsed.overrides || {},
        customLeads: Array.isArray(parsed.customLeads) ? parsed.customLeads : [],
        touches: Array.isArray(parsed.touches) ? parsed.touches : [],
      };
    } catch {
      return { overrides: {}, customLeads: [], touches: [] };
    }
  }

  function saveLocalOverlay() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          overrides: appState.overrides,
          customLeads: appState.customLeads,
          touches: appState.touches,
        })
      );
    } catch {
      // Ignore quota errors in sandboxed previews
    }
  }

  function updateSyncIndicator() {
    const dot = document.getElementById('sync-dot');
    const label = document.getElementById('sync-label');
    if (!dot || !label) return;
    if (appState.apiAvailable) {
      dot.classList.remove('is-local');
      label.textContent = 'Sincronizado (API local)';
    } else {
      dot.classList.add('is-local');
      label.textContent = 'Modo local (Preview)';
    }
  }

  async function loadInitialState() {
    // 1. Try standalone embedded data first ONLY if running from file:// or preview bundle
    const embedded = window.__WDS_DATA__;
    if (location.protocol === 'file:' && embedded) {
      appState.apiAvailable = false;
      appState.datasets.studio = embedded.studio;
      appState.datasets.labs = embedded.labs;
      const local = readLocalOverlay();
      appState.overrides = local.overrides;
      appState.customLeads = local.customLeads;
      appState.touches = local.touches;
      updateSyncIndicator();
      return;
    }

    // 2. Try live REST API
    try {
      const res = await fetch('/api/state', { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      appState.apiAvailable = true;
      appState.datasets.studio = payload.studio;
      appState.datasets.labs = payload.labs;
      appState.overrides = payload.state?.overrides || {};
      appState.customLeads = Array.isArray(payload.state?.customLeads) ? payload.state.customLeads : [];
      appState.touches = Array.isArray(payload.state?.touches) ? payload.state.touches : [];
      saveLocalOverlay();
      updateSyncIndicator();
      return;
    } catch {
      appState.apiAvailable = false;
    }

    // 3. Fallback to embedded preview data or static JSON files
    if (embedded) {
      appState.datasets.studio = embedded.studio;
      appState.datasets.labs = embedded.labs;
    } else {
      try {
        const [sRes, lRes] = await Promise.all([
          fetch('./data/studio-leads.json'),
          fetch('./data/labs-leads.json'),
        ]);
        if (sRes.ok) appState.datasets.studio = await sRes.json();
        if (lRes.ok) appState.datasets.labs = await lRes.json();
      } catch {
        // Leave null if completely unavailable
      }
    }
    const local = readLocalOverlay();
    appState.overrides = local.overrides;
    appState.customLeads = local.customLeads;
    appState.touches = local.touches;
    updateSyncIndicator();
  }

  function getMergedLeads(unit = appState.unit) {
    const base = appState.datasets[unit]?.leads || [];
    const custom = appState.customLeads.filter((l) => (l.unit || 'studio') === unit);
    const combined = [...custom, ...base];

    return combined.map((lead) => {
      const ov = appState.overrides[lead.id] || {};
      return {
        ...lead,
        ...ov,
        id: lead.id,
        unit: lead.unit || unit,
        status: ov.status || lead.status || 'Por contactar',
        isCustom: Boolean(lead.isCustom || String(lead.id).startsWith('custom-')),
      };
    });
  }

  function findLeadById(id) {
    const all = [...getMergedLeads('studio'), ...getMergedLeads('labs')];
    return all.find((l) => l.id === id) || null;
  }

  async function patchLead(id, patch) {
    appState.overrides[id] = { ...(appState.overrides[id] || {}), ...patch };
    saveLocalOverlay();

    if (appState.apiAvailable) {
      try {
        const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch {
        showToast('Cambio guardado en local (API no respondió).', 'warn');
      }
    }
    renderAll();
  }

  async function recordTouch(leadId, channel, stage, note = '') {
    const lead = findLeadById(leadId);
    if (!lead) return;

    const nowIso = new Date().toISOString();
    const nextFollowUpAt = computeFollowUpIso(stage);
    const nextStatus =
      lead.status === 'Por contactar'
        ? stage === 'waDiag'
          ? 'Diagnóstico enviado'
          : 'Contactado'
        : lead.status;

    const localTouch = {
      id: `touch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      leadId,
      leadName: lead.name,
      unit: lead.unit,
      channel,
      stage,
      note,
      createdAt: nowIso,
      nextFollowUpAt,
    };

    appState.touches.unshift(localTouch);
    appState.overrides[leadId] = {
      ...(appState.overrides[leadId] || {}),
      lastTouchAt: nowIso,
      nextFollowUpAt,
      status: nextStatus,
    };
    saveLocalOverlay();

    if (appState.apiAvailable) {
      try {
        const res = await fetch(`/api/leads/${encodeURIComponent(leadId)}/touch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel, stage, note }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.lead) {
            appState.overrides[leadId] = {
              ...(appState.overrides[leadId] || {}),
              status: data.lead.status || nextStatus,
              lastTouchAt: data.lead.lastTouchAt || nowIso,
              nextFollowUpAt: data.lead.nextFollowUpAt || nextFollowUpAt,
            };
          }
          if (data?.touch) {
            appState.touches[0] = data.touch;
          }
          saveLocalOverlay();
        }
      } catch {
        // Keep optimistic local state
      }
    }

    renderAll();
    if (appState.currentDetailLeadId === leadId) {
      const dlg = document.getElementById('lead-dialog');
      if (dlg?.open) openLeadDetail(leadId);
    }
  }

  async function deleteCustomLead(leadId) {
    appState.customLeads = appState.customLeads.filter((l) => l.id !== leadId);
    delete appState.overrides[leadId];
    saveLocalOverlay();

    if (appState.apiAvailable) {
      try {
        await fetch(`/api/leads/${encodeURIComponent(leadId)}`, { method: 'DELETE' });
      } catch {
        // Ignore network error
      }
    }

    document.getElementById('lead-dialog')?.close();
    showToast('Lead personalizado eliminado.', 'ok');
    renderAll();
  }

  /* --------------------------------------------------------------------------
     Outreach URLs & Auto-Script Generator
     -------------------------------------------------------------------------- */
  function getWaMessage(lead, stage) {
    const scripts = lead.scripts || {};
    return scripts[stage] || scripts.wa1 || `Hola ${lead.decisionMaker || ''}, te escribo por ${lead.name}.`;
  }

  function buildGmailComposeUrl(lead) {
    const to = encodeURIComponent(lead.email || '');
    const su = encodeURIComponent(lead.scripts?.emailSubject || `Diagnóstico breve para ${lead.name}`);
    const body = encodeURIComponent(lead.scripts?.emailBody || '');
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${body}`;
  }

  function buildMailtoUrl(lead) {
    const to = encodeURIComponent(lead.email || '');
    const su = encodeURIComponent(lead.scripts?.emailSubject || `Diagnóstico breve para ${lead.name}`);
    const body = encodeURIComponent(lead.scripts?.emailBody || '');
    return `mailto:${to}?subject=${su}&body=${body}`;
  }

  function buildWhatsAppUrl(lead, stage) {
    const digits = String(lead.whatsappDigits || '').replace(/\D+/g, '');
    const msg = encodeURIComponent(getWaMessage(lead, stage));
    return `https://wa.me/${digits}?text=${msg}`;
  }

  function generateScriptsForNewLead(data) {
    const isLabs = data.unit === 'labs';
    const first = (data.decisionMaker || '').split(/\s+/)[0] || 'hola';
    const greet = data.decisionMaker ? `Hola ${first}` : `Hola equipo de ${data.name}`;
    const weakness = data.weakness || (isLabs ? 'oportunidades perdidas fuera de horario' : 'fricción en reservas y seguimiento');
    const solution =
      data.solution ||
      (isLabs
        ? 'Chatbot IA 24/7 + Sistema de Reputación Google + Automatización CRM'
        : 'Motor de Ventas Gastronómico (4 flujos)');

    const wa1 = isLabs
      ? `${greet}, soy Jason de White Dog Labs. Revisamos la presencia digital de ${data.name} y detectamos 3 oportunidades concretas (${weakness}). ¿Te parece una reunión de 20 min esta semana para mostrártelas?`
      : `${greet}, soy Jason de White Dog Studio. Estuvimos revisando ${data.name} en ${data.comuna || 'Santiago'} y armamos un diagnóstico visual breve (${weakness}). ¿Te sirve que te lo comparta por acá?`;

    const waDiag = `${greet}, te comparto los 3 puntos que vimos en ${data.name}:\n1) ${weakness}\n2) Oportunidad clara de respuesta más rápida en primer contacto\n3) Implementación recomendada: ${solution}\n\nSi te hace sentido, lo revisamos en 20 minutos.`;

    const waDay3 = `${greet}, te escribo corto para saber si alcanzaste a ver el diagnóstico de ${data.name}. Si prefieres, te lo resumo en una llamada de 20 min esta semana.`;

    const waDay7 = `${greet}, cierro el seguimiento por ahora para no molestar. Si más adelante quieren activar ${solution} en ${data.name}, me escribes y retomamos. ¡Éxito!`;

    const emailSubject = `Diagnóstico ejecutivo para ${data.name} (20 min)`;
    const emailBody = `${greet},\n\nRevisamos brevemente la presencia digital y comercial de ${data.name} (${data.comuna || 'Chile'}) y detectamos un punto clave de mejora: ${weakness}.\n\nNuestra recomendación es evaluar ${solution} con una hoja de ruta clara de 30-60-90 días.\n\n¿Te parece coordinar una reunión de 20 minutos esta semana para mostrarte el diagnóstico completo?\n\nUn saludo,\nJason Sazo Vera\n${isLabs ? 'White Dog Labs · https://labs.whitedogstudio.cl' : 'White Dog Studio · https://whitedogstudio.cl'}\n+56 9 8222 6253`;

    let linkedinNote = `${greet}, vi el trabajo de ${data.name} y preparamos 3 ideas prácticas para mejorar ${weakness}. Me encantaría conectar y compartir el diagnóstico de 20 min.`;
    if (linkedinNote.length > 280) linkedinNote = `${linkedinNote.slice(0, 277)}...`;

    return { wa1, waDiag, waDay3, waDay7, emailSubject, emailBody, linkedinNote };
  }

  /* --------------------------------------------------------------------------
     Outreach Action Handlers
     -------------------------------------------------------------------------- */
  async function handleQuickWhatsApp(leadId, stageOverride) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    const stage = stageOverride || appState.selectedWaStage[leadId] || 'wa1';
    const msg = getWaMessage(lead, stage);

    if (hasValidWhatsapp(lead)) {
      const url = buildWhatsAppUrl(lead, stage);
      window.open(url, '_blank', 'noopener,noreferrer');
      await recordTouch(leadId, 'WhatsApp', stage, `Mensaje ${STAGE_LABELS[stage] || stage} abierto`);
      showToast(`WhatsApp abierto (${STAGE_LABELS[stage] || stage}) · Seguimiento programado.`, 'ok');
    } else if (safeUrl(lead.instagramUrl)) {
      await copyToClipboard(msg, 'Sin celular 569: mensaje copiado. Abriendo Instagram DM…');
      window.open(safeUrl(lead.instagramUrl), '_blank', 'noopener,noreferrer');
      await recordTouch(leadId, 'IG DM', stage, 'Copiado para Instagram DM (sin celular 569)');
    } else if (telHref(lead.phone)) {
      await copyToClipboard(msg, 'Teléfono fijo detectado: guion copiado y marcando…');
      window.open(telHref(lead.phone), '_self');
      await recordTouch(leadId, 'Llamada', stage, `Llamada a ${lead.phone}`);
    } else {
      await copyToClipboard(msg, 'Mensaje copiado al portapapeles.');
    }
  }

  async function handleEmail(leadId, mode) {
    const lead = findLeadById(leadId);
    if (!lead || !lead.email) {
      showToast('Este lead no tiene correo cargado.', 'warn');
      return;
    }
    const url = mode === 'gmail' ? buildGmailComposeUrl(lead) : buildMailtoUrl(lead);
    window.open(url, mode === 'gmail' ? '_blank' : '_self', mode === 'gmail' ? 'noopener,noreferrer' : undefined);
    await recordTouch(leadId, mode === 'gmail' ? 'Gmail Web' : 'App Correo', 'email', `Correo a ${lead.email}`);
    showToast(`${mode === 'gmail' ? 'Gmail Web' : 'App Correo'} abierto · Seguimiento +3 días.`, 'ok');
  }

  async function handleLinkedIn(leadId) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    const note = lead.scripts?.linkedinNote || '';
    const url = safeUrl(lead.linkedinSearchUrl);
    if (note) {
      await copyToClipboard(note, 'Nota de LinkedIn (≤280 car.) copiada al portapapeles.');
    }
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      await recordTouch(leadId, 'LinkedIn', 'linkedin', 'Nota copiada y perfil abierto');
    } else if (!note) {
      showToast('Sin enlace ni nota de LinkedIn.', 'warn');
    }
  }

  /* --------------------------------------------------------------------------
     UI Rendering Helpers
     -------------------------------------------------------------------------- */
  function statusBadgeClass(status) {
    if (status === 'Cerrado') return 'badge badge-status-ok';
    if (status === 'Reunión 20 min' || status === 'Propuesta enviada') return 'badge badge-status-info';
    if (status === 'Diagnóstico enviado' || status === 'Contactado') return 'badge badge-demo';
    return 'badge badge-status';
  }

  function renderPrimaryWaButton(lead, compact = true) {
    const stage = appState.selectedWaStage[lead.id] || 'wa1';
    const cls = compact ? 'btn btn-xs' : 'btn btn-sm';
    if (hasValidWhatsapp(lead)) {
      return `<button type="button" class="${cls} btn-wa" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}" title="Abrir WhatsApp directo (${esc(lead.phone)})">WA</button>`;
    }
    if (safeUrl(lead.instagramUrl)) {
      return `<button type="button" class="${cls} btn-secondary" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}" title="Sin móvil 569: copiar mensaje y abrir IG DM">IG DM</button>`;
    }
    if (telHref(lead.phone)) {
      return `<button type="button" class="${cls} btn-secondary" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}" title="Sin móvil 569: copiar guion y llamar">Llamar</button>`;
    }
    return '';
  }

  function renderUnitChrome() {
    const isLabs = appState.unit === 'labs';
    document.body.dataset.unit = appState.unit;

    const logo = document.getElementById('brand-logo');
    const labsText = document.getElementById('brand-labs-text');
    const embeddedLogos = window.__WDS_LOGOS__;

    if (logo) {
      if (embeddedLogos && embeddedLogos[appState.unit]) {
        logo.src = embeddedLogos[appState.unit];
      } else {
        logo.src = isLabs ? './brand/logo-labs.png' : './brand/logo-studio.png';
      }
      logo.alt = isLabs ? 'White Dog Labs' : 'White Dog Studio';
    }
    if (labsText) labsText.hidden = !isLabs;

    const btnStudio = document.getElementById('switch-unit-studio');
    const btnLabs = document.getElementById('switch-unit-labs');
    btnStudio?.classList.toggle('is-active', !isLabs);
    btnStudio?.setAttribute('aria-pressed', String(!isLabs));
    btnLabs?.classList.toggle('is-active', isLabs);
    btnLabs?.setAttribute('aria-pressed', String(isLabs));

    const bcUnit = document.getElementById('breadcrumb-unit');
    const bcView = document.getElementById('breadcrumb-view');
    const subtitle = document.getElementById('topbar-subtitle');
    const indText = document.getElementById('unit-indicator-text');
    const sideMeta = document.getElementById('sidebar-meta');

    if (bcUnit) bcUnit.textContent = isLabs ? 'White Dog Labs' : 'White Dog Studio';
    if (bcView) bcView.textContent = VIEW_LABELS[appState.view] || 'Resumen';
    if (subtitle) {
      subtitle.textContent = isLabs
        ? 'Prospección B2B de alto ticket · IA, Reputación & Soluciones'
        : 'Centro de prospección y cierre ejecutivo · Gastronomía Santiago';
    }
    if (indText) indText.textContent = isLabs ? 'Labs · IA & B2B' : 'Studio · Gastronomía';
    if (sideMeta) sideMeta.textContent = isLabs ? 'labs.whitedogstudio.cl' : 'whitedogstudio.cl';

    const newLeadUnit = document.getElementById('new-lead-unit');
    if (newLeadUnit && !document.getElementById('new-lead-dialog')?.open) {
      newLeadUnit.value = appState.unit;
    }
  }

  function computeDueQueue(leads) {
    const overdue = [];
    const today = [];
    const uncontactedHigh = [];

    leads.forEach((lead) => {
      if (lead.status === 'Cerrado' || lead.status === 'Descartado') return;
      if (lead.nextFollowUpAt) {
        const ts = new Date(lead.nextFollowUpAt).getTime();
        if (!Number.isNaN(ts)) {
          if (ts < todayStartMs()) {
            overdue.push(lead);
            return;
          }
          if (ts <= todayEndMs()) {
            today.push(lead);
            return;
          }
        }
      }
      if (lead.status === 'Por contactar' && lead.priority === 'Alta') {
        uncontactedHigh.push(lead);
      }
    });

    uncontactedHigh.sort((a, b) => (b.score || 0) - (a.score || 0));
    return { overdue, today, uncontactedHigh, total: overdue.length + today.length + uncontactedHigh.length };
  }

  function renderKpisAndBadges(leads) {
    const high = leads.filter((l) => l.priority === 'Alta').length;
    const pending = leads.filter((l) => l.status === 'Por contactar').length;
    const active = leads.filter((l) =>
      ['Contactado', 'Diagnóstico enviado', 'Reunión 20 min', 'Propuesta enviada'].includes(l.status)
    ).length;
    const avgScore = leads.length
      ? Math.round(leads.reduce((sum, l) => sum + (Number(l.score) || 0), 0) / leads.length)
      : 0;
    const dueQueue = computeDueQueue(leads);

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(text);
    };

    setText('kpi-total', leads.length);
    setText('kpi-high', high);
    setText('kpi-pending', pending);
    setText('kpi-due', dueQueue.total);
    setText('kpi-active', active);
    setText('kpi-score', avgScore);

    setText('badge-leads-count', leads.length);
    setText('badge-today-count', dueQueue.total);
    setText('badge-decks-count', leads.length);

    const demoCount = leads.filter((l) => Boolean(safeUrl(l.demoUrl))).length;
    setText('kpi-total-meta', demoCount ? `${demoCount} con demo web` : 'Activos en cartera');
    setText('kpi-due-meta', `${dueQueue.overdue.length} vencidos · ${dueQueue.today.length} hoy`);
  }

  function filterAndSortLeads(leads) {
    const { search, priority, status, channel, sort } = appState.filters;
    const q = search.trim().toLowerCase();

    const filtered = leads.filter((lead) => {
      if (priority && lead.priority !== priority) return false;
      if (status && lead.status !== status) return false;
      if (channel === 'whatsapp' && !hasValidWhatsapp(lead)) return false;
      if (channel === 'email' && !lead.email) return false;
      if (channel === 'demo' && !safeUrl(lead.demoUrl)) return false;
      if (channel === 'instagram' && !safeUrl(lead.instagramUrl)) return false;
      if (channel === 'linkedin' && !safeUrl(lead.linkedinSearchUrl)) return false;

      if (q) {
        const hay = [
          lead.name,
          lead.comuna,
          lead.category,
          lead.decisionMaker,
          lead.weakness,
          lead.solution,
          lead.badge,
          ...(Array.isArray(lead.findings) ? lead.findings.map((f) => `${f.title} ${f.detail}`) : []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sort === 'name-asc') return String(a.name).localeCompare(String(b.name), 'es');
      if (sort === 'priority') {
        const rank = (p) => (p === 'Alta' ? 0 : 1);
        return rank(a.priority) - rank(b.priority) || (b.score || 0) - (a.score || 0);
      }
      if (sort === 'followup') {
        const ta = a.nextFollowUpAt ? new Date(a.nextFollowUpAt).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.nextFollowUpAt ? new Date(b.nextFollowUpAt).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      }
      return (b.score || 0) - (a.score || 0);
    });

    return filtered;
  }

  function renderOverview(leads) {
    const due = computeDueQueue(leads);
    const priorityItems = [...due.overdue, ...due.today, ...due.uncontactedHigh].slice(0, 6);
    const pList = document.getElementById('overview-priority-list');
    if (pList) {
      if (!priorityItems.length) {
        pList.innerHTML = `<p class="view-desc">Todo al día en esta unidad. ¡Excelente trabajo!</p>`;
      } else {
        pList.innerHTML = priorityItems
          .map(
            (lead) => `
          <div class="priority-item">
            <div class="priority-item-info">
              <div class="priority-item-name">
                <button type="button" class="lead-name-btn" data-action="detail" data-id="${esc(lead.id)}">${esc(lead.name)}</button>
              </div>
              <div class="priority-item-sub">${esc(lead.decisionMaker || lead.category)} · ${esc(lead.comuna)} · Score ${esc(lead.score)}</div>
            </div>
            <div class="row-actions">
              ${renderPrimaryWaButton(lead, true)}
              <button type="button" class="btn btn-xs btn-secondary" data-action="deck" data-id="${esc(lead.id)}">Deck</button>
            </div>
          </div>
        `
          )
          .join('');
      }
    }

    const barsWrap = document.getElementById('overview-pipeline-bars');
    if (barsWrap) {
      const total = Math.max(leads.length, 1);
      barsWrap.innerHTML = PIPELINE_STAGES.map((stage) => {
        const count = leads.filter((l) => l.status === stage).length;
        const pct = Math.round((count / total) * 100);
        return `
          <div class="pipeline-bar-row">
            <span>${esc(stage)}</span>
            <div class="pipeline-bar-track"><div class="pipeline-bar-fill" style="width:${pct}%"></div></div>
            <span class="pipeline-bar-count">${count}</span>
          </div>
        `;
      }).join('');
    }

    const unitTouches = appState.touches.filter((t) => !t.unit || t.unit === appState.unit);
    const tCount = document.getElementById('overview-touches-count');
    if (tCount) tCount.textContent = `${unitTouches.length} toques registrados`;

    const tWrap = document.getElementById('overview-recent-touches');
    if (tWrap) {
      if (!unitTouches.length) {
        tWrap.innerHTML = `<p class="view-desc">Aún no hay toques registrados. Usa los botones WA, Correo o LinkedIn en cualquier lead para comenzar.</p>`;
      } else {
        tWrap.innerHTML = unitTouches
          .slice(0, 8)
          .map(
            (t) => `
          <div class="touch-item">
            <div class="priority-item-info">
              <div class="priority-item-name">${esc(t.leadName || t.leadId)} · <span style="color:var(--accent)">${esc(t.channel)}</span></div>
              <div class="priority-item-sub">${esc(t.note || t.stage || '')} · Próximo: ${esc(formatShortDate(t.nextFollowUpAt))}</div>
            </div>
            <span class="panel-meta">${esc(formatDateTime(t.createdAt))}</span>
          </div>
        `
          )
          .join('');
      }
    }
  }

  function renderLeadsTable(leads) {
    const tbody = document.getElementById('leads-tbody');
    const empty = document.getElementById('leads-empty-state');
    const tableWrap = document.getElementById('leads-table-container');
    const countPill = document.getElementById('leads-results-count');
    if (!tbody) return;

    const list = filterAndSortLeads(leads);
    if (countPill) countPill.textContent = `${list.length} resultado${list.length === 1 ? '' : 's'}`;

    if (!list.length) {
      tbody.innerHTML = '';
      if (empty) empty.hidden = false;
      if (tableWrap) tableWrap.hidden = true;
      return;
    }

    if (empty) empty.hidden = true;
    if (tableWrap) tableWrap.hidden = false;

    tbody.innerHTML = list
      .map((lead) => {
        const finding = lead.findings?.[0]?.title || lead.weakness || '—';
        const fu = followUpBadgeInfo(lead);
        const demoUrl = safeUrl(lead.demoUrl);
        const mapsUrl = safeUrl(lead.googleMapsUrl);
        const emailBtn = lead.email
          ? `<button type="button" class="btn btn-xs btn-ghost" data-action="gmail" data-id="${esc(lead.id)}" title="Abrir Gmail Web redactado">Email</button>`
          : '';
        const liBtn = safeUrl(lead.linkedinSearchUrl)
          ? `<button type="button" class="btn btn-xs btn-ghost" data-action="linkedin" data-id="${esc(lead.id)}" title="Copiar nota y abrir LinkedIn">IN</button>`
          : '';
        const demoBtn = demoUrl
          ? `<a class="btn btn-xs btn-secondary" href="${esc(demoUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir Demo Web en vivo">Demo</a>`
          : '';
        const mapsBtn = mapsUrl
          ? `<a class="btn btn-xs btn-ghost" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir en Google Maps">Map</a>`
          : '';

        return `
          <tr>
            <td data-label="Lead / Decisor">
              <button type="button" class="lead-name-btn" data-action="detail" data-id="${esc(lead.id)}">${esc(lead.name)}</button>
              <span class="lead-sub">${esc(lead.decisionMaker || 'Decisor por confirmar')}${lead.isCustom ? ' · Custom' : ''}</span>
            </td>
            <td data-label="Score"><span class="score-pill">${esc(lead.score ?? 0)}</span></td>
            <td data-label="Prioridad"><span class="badge ${lead.priority === 'Alta' ? 'badge-high' : 'badge-media'}">${esc(lead.priority || 'Media')}</span></td>
            <td data-label="Estado">
              <span class="${statusBadgeClass(lead.status)}">${esc(lead.status)}</span>
              ${fu ? `<span class="lead-sub" style="color:${fu.kind === 'overdue' ? '#FCA5A5' : fu.kind === 'today' ? '#FCD34D' : 'var(--text-muted)'}">${esc(fu.label)}</span>` : ''}
            </td>
            <td data-label="Ubicación / Rubro">
              <span>${esc(lead.comuna || 'Chile')}</span>
              <span class="lead-sub">${esc(lead.category || '—')}</span>
            </td>
            <td data-label="Ticket / Rating">
              <span>${esc(lead.ticketLabel || '—')}</span>
              <span class="lead-sub">${esc(lead.googleRating || (lead.email ? 'Con correo' : 'Sin rating'))}</span>
            </td>
            <td data-label="Hallazgo Clave"><div class="lead-finding" title="${esc(finding)}">${esc(finding)}</div></td>
            <td data-label="Acciones">
              <div class="row-actions">
                ${renderPrimaryWaButton(lead, true)}
                ${emailBtn}
                ${liBtn}
                ${demoBtn}
                ${mapsBtn}
                <button type="button" class="btn btn-xs btn-primary" data-action="deck" data-id="${esc(lead.id)}" title="Abrir presentación 6 slides">Deck</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderTodayQueue(leads) {
    const container = document.getElementById('today-queue');
    const summary = document.getElementById('today-summary-pill');
    if (!container) return;

    const due = computeDueQueue(leads);
    if (summary) summary.textContent = `${due.total} ${due.total === 1 ? 'acción pendiente' : 'acciones pendientes'}`;

    const groups = [
      { title: 'Seguimientos vencidos', items: due.overdue, badgeClass: 'badge-high' },
      { title: 'Vencen hoy', items: due.today, badgeClass: 'badge-media' },
      { title: 'Alta prioridad sin primer contacto', items: due.uncontactedHigh, badgeClass: 'badge-demo' },
    ];

    container.innerHTML = groups
      .map(
        (g) => `
      <section class="today-group">
        <div class="today-group-header">
          <h2 class="today-group-title">${esc(g.title)}</h2>
          <span class="badge ${g.badgeClass}">${g.items.length}</span>
        </div>
        <div class="today-list">
          ${
            g.items.length
              ? g.items
                  .map(
                    (lead) => `
                <div class="priority-item">
                  <div class="priority-item-info">
                    <div class="priority-item-name">
                      <button type="button" class="lead-name-btn" data-action="detail" data-id="${esc(lead.id)}">${esc(lead.name)}</button>
                    </div>
                    <div class="priority-item-sub">${esc(lead.status)} · ${esc(lead.decisionMaker || lead.category)} · ${esc(lead.comuna)}${lead.nextFollowUpAt ? ` · Seg: ${esc(formatShortDate(lead.nextFollowUpAt))}` : ''}</div>
                  </div>
                  <div class="row-actions">
                    ${renderPrimaryWaButton(lead, true)}
                    ${lead.email ? `<button type="button" class="btn btn-xs btn-ghost" data-action="gmail" data-id="${esc(lead.id)}">Gmail</button>` : ''}
                    ${safeUrl(lead.linkedinSearchUrl) ? `<button type="button" class="btn btn-xs btn-ghost" data-action="linkedin" data-id="${esc(lead.id)}">LinkedIn</button>` : ''}
                    <button type="button" class="btn btn-xs btn-primary" data-action="deck" data-id="${esc(lead.id)}">Deck</button>
                  </div>
                </div>
              `
                  )
                  .join('')
              : `<p class="view-desc">Sin elementos en esta cola.</p>`
          }
        </div>
      </section>
    `
      )
      .join('');
  }

  function renderPipeline(leads) {
    const board = document.getElementById('pipeline-board');
    if (!board) return;

    board.innerHTML = PIPELINE_STAGES.map((stage) => {
      const items = leads.filter((l) => l.status === stage);
      return `
        <div class="kanban-col">
          <div class="kanban-col-header">
            <span class="kanban-col-title">${esc(stage)}</span>
            <span class="kanban-count">${items.length}</span>
          </div>
          <div class="kanban-cards">
            ${
              items.length
                ? items
                    .map(
                      (lead) => `
                  <article class="kanban-card">
                    <div>
                      <button type="button" class="lead-name-btn" data-action="detail" data-id="${esc(lead.id)}">${esc(lead.name)}</button>
                      <div class="kanban-card-meta">${esc(lead.comuna || 'Chile')} · ${esc(lead.ticketLabel || lead.category || '')}</div>
                    </div>
                    <select class="select" data-action="stage-select" data-id="${esc(lead.id)}" aria-label="Cambiar etapa de ${esc(lead.name)}">
                      ${PIPELINE_STAGES.map(
                        (s) => `<option value="${esc(s)}" ${s === lead.status ? 'selected' : ''}>${esc(s)}</option>`
                      ).join('')}
                    </select>
                    <div class="kanban-card-footer">
                      <span class="score-pill">${esc(lead.score ?? 0)}</span>
                      <div class="row-actions">
                        ${renderPrimaryWaButton(lead, true)}
                        <button type="button" class="btn btn-xs btn-secondary" data-action="deck" data-id="${esc(lead.id)}">Deck</button>
                      </div>
                    </div>
                  </article>
                `
                    )
                    .join('')
                : `<p class="view-desc" style="font-size:12px">Sin leads</p>`
            }
          </div>
        </div>
      `;
    }).join('');
  }

  function renderPlaybook() {
    const content = document.getElementById('playbook-content');
    const desc = document.getElementById('playbook-desc');
    if (!content) return;

    const ds = appState.datasets[appState.unit];
    if (!ds) {
      content.innerHTML = `<p class="view-desc">Datos no cargados.</p>`;
      return;
    }

    if (appState.unit === 'studio') {
      if (desc) desc.textContent = '7 rutas tácticas de visita en Santiago, guion consultivo de 20 minutos y manejo de objeciones.';
      const routes = ds.routes || [];
      const script = ds.script || [];
      const objections = ds.objections || [];

      content.innerHTML = `
        <div class="panel">
          <div class="panel-header"><h2 class="panel-title">Rutas Tácticas de Visita (A–G)</h2><span class="panel-meta">${routes.length} rutas</span></div>
          <div class="playbook-grid">
            ${routes
              .map(
                (r) => `
              <article class="playbook-card">
                <h3 class="playbook-card-title">${esc(r.title)}</h3>
                <p style="white-space:pre-line;color:var(--text)">${esc(r.stops)}</p>
                <p>${esc(r.rationale || '')}</p>
              </article>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h2 class="panel-title">Guion de Visita &amp; Conversación</h2><span class="panel-meta">${script.length} etapas</span></div>
          <div class="playbook-grid">
            ${script
              .map(
                (s) => `
              <article class="playbook-card">
                <h3 class="playbook-card-title">${esc(s.stage)}</h3>
                <p style="color:var(--text)">“${esc(s.say)}”</p>
                ${s.tip ? `<p><strong>Tip:</strong> ${esc(s.tip)}</p>` : ''}
              </article>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h2 class="panel-title">Manejo de Objeciones</h2><span class="panel-meta">${objections.length} respuestas</span></div>
          <div class="playbook-grid">
            ${objections
              .map(
                (o) => `
              <article class="playbook-card">
                <h3 class="playbook-card-title">“${esc(o.objection)}”</h3>
                <p style="color:var(--text)">${esc(o.response)}</p>
                ${o.tip ? `<p><strong>Tip:</strong> ${esc(o.tip)}</p>` : ''}
              </article>
            `
              )
              .join('')}
          </div>
        </div>
      `;
      return;
    }

    // Labs Playbook
    const pb = ds.meta?.playbook || {};
    if (desc) desc.textContent = 'Playbook B2B de White Dog Labs: propuesta de valor, soluciones IA, ICP y manejo de objeciones.';

    content.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h2 class="panel-title">Propuesta de Valor B2B</h2><span class="panel-meta">labs.whitedogstudio.cl</span></div>
        <p style="margin:0;font-size:14px;color:var(--text)">${esc(pb.valueProposition || '')}</p>
        ${
          Array.isArray(pb.icp) && pb.icp.length
            ? `<div class="outreach-bar" style="margin-top:8px">${pb.icp.map((i) => `<span class="badge badge-demo">${esc(i)}</span>`).join('')}</div>`
            : ''
        }
      </div>

      ${
        Array.isArray(pb.solutions) && pb.solutions.length
          ? `<div class="panel">
              <div class="panel-header"><h2 class="panel-title">Soluciones Core White Dog Labs</h2></div>
              <div class="playbook-grid">
                ${pb.solutions
                  .map(
                    (s) => `
                  <article class="playbook-card">
                    <h3 class="playbook-card-title">${esc(s.name)}</h3>
                    <p>${esc(s.desc)}</p>
                  </article>
                `
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      ${
        Array.isArray(pb.script) && pb.script.length
          ? `<div class="panel">
              <div class="panel-header"><h2 class="panel-title">Guion de Reunión Ejecutiva (20 min)</h2></div>
              <div class="playbook-grid">
                ${pb.script
                  .map(
                    (s) => `
                  <article class="playbook-card">
                    <h3 class="playbook-card-title">${esc(s.stage)}</h3>
                    <p style="color:var(--text)">“${esc(s.say)}”</p>
                    ${s.tip ? `<p><strong>Tip:</strong> ${esc(s.tip)}</p>` : ''}
                  </article>
                `
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      ${
        Array.isArray(pb.objections) && pb.objections.length
          ? `<div class="panel">
              <div class="panel-header"><h2 class="panel-title">Manejo de Objeciones B2B</h2></div>
              <div class="playbook-grid">
                ${pb.objections
                  .map(
                    (o) => `
                  <article class="playbook-card">
                    <h3 class="playbook-card-title">“${esc(o.objection)}”</h3>
                    <p style="color:var(--text)">${esc(o.response)}</p>
                    ${o.tip ? `<p><strong>Tip:</strong> ${esc(o.tip)}</p>` : ''}
                  </article>
                `
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
    `;
  }

  function renderDecksGallery(leads) {
    const grid = document.getElementById('decks-grid');
    if (!grid) return;

    const unitLabel = appState.unit === 'labs' ? 'White Dog Labs · 6 Slides' : 'White Dog Studio · 6 Slides';
    grid.innerHTML = leads
      .map(
        (lead) => `
      <article class="deck-card">
        <div class="deck-card-preview">
          <span class="deck-card-kicker">${esc(unitLabel)}</span>
          <div>
            <div class="deck-card-title">${esc(lead.name)}</div>
            <div class="deck-card-sub">${esc(lead.comuna || 'Chile')} · ${esc(lead.category || '')}</div>
          </div>
        </div>
        <div class="deck-card-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="deck" data-id="${esc(lead.id)}">Abrir presentación</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="deck-download" data-id="${esc(lead.id)}">HTML</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="detail" data-id="${esc(lead.id)}">Ficha</button>
        </div>
      </article>
    `
      )
      .join('');
  }

  function openLeadDetail(leadId) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    appState.currentDetailLeadId = leadId;

    const badgesEl = document.getElementById('lead-dialog-badges');
    const titleEl = document.getElementById('lead-dialog-title');
    const subEl = document.getElementById('lead-dialog-subtitle');
    const bodyEl = document.getElementById('lead-dialog-body');
    const footerEl = document.getElementById('lead-dialog-footer');

    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="badge ${lead.priority === 'Alta' ? 'badge-high' : 'badge-media'}">${esc(lead.priority)}</span>
        <span class="score-pill">${esc(lead.score ?? 0)}</span>
        <span class="${statusBadgeClass(lead.status)}">${esc(lead.status)}</span>
      `;
    }
    if (titleEl) titleEl.textContent = lead.name;
    if (subEl) subEl.textContent = `${lead.category || ''} · ${lead.comuna || 'Chile'} · ${lead.decisionMaker || 'Decisor por confirmar'}`;

    const activeWaStage = appState.selectedWaStage[lead.id] || 'wa1';
    const currentTab = appState.detailScriptTab || 'wa1';
    const scripts = lead.scripts || {};
    const tabContent =
      currentTab === 'email'
        ? `Asunto: ${scripts.emailSubject || ''}\n\n${scripts.emailBody || ''}`
        : currentTab === 'linkedin'
          ? scripts.linkedinNote || ''
          : getWaMessage(lead, currentTab);

    const demoUrl = safeUrl(lead.demoUrl);
    const webUrl = safeUrl(lead.website);
    const igUrl = safeUrl(lead.instagramUrl);
    const mapsUrl = safeUrl(lead.googleMapsUrl);
    const liUrl = safeUrl(lead.linkedinSearchUrl);

    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="detail-card detail-card-span-2">
          <span class="detail-label">Outreach 1-Clic (sin copiar ni pegar)</span>
          <div class="outreach-bar">
            <select id="detail-wa-stage" class="select" style="width:auto;min-width:170px" aria-label="Etapa WhatsApp">
              ${Object.entries(STAGE_LABELS)
                .map(([k, lbl]) => `<option value="${k}" ${k === activeWaStage ? 'selected' : ''}>${esc(lbl)}</option>`)
                .join('')}
            </select>
            ${renderPrimaryWaButton(lead, false)}
            ${lead.email ? `<button type="button" class="btn btn-sm btn-secondary" data-action="gmail" data-id="${esc(lead.id)}">Gmail Web</button>` : ''}
            ${lead.email ? `<button type="button" class="btn btn-sm btn-ghost" data-action="mailto" data-id="${esc(lead.id)}">App Correo</button>` : ''}
            ${liUrl ? `<button type="button" class="btn btn-sm btn-ghost" data-action="linkedin" data-id="${esc(lead.id)}">LinkedIn</button>` : ''}
            ${demoUrl ? `<a class="btn btn-sm btn-secondary" href="${esc(demoUrl)}" target="_blank" rel="noopener noreferrer">Demo Web ↗</a>` : ''}
            ${mapsUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer">Maps ↗</a>` : ''}
            ${igUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(igUrl)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>` : ''}
            ${webUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(webUrl)}" target="_blank" rel="noopener noreferrer">Web ↗</a>` : ''}
          </div>
        </div>

        <div class="detail-grid">
          <div class="detail-card">
            <span class="detail-label">Contacto &amp; Estado</span>
            <div><strong>Tel:</strong> ${esc(lead.phone || '—')} ${hasValidWhatsapp(lead) ? '<span class="badge badge-status-ok" style="margin-left:4px">WA 569 OK</span>' : ''}</div>
            <div><strong>Correo:</strong> ${esc(lead.email || '—')}</div>
            <div><strong>Rating / Ticket:</strong> ${esc(lead.googleRating || '—')} · ${esc(lead.ticketLabel || '—')}</div>
            <label class="field" style="margin-top:6px">
              <span class="field-label">Etapa Pipeline</span>
              <select id="detail-status-select" class="select">
                ${PIPELINE_STAGES.map((s) => `<option value="${esc(s)}" ${s === lead.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="detail-card">
            <span class="detail-label">Seguimiento &amp; Notas</span>
            <div><strong>Último toque:</strong> ${esc(formatDateTime(lead.lastTouchAt))}</div>
            <div><strong>Próximo seguimiento:</strong> ${esc(formatShortDate(lead.nextFollowUpAt))}</div>
            <label class="field" style="margin-top:6px">
              <span class="field-label">Notas internas</span>
              <textarea id="detail-notes" class="textarea" rows="2" placeholder="Anota acuerdos, objeciones o fecha de reunión…">${esc(lead.notes || '')}</textarea>
            </label>
            <button type="button" class="btn btn-secondary btn-xs" id="detail-save-notes" style="align-self:flex-start">Guardar notas</button>
          </div>
        </div>

        <div class="detail-card">
          <span class="detail-label">3 Hallazgos Críticos</span>
          <div class="findings-list">
            ${(lead.findings || [])
              .map(
                (f) => `
              <div class="finding-card">
                <strong>${esc(f.title)}</strong>
                <span>${esc(f.detail)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="detail-card">
          <div class="panel-header">
            <span class="detail-label">Scripts Listos para Enviar</span>
            <button type="button" class="btn btn-xs btn-ghost" id="detail-copy-script">Copiar texto</button>
          </div>
          <div class="script-tabs">
            ${[
              ['wa1', 'WA 1'],
              ['waDiag', 'WA Diag'],
              ['waDay3', 'Día 3'],
              ['waDay7', 'Día 7'],
              ['email', 'Correo'],
              ['linkedin', 'LinkedIn'],
            ]
              .map(
                ([k, lbl]) =>
                  `<button type="button" class="script-tab ${currentTab === k ? 'is-active' : ''}" data-script-tab="${k}">${lbl}</button>`
              )
              .join('')}
          </div>
          <div class="script-box" id="detail-script-box">${esc(tabContent)}</div>
        </div>
      `;

      bodyEl.querySelector('#detail-wa-stage')?.addEventListener('change', (e) => {
        appState.selectedWaStage[lead.id] = e.target.value;
        const waBtn = bodyEl.querySelector('[data-action="wa"]');
        if (waBtn) waBtn.dataset.stage = e.target.value;
      });

      bodyEl.querySelector('#detail-status-select')?.addEventListener('change', (e) => {
        patchLead(lead.id, { status: e.target.value });
        showToast(`Etapa actualizada a "${e.target.value}".`, 'ok');
      });

      bodyEl.querySelector('#detail-save-notes')?.addEventListener('click', () => {
        const val = bodyEl.querySelector('#detail-notes')?.value || '';
        patchLead(lead.id, { notes: val });
        showToast('Notas guardadas.', 'ok');
      });

      bodyEl.querySelectorAll('[data-script-tab]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          appState.detailScriptTab = tabBtn.dataset.scriptTab;
          openLeadDetail(lead.id);
        });
      });

      bodyEl.querySelector('#detail-copy-script')?.addEventListener('click', () => {
        copyToClipboard(tabContent, 'Script copiado al portapapeles.');
      });
    }

    if (footerEl) {
      footerEl.innerHTML = `
        ${lead.isCustom ? `<button type="button" class="btn btn-danger btn-sm" id="detail-delete-btn" style="margin-right:auto">Eliminar lead</button>` : ''}
        <button type="button" class="btn btn-secondary" data-action="deck-download" data-id="${esc(lead.id)}">Descargar Deck HTML</button>
        <button type="button" class="btn btn-primary" data-action="deck" data-id="${esc(lead.id)}">Abrir Presentación (6 Slides)</button>
      `;
      footerEl.querySelector('#detail-delete-btn')?.addEventListener('click', () => deleteCustomLead(lead.id));
    }

    const dlg = document.getElementById('lead-dialog');
    if (dlg && !dlg.open) dlg.showModal();
  }

  function renderAll() {
    renderUnitChrome();
    const leads = getMergedLeads(appState.unit);
    renderKpisAndBadges(leads);
    renderOverview(leads);
    renderLeadsTable(leads);
    renderTodayQueue(leads);
    renderPipeline(leads);
    renderPlaybook();
    renderDecksGallery(leads);
  }

  function switchView(viewId) {
    appState.view = viewId;
    document.querySelectorAll('.view-section').forEach((sec) => {
      const active = sec.id === viewId;
      sec.hidden = !active;
      sec.classList.toggle('is-active', active);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewId);
    });
    const bcView = document.getElementById('breadcrumb-view');
    if (bcView) bcView.textContent = VIEW_LABELS[viewId] || 'Resumen';

    // Close mobile sidebar if open
    document.getElementById('sidebar')?.classList.remove('is-open');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.hidden = true;
  }

  function switchUnit(unit) {
    if (unit !== 'studio' && unit !== 'labs') return;
    appState.unit = unit;
    appState.filters.search = '';
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = '';
    renderAll();
  }

  function exportCsv() {
    if (appState.apiAvailable) {
      window.location.href = `/api/export.csv?unit=${encodeURIComponent(appState.unit)}`;
      showToast(`Exportando CSV de ${appState.unit.toUpperCase()}…`, 'ok');
      return;
    }

    const leads = getMergedLeads(appState.unit);
    const cols = ['id', 'name', 'priority', 'score', 'status', 'comuna', 'category', 'decisionMaker', 'phone', 'email', 'ticketLabel', 'weakness', 'nextFollowUpAt'];
    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [cols.join(','), ...leads.map((l) => cols.map((c) => csvCell(l[c])).join(','))];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `white-dog-${appState.unit}-leads.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('CSV exportado correctamente.', 'ok');
  }

  /* --------------------------------------------------------------------------
     Global Event Delegation & Safari Dialog Light-Dismiss Fallback
     -------------------------------------------------------------------------- */
  function bindEvents() {
    // Unit Switcher
    document.querySelectorAll('[data-unit-switch]').forEach((btn) => {
      btn.addEventListener('click', () => switchUnit(btn.dataset.unitSwitch));
    });

    // Sidebar Navigation
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.gotoView));
    });

    // Mobile sidebar toggle
    const toggleBtn = document.getElementById('sidebar-toggle-btn');
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const closeSidebar = () => {
      sidebar?.classList.remove('is-open');
      if (backdrop) backdrop.hidden = true;
    };
    toggleBtn?.addEventListener('click', () => {
      sidebar?.classList.add('is-open');
      if (backdrop) backdrop.hidden = false;
    });
    backdrop?.addEventListener('click', closeSidebar);

    // Topbar actions
    document.getElementById('btn-export-csv')?.addEventListener('click', exportCsv);
    document.getElementById('btn-new-lead')?.addEventListener('click', () => {
      const form = document.getElementById('new-lead-form');
      form?.reset();
      const unitSelect = document.getElementById('new-lead-unit');
      if (unitSelect) unitSelect.value = appState.unit;
      document.getElementById('new-lead-dialog')?.showModal();
    });

    // Filters
    document.getElementById('search-input')?.addEventListener('input', (e) => {
      appState.filters.search = e.target.value;
      renderLeadsTable(getMergedLeads());
    });
    ['priority', 'status', 'channel', 'sort'].forEach((key) => {
      document.getElementById(`filter-${key}`)?.addEventListener('change', (e) => {
        appState.filters[key] = e.target.value;
        renderLeadsTable(getMergedLeads());
      });
    });

    const resetFilters = () => {
      appState.filters = { search: '', priority: '', status: '', channel: '', sort: 'score-desc' };
      const s = document.getElementById('search-input');
      if (s) s.value = '';
      ['priority', 'status', 'channel'].forEach((k) => {
        const el = document.getElementById(`filter-${k}`);
        if (el) el.value = '';
      });
      const sortEl = document.getElementById('filter-sort');
      if (sortEl) sortEl.value = 'score-desc';
      renderLeadsTable(getMergedLeads());
    };
    document.getElementById('btn-reset-filters')?.addEventListener('click', resetFilters);
    document.getElementById('btn-empty-reset')?.addEventListener('click', resetFilters);

    // Close dialog buttons
    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dlg = document.getElementById(btn.dataset.closeDialog);
        dlg?.close();
      });
    });

    // Safari fallback for <dialog closedby="any"> light dismiss
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inDialog =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (!inDialog) dialog.close();
      });
    });

    // Delegated Lead Actions across all views & dialogs
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (!id) return;

      if (action === 'detail') openLeadDetail(id);
      else if (action === 'wa') handleQuickWhatsApp(id, btn.dataset.stage);
      else if (action === 'gmail') handleEmail(id, 'gmail');
      else if (action === 'mailto') handleEmail(id, 'mailto');
      else if (action === 'linkedin') handleLinkedIn(id);
      else if (action === 'deck') {
        const lead = findLeadById(id);
        if (lead && window.WDSDeck) window.WDSDeck.open(lead, lead.unit);
      } else if (action === 'deck-download') {
        const lead = findLeadById(id);
        if (lead && window.WDSDeck) window.WDSDeck.exportStandaloneHTML(lead, lead.unit);
      }
    });

    document.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-action="stage-select"]');
      if (!sel) return;
      patchLead(sel.dataset.id, { status: sel.value });
      showToast(`Lead movido a "${sel.value}".`, 'ok');
    });

    // New Lead Form Submission
    document.getElementById('new-lead-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;

      const unit = String(fd.get('unit') || appState.unit);
      const phone = String(fd.get('phone') || '').trim();
      const weakness = String(fd.get('weakness') || '').trim();
      const solution = String(fd.get('solution') || '').trim();
      const draft = {
        unit,
        priority: String(fd.get('priority') || 'Alta'),
        score: Math.max(0, Math.min(100, Number(fd.get('score') || 82))),
        name,
        category: String(fd.get('category') || '').trim() || (unit === 'labs' ? 'Servicios B2B' : 'Gastronomía'),
        comuna: String(fd.get('comuna') || '').trim() || 'Santiago',
        decisionMaker: String(fd.get('decisionMaker') || '').trim() || 'Gerencia / Dueño',
        phone,
        whatsappDigits: extractChileanMobileDigits(phone),
        email: String(fd.get('email') || '').trim(),
        website: String(fd.get('website') || '').trim(),
        demoUrl: '',
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${fd.get('comuna') || 'Chile'}`)}`,
        instagramUrl: String(fd.get('instagramUrl') || '').trim(),
        linkedinSearchUrl: String(fd.get('linkedinSearchUrl') || '').trim(),
        googleRating: '',
        ticketLabel: String(fd.get('ticketLabel') || '').trim(),
        badge: 'Lead agregado en Sales OS',
        findings: [
          { title: 'Oportunidad principal detectada', detail: weakness || 'Fuga de consultas o reservas por fricción en el primer contacto.' },
          { title: 'Velocidad de respuesta', detail: 'Potencial inmediato de mejorar conversión respondiendo en menos de 2 minutos.' },
          { title: 'Solución propuesta', detail: solution || (unit === 'labs' ? 'Chatbot IA 24/7 + Reputación Google' : 'Motor de Ventas Gastronómico 4 flujos') },
        ],
        weakness,
        salesAngle: weakness,
        solution,
        notes: String(fd.get('notes') || '').trim(),
        status: 'Por contactar',
        isCustom: true,
      };
      draft.scripts = generateScriptsForNewLead(draft);

      let created = { ...draft, id: `custom-${Date.now()}` };

      if (appState.apiAvailable) {
        try {
          const res = await fetch('/api/leads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(draft),
          });
          if (res.ok) {
            const payload = await res.json();
            if (payload?.lead) created = { ...created, ...payload.lead, isCustom: true };
          }
        } catch {
          // Keep local created lead
        }
      }

      appState.customLeads.unshift(created);
      saveLocalOverlay();
      document.getElementById('new-lead-dialog')?.close();

      if (appState.unit !== unit) appState.unit = unit;
      renderAll();
      switchView('view-leads');
      showToast(`"${created.name}" creado con scripts y deck 6 slides.`, 'ok');
    });
  }

  async function init() {
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.placeholder = 'Buscar lead, comuna o decisor...';
    bindEvents();
    await loadInitialState();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
