/* ============================================================================
   White Dog · Plataforma Comercial (Studio & Labs)
   100% Español · Persistencia dual: API REST (/api/*) + localStorage
   ============================================================================ */
(function () {
  'use strict';

  const STORAGE_KEY = 'wds_sales_os_state_v1';
  const PIPELINE_STAGES = [
    'Por contactar',
    'Contactado',
    'Diagnóstico enviado',
    'Reunión 30 min',
    'Propuesta enviada',
    'Cerrado',
    'Descartado',
  ];

  const VIEW_LABELS = {
    'view-overview': 'Resumen',
    'view-leads': 'Prospectos',
    'view-today': 'Hoy y Seguimientos',
    'view-pipeline': 'Embudo de Ventas',
    'view-playbook': 'Rutas y Guion',
    'view-decks': 'Presentaciones',
  };

  const STAGE_LABELS = {
    wa1: '1. Primer contacto',
    waDiag: '2. Diagnóstico 3 pts',
    waDay3: '3. Día 3',
    waDay7: '4. Día 7',
  };

  /* Íconos SVG compactos para fila de contacto en 1 clic */
  const ICONS = {
    wa: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    phone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    ig: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/></svg>`,
    mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
    linkedin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>`,
    map: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
    demo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  };

  const appState = {
    unit: 'studio',
    view: 'view-overview',
    clientMode: false,
    apiAvailable: false,
    datasets: { studio: null, labs: null },
    marketPool: { studio: [], labs: [] },
    msMode: 'market',
    msResults: [],
    msSelected: new Set(),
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
    selectedWaStage: {},
    detailScriptTab: 'wa1',
    currentDetailLeadId: null,
  };

  /* --------------------------------------------------------------------------
     Utilidades (limpieza ejecutiva, escape XSS, fechas, CLP)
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

  function cleanDecisionMakerShort(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return 'Decisor por confirmar';
    const segments = text
      .split(/[\n|;]+/)
      .map((s) => s.replace(/^[\s•\-–—*]+/, '').replace(/\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim())
      .filter(Boolean);
    if (!segments.length) return 'Decisor por confirmar';
    if (segments[0].endsWith(':') && segments[1]) {
      const role = segments[0].replace(/:+\s*$/, '').trim();
      const person = segments[1].replace(/^[\s•\-–—*]+/, '').trim();
      return person ? `${person} · ${role}` : role;
    }
    return segments[0].replace(/:+\s*$/, '').trim() || 'Decisor por confirmar';
  }

  function shortComuna(raw) {
    return (
      String(raw ?? 'Chile')
        .replace(/\([^)]*\)/g, '')
        .replace(/,?\s*Regi[oó]n Metropolitana/gi, '')
        .replace(/,?\s*RM\b/gi, '')
        .split(',')[0]
        .trim() || 'Chile'
    );
  }

  function shortCategory(raw) {
    const cleaned = String(raw ?? '')
      .replace(/\([^)]*\)/g, '')
      .split(/[•|;,/]/)[0]
      .trim();
    return cleaned.length > 26 ? cleaned.slice(0, 26).replace(/\s+\S*$/, '') : cleaned || 'Negocio';
  }

  function shortSolutionLabel(lead) {
    const raw = String(lead.solution || '').trim();
    const isLabs = (lead.unit || appState.unit) === 'labs';
    if (!raw) return isLabs ? 'Asistente IA 24/7 + Reputación' : 'Motor de Ventas 4 flujos';
    if (!isLabs && /motor de ventas/i.test(raw)) {
      return /web|sitio|demo/i.test(raw) ? 'Motor de Ventas 4 flujos + Web' : 'Motor de Ventas Gastronómico';
    }
    const parts = raw.split(/\s*\+\s*/).map((s) => s.trim()).filter(Boolean);
    const joined = parts.slice(0, 2).join(' + ');
    const trimmed = joined.length <= 44 ? joined : joined.slice(0, 44).replace(/\s+\S*$/, '');
    return trimmed.replace(/[\s+·,-]+$/, '').trim();
  }

  function cleanPhoneDisplay(raw) {
    const cleaned = String(raw ?? '')
      .replace(/^(whatsapp|celular|tel[eé]fono|fijo|m[oó]vil)(\s*\/\s*(whatsapp|celular|tel[eé]fono|fijo|m[oó]vil))*\s*:?\s*/gi, '')
      .replace(/^[•·\s:-]+/, '')
      .trim();
    return cleaned || '—';
  }

  function cleanFindingTitle(raw) {
    return String(raw ?? '')
      .replace(/\(?\s*DEMO\s+WEB\s+LISTA\s*\)?/gi, '')
      .replace(/\(?\s*DEMO\s+EN\s+VIVO\s*\)?/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/[—–-]\s*$/, '')
      .trim();
  }

  function getInitials(name) {
    const words = String(name ?? '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return 'WD';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  function parseTicketValueCLP(ticketLabel, unit) {
    const txt = String(ticketLabel ?? '').replace(/\./g, '');
    const nums = [...txt.matchAll(/\$?\s*(\d{5,8})/g)].map((m) => Number(m[1])).filter((n) => n >= 50000);
    if (nums.length >= 2) return Math.round((nums[0] + nums[1]) / 2);
    if (nums.length === 1) return nums[0];
    // Fallback realista si el ticket es texto ("Ticket medio-alto")
    if (/alto/i.test(String(ticketLabel))) return unit === 'labs' ? 1200000 : 550000;
    return unit === 'labs' ? 950000 : 420000;
  }

  function safeDemoHref(raw) {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (val.startsWith('/demos/') || val.startsWith('./demos/')) return appState.apiAvailable ? val : '';
    return safeUrl(val);
  }

  function hasLiveDemo(lead) {
    return Boolean(safeDemoHref(lead.demoUrl) || lead.demoHtmlGenerated);
  }

  function isLocalDemoUrl(raw) {
    const val = String(raw ?? '').trim();
    return val.startsWith('/demos/') || val.startsWith('./demos/');
  }

  function isPublishedDemoUrl(raw) {
    return /^https?:\/\/demos\.whitedogstudio\.cl\//i.test(String(raw ?? '').trim());
  }

  function openGeneratedDemo(lead) {
    if (!lead || !window.WDSDemoGen) {
      showToast('Generador de demos no disponible.', 'warn');
      return;
    }
    const html = window.WDSDemoGen.buildDemoHtml(lead);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function downloadGeneratedDemo(lead) {
    if (!lead || !window.WDSDemoGen) {
      showToast('Generador de demos no disponible.', 'warn');
      return;
    }
    const slug = lead.demoSlug || window.WDSDemoGen.slugifyDemo(lead.name);
    const html = window.WDSDemoGen.buildDemoHtml(lead);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'demo-whitedog'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast(`Demo descargada (${slug}.html).`, 'ok');
  }

  async function handleGenerateDemo(leadId) {
    const lead = findLeadById(leadId);
    if (!lead) return;

    if (appState.apiAvailable) {
      showToast(`Generando página web demo para ${lead.name}…`, 'default');
      try {
        const res = await fetch(`/api/leads/${encodeURIComponent(leadId)}/generate-demo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const demoUrl = data.demoUrl || (data.lead && data.lead.demoUrl) || '';
        appState.overrides[leadId] = {
          ...(appState.overrides[leadId] || {}),
          demoUrl,
          demoSlug: data.slug || '',
          demoHtmlGenerated: true,
        };
        saveLocalOverlay();
        renderAll();
        if (appState.currentDetailLeadId === leadId && document.getElementById('lead-dialog')?.open) {
          openLeadDetail(leadId);
        }
        showToast('Página web demo creada y lista para abrir.', 'ok');
        return;
      } catch {
        // Fallback a generación en navegador
      }
    }

    if (window.WDSDemoGen) {
      const slug = window.WDSDemoGen.slugifyDemo(lead.name);
      appState.overrides[leadId] = {
        ...(appState.overrides[leadId] || {}),
        demoSlug: slug,
        demoHtmlGenerated: true,
      };
      saveLocalOverlay();
      renderAll();
      if (appState.currentDetailLeadId === leadId && document.getElementById('lead-dialog')?.open) {
        openLeadDetail(leadId);
      }
      openGeneratedDemo(findLeadById(leadId));
      showToast('Demo generada en memoria y abierta en nueva pestaña.', 'ok');
    } else {
      showToast('No se pudo generar la demo.', 'warn');
    }
  }

  async function handlePublishDemo(leadId, btnEl) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    if (!appState.apiAvailable) {
      showToast('La publicación a demos.whitedogstudio.cl requiere el servidor local.', 'warn');
      return;
    }

    const prevText = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Publicando en demos.whitedogstudio.cl…';
    }
    showToast('Publicando en demos.whitedogstudio.cl…', 'default');

    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(leadId)}/publish-demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const updated = data.lead || {};
      appState.overrides[leadId] = {
        ...(appState.overrides[leadId] || {}),
        demoUrl: data.demoUrl || updated.demoUrl,
        scripts: updated.scripts || lead.scripts,
        demoHtmlGenerated: true,
      };
      saveLocalOverlay();
      renderAll();
      if (appState.currentDetailLeadId === leadId && document.getElementById('lead-dialog')?.open) {
        openLeadDetail(leadId);
      }
      showToast('Demo publicada en demos.whitedogstudio.cl y link agregado a mensajes.', 'ok');
    } catch {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = prevText || 'Publicar en demos.whitedogstudio.cl';
      }
      showToast('Error al publicar la demo. Revisa la conexión con GitHub.', 'warn');
    }
  }

  function formatCompactCLP(amount) {
    if (!amount || amount <= 0) return '—';
    if (amount >= 1_000_000) {
      const m = (amount / 1_000_000).toFixed(1).replace('.', ',');
      return `$${m}M`;
    }
    return `$${Math.round(amount / 1000)}k`;
  }

  function formatRatingShort(rating) {
    const m = String(rating ?? '').match(/(\d[.,]\d)/);
    return m ? `★ ${m[1].replace('.', ',')}` : '';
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
    return new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: 'short' }).format(d);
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
    if (ts < todayStartMs()) return { kind: 'overdue', label: `Vencido · ${formatShortDate(lead.nextFollowUpAt)}` };
    if (ts <= todayEndMs()) return { kind: 'today', label: 'Seguimiento hoy' };
    return { kind: 'future', label: `Próximo · ${formatShortDate(lead.nextFollowUpAt)}` };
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
     Carga de datos y persistencia dual
     -------------------------------------------------------------------------- */
  function normalizeStage(status) {
    return /^Reuni[oó]n\s+20\s*min$/i.test(String(status ?? '').trim()) ? 'Reunión 30 min' : status;
  }

  function readLocalOverlay() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { overrides: {}, customLeads: [], touches: [] };
      const parsed = JSON.parse(raw);
      const overrides = parsed.overrides || {};
      Object.keys(overrides).forEach((k) => {
        if (overrides[k]?.status) overrides[k].status = normalizeStage(overrides[k].status);
      });
      const customLeads = (Array.isArray(parsed.customLeads) ? parsed.customLeads : []).map((l) => ({
        ...l,
        status: normalizeStage(l.status),
      }));
      return {
        overrides,
        customLeads,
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
      // Ignorar errores de cuota en vistas embebidas
    }
  }

  async function handleDeleteDemo(leadId, btnEl) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    const ok = window.confirm(
      `¿Eliminar por completo la página web demo de ${lead.name}?\n\nSe borrará del servidor (local/Railway), del dominio público demos.whitedogstudio.cl (si estaba publicada) y de su carpeta DEMOS Y STOCK, dejando constancia en tu Excel.`
    );
    if (!ok) return;

    const prevText = btnEl ? btnEl.textContent : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Eliminando…';
    }

    const nowIso = new Date().toISOString();
    let deletedAt = nowIso;
    let updatedScripts = lead.scripts;

    if (appState.apiAvailable) {
      try {
        const res = await fetch(`/api/leads/${encodeURIComponent(leadId)}/demo`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        deletedAt = data.demoDeletedAt || nowIso;
        if (data.lead?.scripts) updatedScripts = data.lead.scripts;
      } catch {
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.textContent = prevText || 'Borrar Web';
        }
        showToast('No se pudo eliminar la demo del servidor.', 'warn');
        return;
      }
    }

    appState.overrides[leadId] = {
      ...(appState.overrides[leadId] || {}),
      demoUrl: '',
      demoStatus: 'Eliminada',
      demoDeletedAt: deletedAt,
      demoHtmlGenerated: false,
      scripts: updatedScripts,
    };
    saveLocalOverlay();
    renderAll();
    if (appState.currentDetailLeadId === leadId && document.getElementById('lead-dialog')?.open) {
      openLeadDetail(leadId);
    }
    showToast('Página web demo eliminada por completo y registrada en Excel.', 'ok');
  }

  async function handleSyncExcel() {
    const btn = document.getElementById('btn-sync-excel');
    if (!appState.apiAvailable) {
      showToast('El respaldo en Excel requiere el servidor local.', 'warn');
      return;
    }
    const prevSpan = btn?.querySelector('span');
    const prevText = prevSpan ? prevSpan.textContent : '';
    if (btn) btn.disabled = true;
    if (prevSpan) prevSpan.textContent = 'Respaldando…';
    try {
      const res = await fetch('/api/sync-excel', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        showToast(
          `Excel respaldado: ${data.contactedCount ?? 0} contactados · ${data.activeDemosCount ?? 0} demos activas · ${data.deletedDemosCount ?? 0} eliminadas · ${data.autoPhotoRows ?? 0} fuentes de fotos`,
          'ok'
        );
      } else {
        showToast(data.reason || 'Respaldo omitido en este entorno.', 'warn');
      }
    } catch {
      showToast('No se pudo respaldar el Excel.', 'warn');
    } finally {
      if (btn) btn.disabled = false;
      if (prevSpan) prevSpan.textContent = prevText || 'Respaldar Excel';
    }
  }

  function updateSyncIndicator() {
    const dot = document.getElementById('sync-dot');
    const label = document.getElementById('sync-label');
    const syncExcelBtn = document.getElementById('btn-sync-excel');
    if (syncExcelBtn) syncExcelBtn.hidden = !appState.apiAvailable;
    if (!dot || !label) return;
    if (appState.apiAvailable) {
      dot.classList.remove('is-local');
      label.textContent = 'Sincronizado (Servidor local)';
    } else {
      dot.classList.add('is-local');
      label.textContent = 'Modo Vista Previa';
    }
  }

  async function loadMarketPool() {
    const embeddedPool = window.__WDS_DATA__?.marketPool;
    if (location.protocol === 'file:' && embeddedPool) {
      appState.marketPool = embeddedPool;
      return;
    }
    try {
      const res = await fetch('./data/market-pool.json', { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const pool = await res.json();
      appState.marketPool = {
        studio: Array.isArray(pool.studio) ? pool.studio : [],
        labs: Array.isArray(pool.labs) ? pool.labs : [],
      };
    } catch {
      if (embeddedPool) appState.marketPool = embeddedPool;
    }
  }

  async function loadInitialState() {
    const embedded = window.__WDS_DATA__;
    if (location.protocol === 'file:' && embedded) {
      appState.apiAvailable = false;
      appState.datasets.studio = embedded.studio;
      appState.datasets.labs = embedded.labs;
      appState.marketPool = embedded.marketPool || { studio: [], labs: [] };
      const local = readLocalOverlay();
      appState.overrides = local.overrides;
      appState.customLeads = local.customLeads;
      appState.touches = local.touches;
      updateSyncIndicator();
      return;
    }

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
      await loadMarketPool();
      saveLocalOverlay();
      updateSyncIndicator();
      return;
    } catch {
      appState.apiAvailable = false;
    }

    if (embedded) {
      appState.datasets.studio = embedded.studio;
      appState.datasets.labs = embedded.labs;
      appState.marketPool = embedded.marketPool || { studio: [], labs: [] };
    } else {
      try {
        const [sRes, lRes] = await Promise.all([
          fetch('./data/studio-leads.json'),
          fetch('./data/labs-leads.json'),
        ]);
        if (sRes.ok) appState.datasets.studio = await sRes.json();
        if (lRes.ok) appState.datasets.labs = await lRes.json();
      } catch {
        // Sin datos remotos
      }
      await loadMarketPool();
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
        status: normalizeStage(ov.status || lead.status || 'Por contactar'),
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
        showToast('Cambio guardado en este navegador.', 'warn');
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
          if (data?.touch) appState.touches[0] = data.touch;
          saveLocalOverlay();
        }
      } catch {
        // Conserva estado local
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
        // Ignorar
      }
    }

    document.getElementById('lead-dialog')?.close();
    showToast('Prospecto eliminado.', 'ok');
    renderAll();
  }

  /* --------------------------------------------------------------------------
     Enlaces de contacto y generador de mensajes
     -------------------------------------------------------------------------- */
  function getWaMessage(lead, stage) {
    const scripts = lead.scripts || {};
    return scripts[stage] || scripts.wa1 || `Hola ${cleanDecisionMakerShort(lead.decisionMaker)}, te escribo por ${lead.name}.`;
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
    return `https://wa.me/${digits}?text=${encodeURIComponent(getWaMessage(lead, stage))}`;
  }

  function generateScriptsForNewLead(data) {
    const isLabs = data.unit === 'labs';
    const first = cleanDecisionMakerShort(data.decisionMaker).split(/\s+/)[0] || '';
    const greet = first && first !== 'Decisor' ? `Hola ${first}` : `Hola equipo de ${data.name}`;
    const weakness = data.weakness || (isLabs ? 'oportunidades perdidas fuera de horario' : 'fricción en reservas y seguimiento');
    const solution =
      data.solution ||
      (isLabs
        ? 'Asistente IA 24/7 + Sistema de Reputación Google + Automatización comercial'
        : 'Motor de Ventas Gastronómico (4 pasos)');

    const wa1 = isLabs
      ? `${greet}, soy Jason de White Dog Labs. Revisamos la presencia digital de ${data.name} y detectamos 3 oportunidades concretas (${weakness}). ¿Te parece una reunión de 30 min esta semana para mostrártelas?`
      : `${greet}, soy Jason de White Dog Studio. Revisamos ${data.name} en ${data.comuna || 'Santiago'} y armamos un diagnóstico visual breve (${weakness}). ¿Te sirve que te lo comparta por acá?`;

    const waDiag = `${greet}, te comparto los 3 puntos que vimos en ${data.name}:\n1) ${weakness}\n2) Oportunidad clara de respuesta más rápida en primer contacto\n3) Solución recomendada: ${solution}\n\nSi te hace sentido, lo revisamos en 30 minutos.`;
    const waDay3 = `${greet}, te escribo corto para saber si alcanzaste a ver el diagnóstico de ${data.name}. Si prefieres, te lo resumo en una conversación de 30 min esta semana.`;
    const waDay7 = `${greet}, cierro el seguimiento por ahora para no molestar. Si más adelante quieren activar ${solution} en ${data.name}, me escribes y retomamos. ¡Éxito!`;

    const emailSubject = `Diagnóstico ejecutivo para ${data.name} (30 min)`;
    const emailBody = `${greet},\n\nRevisamos brevemente la presencia digital y comercial de ${data.name} (${data.comuna || 'Chile'}) y detectamos un punto clave de mejora: ${weakness}.\n\nNuestra recomendación es evaluar ${solution} con una hoja de ruta clara de 30-60-90 días.\n\n¿Te parece coordinar una reunión de 30 minutos esta semana para mostrarte el diagnóstico completo?\n\nUn saludo,\nJason Sazo Vera\n${isLabs ? 'White Dog Labs · https://labs.whitedogstudio.cl' : 'White Dog Studio · https://whitedogstudio.cl'}\n+56 9 8222 6253`;

    let linkedinNote = `${greet}, vi el trabajo de ${data.name} y preparamos 3 ideas prácticas para mejorar ${weakness}. Me encantaría conectar y compartir el diagnóstico de 30 min.`;
    if (linkedinNote.length > 280) linkedinNote = `${linkedinNote.slice(0, 277)}...`;

    return { wa1, waDiag, waDay3, waDay7, emailSubject, emailBody, linkedinNote };
  }

  /* --------------------------------------------------------------------------
     Acciones de contacto en 1 clic
     -------------------------------------------------------------------------- */
  async function handleQuickWhatsApp(leadId, stageOverride) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    const stage = stageOverride || appState.selectedWaStage[leadId] || 'wa1';
    const msg = getWaMessage(lead, stage);

    if (hasValidWhatsapp(lead)) {
      window.open(buildWhatsAppUrl(lead, stage), '_blank', 'noopener,noreferrer');
      await recordTouch(leadId, 'WhatsApp', stage, `Mensaje ${STAGE_LABELS[stage] || stage} abierto`);
      showToast(`WhatsApp abierto (${STAGE_LABELS[stage] || stage}) · Seguimiento programado.`, 'ok');
    } else if (safeUrl(lead.instagramUrl)) {
      await copyToClipboard(msg, 'Sin móvil WhatsApp: mensaje copiado. Abriendo Instagram…');
      window.open(safeUrl(lead.instagramUrl), '_blank', 'noopener,noreferrer');
      await recordTouch(leadId, 'Instagram', stage, 'Mensaje copiado para Instagram');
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
      showToast('Este prospecto no tiene correo cargado.', 'warn');
      return;
    }
    const url = mode === 'gmail' ? buildGmailComposeUrl(lead) : buildMailtoUrl(lead);
    window.open(url, mode === 'gmail' ? '_blank' : '_self', mode === 'gmail' ? 'noopener,noreferrer' : undefined);
    await recordTouch(leadId, mode === 'gmail' ? 'Correo web' : 'Correo', 'email', `Correo a ${lead.email}`);
    showToast(`${mode === 'gmail' ? 'Correo web' : 'Aplicación de correo'} abierta · Seguimiento +3 días.`, 'ok');
  }

  async function handleLinkedIn(leadId) {
    const lead = findLeadById(leadId);
    if (!lead) return;
    const note = lead.scripts?.linkedinNote || '';
    const url = safeUrl(lead.linkedinSearchUrl);
    if (note) await copyToClipboard(note, 'Nota para LinkedIn copiada al portapapeles.');
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      await recordTouch(leadId, 'LinkedIn', 'linkedin', 'Nota copiada y perfil abierto');
    } else if (!note) {
      showToast('Sin enlace ni nota de LinkedIn.', 'warn');
    }
  }

  /* --------------------------------------------------------------------------
     Renderizado de componentes UI
     -------------------------------------------------------------------------- */
  function statusBadgeClass(status) {
    if (status === 'Cerrado') return 'badge badge-status-ok';
    if (status === 'Reunión 30 min' || status === 'Propuesta enviada') return 'badge badge-status-info';
    if (status === 'Diagnóstico enviado' || status === 'Contactado') return 'badge badge-demo';
    return 'badge badge-status';
  }

  function renderIconPillWa(lead) {
    const stage = appState.selectedWaStage[lead.id] || 'wa1';
    if (hasValidWhatsapp(lead)) {
      return `<button type="button" class="icon-pill is-wa" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}" title="WhatsApp directo (${esc(lead.phone)})" aria-label="WhatsApp">${ICONS.wa}</button>`;
    }
    if (safeUrl(lead.instagramUrl)) {
      return `<button type="button" class="icon-pill" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}" title="Instagram directo (copia mensaje)" aria-label="Instagram">${ICONS.ig}</button>`;
    }
    if (telHref(lead.phone)) {
      return `<button type="button" class="icon-pill" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}" title="Llamar (${esc(lead.phone)})" aria-label="Llamar">${ICONS.phone}</button>`;
    }
    return `<span class="icon-pill is-disabled" title="Sin teléfono" aria-hidden="true">${ICONS.phone}</span>`;
  }

  function renderPrimaryWaTextBtn(lead) {
    const stage = appState.selectedWaStage[lead.id] || 'wa1';
    if (hasValidWhatsapp(lead)) {
      return `<button type="button" class="btn btn-xs btn-wa" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}">WhatsApp</button>`;
    }
    if (safeUrl(lead.instagramUrl)) {
      return `<button type="button" class="btn btn-xs btn-secondary" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}">Instagram</button>`;
    }
    if (telHref(lead.phone)) {
      return `<button type="button" class="btn btn-xs btn-secondary" data-action="wa" data-id="${esc(lead.id)}" data-stage="${esc(stage)}">Llamar</button>`;
    }
    return '';
  }

  function renderUnitChrome() {
    const isLabs = appState.unit === 'labs';
    document.body.dataset.unit = appState.unit;
    document.body.classList.toggle('client-mode', appState.clientMode);

    const logo = document.getElementById('brand-logo');
    const labsText = document.getElementById('brand-labs-text');
    const embeddedLogos = window.__WDS_LOGOS__;
    if (logo) {
      logo.src = embeddedLogos?.[appState.unit] || (isLabs ? './brand/logo-labs.png' : './brand/logo-studio.png');
      logo.alt = isLabs ? 'White Dog Labs' : 'White Dog Studio';
    }
    if (labsText) labsText.hidden = !isLabs;

    const btnStudio = document.getElementById('switch-unit-studio');
    const btnLabs = document.getElementById('switch-unit-labs');
    btnStudio?.classList.toggle('is-active', !isLabs);
    btnStudio?.setAttribute('aria-pressed', String(!isLabs));
    btnLabs?.classList.toggle('is-active', isLabs);
    btnLabs?.setAttribute('aria-pressed', String(isLabs));

    const playbookLabel = isLabs ? 'Estrategia B2B' : 'Rutas y Guion';
    const navPlaybookLabel = document.getElementById('nav-playbook-label');
    if (navPlaybookLabel) navPlaybookLabel.textContent = playbookLabel;
    VIEW_LABELS['view-playbook'] = playbookLabel;

    const bcUnit = document.getElementById('breadcrumb-unit');
    const bcView = document.getElementById('breadcrumb-view');
    const subtitle = document.getElementById('topbar-subtitle');
    const indText = document.getElementById('unit-indicator-text');
    const sideMeta = document.getElementById('sidebar-meta');
    const clientBtn = document.getElementById('btn-client-mode');

    if (bcUnit) bcUnit.textContent = isLabs ? 'White Dog Labs' : 'White Dog Studio';
    if (bcView) bcView.textContent = VIEW_LABELS[appState.view] || 'Resumen';
    if (subtitle) {
      subtitle.textContent = isLabs
        ? 'Prospección B2B de alto valor · IA, Reputación y Soluciones'
        : 'Plataforma comercial ejecutiva · Gastronomía Santiago';
    }
    if (indText) indText.textContent = isLabs ? 'Labs · IA y B2B' : 'Studio · Gastronomía';
    if (sideMeta) sideMeta.textContent = isLabs ? 'labs.whitedogstudio.cl' : 'whitedogstudio.cl';
    if (clientBtn) clientBtn.setAttribute('aria-pressed', String(appState.clientMode));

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
    const activePortfolio = leads.filter((l) => l.status !== 'Descartado');
    const high = activePortfolio.filter((l) => l.priority === 'Alta').length;
    const pending = activePortfolio.filter((l) => l.status === 'Por contactar').length;
    const active = activePortfolio.filter((l) =>
      ['Contactado', 'Diagnóstico enviado', 'Reunión 30 min', 'Propuesta enviada'].includes(l.status)
    ).length;
    const avgScore = activePortfolio.length
      ? Math.round(activePortfolio.reduce((sum, l) => sum + (Number(l.score) || 0), 0) / activePortfolio.length)
      : 0;
    const potentialTotal = activePortfolio.reduce(
      (sum, l) => sum + parseTicketValueCLP(l.ticketLabel, appState.unit),
      0
    );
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
    setText('kpi-potential', formatCompactCLP(potentialTotal));
    setText('kpi-potential-meta', 'Mensual estimado');

    setText('badge-leads-count', leads.length);
    setText('badge-today-count', dueQueue.total);
    setText('badge-decks-count', leads.length);

    const demoCount = leads.filter((l) => hasLiveDemo(l)).length;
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
      if (channel === 'demo' && !hasLiveDemo(lead)) return false;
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
        pList.innerHTML = `<p class="view-desc">Todo al día en esta unidad.</p>`;
      } else {
        pList.innerHTML = priorityItems
          .map(
            (lead) => `
          <div class="priority-item">
            <div class="priority-item-info">
              <div class="priority-item-name">
                <button type="button" class="lead-name-btn" data-action="detail" data-id="${esc(lead.id)}">${esc(lead.name)}</button>
              </div>
              <div class="priority-item-sub">${esc(cleanDecisionMakerShort(lead.decisionMaker))} · ${esc(lead.comuna)} · Índice ${esc(lead.score)}/100</div>
            </div>
            <div class="row-actions">
              ${renderPrimaryWaTextBtn(lead)}
              <button type="button" class="btn btn-xs btn-secondary" data-action="deck" data-id="${esc(lead.id)}">Presentación</button>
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
    if (tCount) tCount.textContent = `${unitTouches.length} ${unitTouches.length === 1 ? 'gestión registrada' : 'gestiones registradas'}`;

    const tWrap = document.getElementById('overview-recent-touches');
    if (tWrap) {
      if (!unitTouches.length) {
        tWrap.innerHTML = `<p class="view-desc">Aún no hay gestiones registradas. Usa WhatsApp, Correo o LinkedIn en cualquier prospecto para comenzar.</p>`;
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

  /* Tabla limpia de 5 columnas */
  function renderLeadsTable(leads) {
    const tbody = document.getElementById('leads-tbody');
    const empty = document.getElementById('leads-empty-state');
    const tableWrap = document.getElementById('leads-table-container');
    const countPill = document.getElementById('leads-results-count');
    if (!tbody) return;

    const list = filterAndSortLeads(leads);
    if (countPill) countPill.textContent = `${list.length} ${list.length === 1 ? 'resultado' : 'resultados'}`;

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
        const initials = getInitials(lead.name);
        const decisorShort = cleanDecisionMakerShort(lead.decisionMaker);
        const comunaShort = shortComuna(lead.comuna);
        const catShort = shortCategory(lead.category);
        const gapTitle = cleanFindingTitle(lead.findings?.[0]?.title || lead.weakness || 'Oportunidad detectada');
        const solutionShort = shortSolutionLabel(lead);
        const ratingShort = formatRatingShort(lead.googleRating);
        const score = Math.max(0, Math.min(100, Number(lead.score) || 0));
        const fu = followUpBadgeInfo(lead);
        const demoHref = safeDemoHref(lead.demoUrl);
        const mapsUrl = safeUrl(lead.googleMapsUrl);
        const liUrl = safeUrl(lead.linkedinSearchUrl);
        const demoPill = demoHref
          ? `<a class="icon-pill is-demo-live" href="${esc(demoHref)}" target="_blank" rel="noopener noreferrer" title="Abrir Demo Web en vivo" aria-label="Demo Web">${ICONS.demo}</a>`
          : lead.demoHtmlGenerated
            ? `<button type="button" class="icon-pill is-demo-live" data-action="open-demo" data-id="${esc(lead.id)}" title="Abrir Demo Web generada" aria-label="Demo Web">${ICONS.demo}</button>`
            : `<button type="button" class="icon-pill is-create-demo" data-action="gen-demo" data-id="${esc(lead.id)}" title="Crear Página Web Demo en 1 clic">+ Demo</button>`;

        return `
          <tr>
            <td data-label="Negocio y Decisor" class="col-negocio">
              <div class="lead-cell-main">
                <span class="lead-avatar" aria-hidden="true">${esc(initials)}</span>
                <div class="lead-cell-copy">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <button type="button" class="lead-name-btn" data-action="detail" data-id="${esc(lead.id)}">${esc(lead.name)}</button>
                    ${lead.badge === 'NUEVO HOY' ? '<span class="badge-new-today">NUEVO HOY</span>' : ''}
                  </div>
                  <span class="lead-sub">${esc(comunaShort)} · ${esc(catShort)}</span>
                  <span class="lead-sub" style="color:var(--text-muted)">${esc(decisorShort)}</span>
                </div>
              </div>
            </td>

            <td data-label="Diagnóstico y Solución" class="col-diagnostico">
              <div class="diag-stack">
                <span class="gap-pill" title="${esc(gapTitle)}">${esc(gapTitle)}</span>
                <span class="lead-finding" title="${esc(solutionShort)}">→ ${esc(solutionShort)}</span>
                <span class="lead-sub">${esc(lead.ticketLabel || 'A medida')}${ratingShort ? ` · ${esc(ratingShort)}` : ''}</span>
              </div>
            </td>

            <td data-label="Oportunidad y Etapa" class="col-oportunidad">
              <div class="opp-stack">
                <div class="score-bar">
                  <div class="score-bar-track"><div class="score-bar-fill" style="width:${score}%"></div></div>
                  <span class="score-bar-value">${score}/100</span>
                </div>
                <div class="opp-badges">
                  <span class="badge ${lead.priority === 'Alta' ? 'badge-high' : 'badge-media'}">${esc(lead.priority || 'Media')}</span>
                  <span class="${statusBadgeClass(lead.status)}">${esc(lead.status)}</span>
                </div>
                ${fu ? `<span class="lead-sub" style="color:${fu.kind === 'overdue' ? '#FCA5A5' : fu.kind === 'today' ? '#FCD34D' : 'var(--text-muted)'}">${esc(fu.label)}</span>` : ''}
              </div>
            </td>

            <td data-label="Contacto en 1 Clic" class="col-contacto">
              <div class="action-row">
                ${renderIconPillWa(lead)}
                ${lead.email ? `<button type="button" class="icon-pill is-mail" data-action="gmail" data-id="${esc(lead.id)}" title="Correo redactado (${esc(lead.email)})" aria-label="Correo">${ICONS.mail}</button>` : `<span class="icon-pill is-disabled" title="Sin correo" aria-hidden="true">${ICONS.mail}</span>`}
                ${liUrl ? `<button type="button" class="icon-pill is-linkedin" data-action="linkedin" data-id="${esc(lead.id)}" title="Copiar nota y abrir LinkedIn" aria-label="LinkedIn">${ICONS.linkedin}</button>` : `<span class="icon-pill is-disabled" title="Sin LinkedIn" aria-hidden="true">${ICONS.linkedin}</span>`}
                ${mapsUrl ? `<a class="icon-pill" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir en Mapa" aria-label="Mapa">${ICONS.map}</a>` : ''}
                ${demoPill}
              </div>
            </td>

            <td data-label="Propuesta" class="col-propuesta">
              <div class="diag-stack" style="align-items:flex-start;gap:6px">
                <button type="button" class="btn-deck" data-action="deck" data-id="${esc(lead.id)}">Presentación →</button>
                <button type="button" class="btn btn-xs btn-ghost" data-action="detail" data-id="${esc(lead.id)}">Ver ficha</button>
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
      { title: 'Pendientes de hoy', items: due.today, badgeClass: 'badge-media' },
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
                    <div class="priority-item-sub">${esc(lead.status)} · ${esc(cleanDecisionMakerShort(lead.decisionMaker))} · ${esc(lead.comuna)}${lead.nextFollowUpAt ? ` · Seg: ${esc(formatShortDate(lead.nextFollowUpAt))}` : ''}</div>
                  </div>
                  <div class="row-actions">
                    ${renderPrimaryWaTextBtn(lead)}
                    ${lead.email ? `<button type="button" class="btn btn-xs btn-ghost" data-action="gmail" data-id="${esc(lead.id)}">Correo</button>` : ''}
                    ${safeUrl(lead.linkedinSearchUrl) ? `<button type="button" class="btn btn-xs btn-ghost" data-action="linkedin" data-id="${esc(lead.id)}">LinkedIn</button>` : ''}
                    <button type="button" class="btn btn-xs btn-primary" data-action="deck" data-id="${esc(lead.id)}">Presentación</button>
                  </div>
                </div>
              `
                  )
                  .join('')
              : `<p class="view-desc">Sin prospectos en esta cola.</p>`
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

    board.innerHTML = PIPELINE_STAGES.map((stage, stageIdx) => {
      const items = leads.filter((l) => l.status === stage);
      const canAdvance = stageIdx < PIPELINE_STAGES.length - 2; // hasta Cerrado
      const nextStage = canAdvance ? PIPELINE_STAGES[stageIdx + 1] : '';
      return `
        <div class="kanban-col" data-stage="${esc(stage)}">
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
                        ${nextStage ? `<button type="button" class="btn btn-xs btn-ghost" data-action="advance-stage" data-id="${esc(lead.id)}" data-next="${esc(nextStage)}" title="Mover a ${esc(nextStage)}">Avanzar etapa →</button>` : ''}
                        <button type="button" class="btn btn-xs btn-secondary" data-action="deck" data-id="${esc(lead.id)}">Presentación</button>
                      </div>
                    </div>
                  </article>
                `
                    )
                    .join('')
                : `<p class="view-desc" style="font-size:12px">Sin prospectos</p>`
            }
          </div>
        </div>
      `;
    }).join('');
  }

  function renderPlaybook() {
    const content = document.getElementById('playbook-content');
    const heading = document.getElementById('playbook-heading');
    const desc = document.getElementById('playbook-desc');
    if (!content) return;

    const ds = appState.datasets[appState.unit];
    if (!ds) {
      content.innerHTML = `<p class="view-desc">Datos no cargados.</p>`;
      return;
    }

    if (appState.unit === 'studio') {
      if (heading) heading.textContent = 'Rutas y Guion Comercial';
      if (desc) desc.textContent = '7 rutas tácticas de visita en Santiago, guion consultivo de 30 minutos y respuesta a objeciones.';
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
          <div class="panel-header"><h2 class="panel-title">Guion de Visita y Conversación</h2><span class="panel-meta">${script.length} etapas</span></div>
          <div class="playbook-grid">
            ${script
              .map(
                (s) => `
              <article class="playbook-card">
                <h3 class="playbook-card-title">${esc(s.stage)}</h3>
                <p style="color:var(--text)">“${esc(s.say)}”</p>
                ${s.tip ? `<p><strong>Consejo:</strong> ${esc(s.tip)}</p>` : ''}
              </article>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h2 class="panel-title">Respuesta a Objeciones</h2><span class="panel-meta">${objections.length} respuestas</span></div>
          <div class="playbook-grid">
            ${objections
              .map(
                (o) => `
              <article class="playbook-card">
                <h3 class="playbook-card-title">“${esc(o.objection)}”</h3>
                <p style="color:var(--text)">${esc(o.response)}</p>
                ${o.tip ? `<p><strong>Consejo:</strong> ${esc(o.tip)}</p>` : ''}
              </article>
            `
              )
              .join('')}
          </div>
        </div>
      `;
      return;
    }

    const pb = ds.meta?.playbook || {};
    if (heading) heading.textContent = 'Estrategia B2B · White Dog Labs';
    if (desc) desc.textContent = 'Propuesta de valor, soluciones de inteligencia artificial, perfil ideal y respuesta a objeciones B2B.';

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
              <div class="panel-header"><h2 class="panel-title">Soluciones Principales de White Dog Labs</h2></div>
              <div class="playbook-grid">
                ${pb.solutions.map((s) => `<article class="playbook-card"><h3 class="playbook-card-title">${esc(s.name)}</h3><p>${esc(s.desc)}</p></article>`).join('')}
              </div>
            </div>`
          : ''
      }

      ${
        Array.isArray(pb.script) && pb.script.length
          ? `<div class="panel">
              <div class="panel-header"><h2 class="panel-title">Guion de Reunión Ejecutiva (30 min)</h2></div>
              <div class="playbook-grid">
                ${pb.script
                  .map(
                    (s) => `
                  <article class="playbook-card">
                    <h3 class="playbook-card-title">${esc(s.stage)}</h3>
                    <p style="color:var(--text)">“${esc(s.say)}”</p>
                    ${s.tip ? `<p><strong>Consejo:</strong> ${esc(s.tip)}</p>` : ''}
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
              <div class="panel-header"><h2 class="panel-title">Respuesta a Objeciones B2B</h2></div>
              <div class="playbook-grid">
                ${pb.objections
                  .map(
                    (o) => `
                  <article class="playbook-card">
                    <h3 class="playbook-card-title">“${esc(o.objection)}”</h3>
                    <p style="color:var(--text)">${esc(o.response)}</p>
                    ${o.tip ? `<p><strong>Consejo:</strong> ${esc(o.tip)}</p>` : ''}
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

    const unitLabel = appState.unit === 'labs' ? 'White Dog Labs · 6 diapositivas' : 'White Dog Studio · 6 diapositivas';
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
          <button type="button" class="btn btn-ghost btn-sm" data-action="detail" data-id="${esc(lead.id)}">Ver ficha</button>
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
        <span class="score-pill">${esc(lead.score ?? 0)}/100</span>
        <span class="${statusBadgeClass(lead.status)}">${esc(lead.status)}</span>
      `;
    }
    if (titleEl) titleEl.textContent = lead.name;
    if (subEl) subEl.textContent = `${shortCategory(lead.category)} · ${shortComuna(lead.comuna)} · ${cleanDecisionMakerShort(lead.decisionMaker)}`;

    const activeWaStage = appState.selectedWaStage[lead.id] || 'wa1';
    const currentTab = appState.detailScriptTab || 'wa1';
    const scripts = lead.scripts || {};
    const tabContent =
      currentTab === 'email'
        ? `Asunto: ${scripts.emailSubject || ''}\n\n${scripts.emailBody || ''}`
        : currentTab === 'linkedin'
          ? scripts.linkedinNote || ''
          : getWaMessage(lead, currentTab);

    const demoHref = safeDemoHref(lead.demoUrl);
    const localDemo = isLocalDemoUrl(lead.demoUrl);
    const publishedDemo = isPublishedDemoUrl(lead.demoUrl);
    const webUrl = safeUrl(lead.website);
    const igUrl = safeUrl(lead.instagramUrl);
    const mapsUrl = safeUrl(lead.googleMapsUrl);
    const liUrl = safeUrl(lead.linkedinSearchUrl);

    const demoBarHtml = publishedDemo
      ? `
        <div id="detail-demo-bar" class="detail-demo-bar">
          <span class="badge badge-new-today">Publicada en vivo</span>
          <a class="btn btn-sm btn-primary" href="${esc(demoHref)}" target="_blank" rel="noopener noreferrer">Abrir Demo Web ↗</a>
          <button type="button" class="btn btn-sm btn-secondary" data-action="copy-demo-wa" data-id="${esc(lead.id)}">Copiar link para WhatsApp</button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="dl-demo" data-id="${esc(lead.id)}">Descargar HTML</button>
          <button type="button" class="btn btn-sm btn-danger-outline" data-action="delete-demo" data-id="${esc(lead.id)}">Borrar Web</button>
        </div>
      `
      : localDemo && demoHref
        ? `
          <div id="detail-demo-bar" class="detail-demo-bar">
            <span class="badge badge-demo">Demo local lista</span>
            <a class="btn btn-sm btn-primary" href="${esc(demoHref)}" target="_blank" rel="noopener noreferrer">Abrir Demo Web ↗</a>
            <button type="button" class="btn btn-sm btn-emerald" data-action="publish-demo" data-id="${esc(lead.id)}">Publicar en demos.whitedogstudio.cl</button>
            <button type="button" class="btn btn-sm btn-ghost" data-action="dl-demo" data-id="${esc(lead.id)}">Descargar HTML</button>
            <button type="button" class="btn btn-sm btn-danger-outline" data-action="delete-demo" data-id="${esc(lead.id)}">Borrar Web</button>
          </div>
        `
        : lead.demoHtmlGenerated
          ? `
            <div id="detail-demo-bar" class="detail-demo-bar">
              <span class="badge badge-demo">Demo generada</span>
              <button type="button" class="btn btn-sm btn-primary" data-action="open-demo" data-id="${esc(lead.id)}">Abrir Demo Web ↗</button>
              <button type="button" class="btn btn-sm btn-ghost" data-action="dl-demo" data-id="${esc(lead.id)}">Descargar HTML</button>
              <button type="button" class="btn btn-sm btn-danger-outline" data-action="delete-demo" data-id="${esc(lead.id)}">Borrar Web</button>
            </div>
          `
          : demoHref
            ? `
              <div id="detail-demo-bar" class="detail-demo-bar">
                <span class="badge badge-demo">Demo en vivo</span>
                <a class="btn btn-sm btn-primary" href="${esc(demoHref)}" target="_blank" rel="noopener noreferrer">Abrir Demo Web ↗</a>
                <button type="button" class="btn btn-sm btn-ghost" data-action="copy-demo-wa" data-id="${esc(lead.id)}">Copiar link para WhatsApp</button>
                <button type="button" class="btn btn-sm btn-danger-outline" data-action="delete-demo" data-id="${esc(lead.id)}">Borrar Web</button>
              </div>
            `
            : lead.demoStatus === 'Eliminada'
              ? `
                <div id="detail-demo-bar" class="detail-demo-bar">
                  <span class="demo-deleted-pill">Demo eliminada · ${esc(formatShortDate(lead.demoDeletedAt))}</span>
                  <button type="button" class="btn btn-sm btn-emerald" data-action="gen-demo" data-id="${esc(lead.id)}">Volver a crear Demo</button>
                </div>
              `
              : `
                <div id="detail-demo-bar" class="detail-demo-bar">
                  <span class="lead-sub" style="margin:0">Este prospecto aún no tiene página web demo.</span>
                  <button type="button" class="btn btn-sm btn-emerald" data-action="gen-demo" data-id="${esc(lead.id)}">Crear Página Web Demo</button>
                </div>
              `;

    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="detail-card detail-card-span-2">
          <span class="detail-label">Contacto directo en 1 clic</span>
          <div class="outreach-bar">
            <select id="detail-wa-stage" class="select" style="width:auto;min-width:170px" aria-label="Etapa WhatsApp">
              ${Object.entries(STAGE_LABELS)
                .map(([k, lbl]) => `<option value="${k}" ${k === activeWaStage ? 'selected' : ''}>${esc(lbl)}</option>`)
                .join('')}
            </select>
            ${renderPrimaryWaTextBtn(lead)}
            ${lead.email ? `<button type="button" class="btn btn-sm btn-secondary" data-action="gmail" data-id="${esc(lead.id)}">Correo web</button>` : ''}
            ${lead.email ? `<button type="button" class="btn btn-sm btn-ghost" data-action="mailto" data-id="${esc(lead.id)}">App de correo</button>` : ''}
            ${liUrl ? `<button type="button" class="btn btn-sm btn-ghost" data-action="linkedin" data-id="${esc(lead.id)}">LinkedIn</button>` : ''}
            ${mapsUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer">Mapa ↗</a>` : ''}
            ${igUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(igUrl)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>` : ''}
            ${webUrl ? `<a class="btn btn-sm btn-ghost" href="${esc(webUrl)}" target="_blank" rel="noopener noreferrer">Sitio web ↗</a>` : ''}
          </div>
        </div>

        <div class="detail-card detail-card-span-2">
          <span class="detail-label">Página Web Demo</span>
          ${demoBarHtml}
        </div>

        <div class="detail-grid">
          <div class="detail-card">
            <span class="detail-label">Contacto y etapa</span>
            <div><strong>Teléfono:</strong> ${esc(cleanPhoneDisplay(lead.phone))} ${hasValidWhatsapp(lead) ? '<span class="badge badge-status-ok" style="margin-left:4px">WhatsApp listo</span>' : ''}</div>
            <div><strong>Correo:</strong> ${esc(lead.email || '—')}</div>
            <div><strong>Nota / Potencial:</strong> ${esc(formatRatingShort(lead.googleRating) || String(lead.googleRating || '—').replace(/~/g, ''))} · ${esc(String(lead.ticketLabel || '—').replace(/~/g, ''))}</div>
            <label class="field internal-only" style="margin-top:6px">
              <span class="field-label">Etapa del embudo</span>
              <select id="detail-status-select" class="select">
                ${PIPELINE_STAGES.map((s) => `<option value="${esc(s)}" ${s === lead.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="detail-card lead-internal-notes">
            <span class="detail-label">Seguimiento y notas internas</span>
            <div><strong>Última gestión:</strong> ${esc(formatDateTime(lead.lastTouchAt))}</div>
            <div><strong>Próximo seguimiento:</strong> ${esc(formatShortDate(lead.nextFollowUpAt))}</div>
            <label class="field" style="margin-top:6px">
              <span class="field-label">Notas privadas</span>
              <textarea id="detail-notes" class="textarea" rows="2" placeholder="Acuerdos, objeciones o fecha de reunión…">${esc(lead.notes || '')}</textarea>
            </label>
            <button type="button" class="btn btn-secondary btn-xs" id="detail-save-notes" style="align-self:flex-start">Guardar notas</button>
          </div>
        </div>

        <div class="detail-card">
          <span class="detail-label">3 hallazgos críticos</span>
          <div class="findings-list">
            ${(lead.findings || [])
              .map(
                (f) => `
              <div class="finding-card">
                <strong>${esc(cleanFindingTitle(f.title))}</strong>
                <span>${esc(f.detail)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="detail-card internal-only">
          <div class="panel-header">
            <span class="detail-label">Mensajes listos para enviar</span>
            <button type="button" class="btn btn-xs btn-ghost" id="detail-copy-script">Copiar mensaje</button>
          </div>
          <div class="script-tabs">
            ${[
              ['wa1', 'WhatsApp 1'],
              ['waDiag', 'Diagnóstico'],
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
        copyToClipboard(tabContent, 'Mensaje copiado al portapapeles.');
      });
    }

    if (footerEl) {
      footerEl.innerHTML = `
        ${lead.isCustom ? `<button type="button" class="btn btn-danger btn-sm internal-only" id="detail-delete-btn" style="margin-right:auto">Eliminar prospecto</button>` : ''}
        <button type="button" class="btn btn-secondary" data-action="deck-download" data-id="${esc(lead.id)}">Descargar presentación HTML</button>
        <button type="button" class="btn btn-primary" data-action="deck" data-id="${esc(lead.id)}">Abrir presentación →</button>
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

  function toggleClientMode(forceValue) {
    appState.clientMode = typeof forceValue === 'boolean' ? forceValue : !appState.clientMode;
    renderUnitChrome();
    showToast(
      appState.clientMode
        ? 'Modo Demo Cliente activado: notas internas ocultas.'
        : 'Modo interno restaurado.',
      'ok'
    );
  }

  function exportCsv() {
    if (appState.apiAvailable) {
      window.location.href = `/api/export.csv?unit=${encodeURIComponent(appState.unit)}`;
      showToast('Descargando planilla…', 'ok');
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
    a.download = `white-dog-${appState.unit}-prospectos.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Planilla CSV descargada.', 'ok');
  }

  /* --------------------------------------------------------------------------
     Buscador de Mercado en Vivo + Catálogo Verificado (#market-search-dialog)
     -------------------------------------------------------------------------- */
  const MS_QUERY_CHIPS = {
    studio: ['Restaurantes', 'Parrillas y Carnes', 'Cafeterías y Pastelerías', 'Sushi y Nikkei', 'Comida Italiana'],
    labs: ['Clínicas y Salud', 'Inmobiliarias', 'Automotriz', 'Estética y Wellness', 'Empresas B2B'],
  };

  function normKey(value) {
    return String(value ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function normDomain(raw) {
    try {
      const url = safeUrl(raw);
      if (!url) return '';
      return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      return '';
    }
  }

  function setMarketSearchMode(mode) {
    appState.msMode = mode === 'url' ? 'url' : 'market';
    document.querySelectorAll('[data-ms-mode]').forEach((tab) => {
      const active = tab.dataset.msMode === appState.msMode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    const mFields = document.getElementById('ms-market-fields');
    const uFields = document.getElementById('ms-url-fields');
    if (mFields) mFields.hidden = appState.msMode !== 'market';
    if (uFields) uFields.hidden = appState.msMode !== 'url';
  }

  function updateMsAddButton() {
    const btn = document.getElementById('ms-add-selected');
    if (!btn) return;
    const n = appState.msSelected.size;
    btn.textContent = `Agregar seleccionados a mi cartera (${n})`;
    btn.disabled = n === 0;
  }

  function renderMsResults(metaLabel = '') {
    const wrap = document.getElementById('ms-results-wrap');
    const list = document.getElementById('ms-results-list');
    const summary = document.getElementById('ms-results-summary');
    if (!wrap || !list) return;

    wrap.hidden = false;
    const results = appState.msResults;

    if (summary) {
      summary.textContent = results.length
        ? `${results.length} ${results.length === 1 ? 'nuevo prospecto encontrado' : 'nuevos prospectos encontrados'}${metaLabel ? ` · ${metaLabel}` : ''}`
        : 'Sin nuevos prospectos para esta búsqueda (ya están en tu cartera o prueba otro rubro/zona).';
    }

    if (!results.length) {
      list.innerHTML = `<p class="view-desc" style="padding:14px 4px">Intenta con otra comuna, palabra clave o audita una URL puntual.</p>`;
      updateMsAddButton();
      return;
    }

    list.innerHTML = results
      .map((item, idx) => {
        const checked = appState.msSelected.has(idx);
        const gap = cleanFindingTitle(item.findings?.[0]?.title || item.weakness || 'Oportunidad digital detectada');
        const mapLink = safeUrl(item.googleMapsUrl);
        const webLink = safeUrl(item.website);
        return `
          <label class="ms-result-card ${checked ? 'is-selected' : ''}" data-ms-card-idx="${idx}">
            <input type="checkbox" class="ms-result-check" data-ms-check-idx="${idx}" ${checked ? 'checked' : ''}>
            <div class="ms-result-info">
              <div class="ms-result-title-row">
                <span class="ms-result-name">${esc(item.name)}</span>
                <span class="badge-new-today">${esc(item.sourceTag || 'Catálogo verificado')}</span>
              </div>
              <div class="ms-result-meta">${esc(item.comuna || 'Chile')} · ${esc(item.category || '')}${item.address ? ` · ${esc(item.address)}` : ''}</div>
              <div class="ms-result-weakness">Brecha clave: ${esc(gap)}</div>
              <div class="row-actions" style="margin-top:4px">
                ${mapLink ? `<a href="${esc(mapLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-ghost">Mapa ↗</a>` : ''}
                ${webLink ? `<a href="${esc(webLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-ghost">Sitio web ↗</a>` : ''}
              </div>
            </div>
            <div class="ms-result-side">
              <span class="score-pill">${esc(item.score ?? 80)}/100</span>
              <span class="badge ${item.priority === 'Alta' ? 'badge-high' : 'badge-media'}">${esc(item.priority || 'Alta')}</span>
            </div>
          </label>
        `;
      })
      .join('');

    list.querySelectorAll('[data-ms-check-idx]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.msCheckIdx);
        if (e.target.checked) appState.msSelected.add(idx);
        else appState.msSelected.delete(idx);
        const card = list.querySelector(`[data-ms-card-idx="${idx}"]`);
        card?.classList.toggle('is-selected', e.target.checked);
        updateMsAddButton();
      });
    });

    updateMsAddButton();
  }

  function openMarketSearchDialog() {
    const dlg = document.getElementById('market-search-dialog');
    if (!dlg) return;

    const isLabs = appState.unit === 'labs';
    const sub = document.getElementById('ms-subtitle');
    if (sub) {
      sub.textContent = isLabs
        ? 'Detecta nuevas empresas B2B de alto valor en Chile, desduplica contra tu cartera y genera mensajes listos para contactar.'
        : 'Detecta nuevos restaurantes, cafés y pastelerías en Chile, desduplica contra tu cartera y genera mensajes listos para contactar.';
    }

    const chipsWrap = document.getElementById('ms-query-chips');
    if (chipsWrap) {
      chipsWrap.innerHTML = (MS_QUERY_CHIPS[appState.unit] || [])
        .map((label) => `<button type="button" class="ms-chip" data-ms-query="${esc(label)}">${esc(label)}</button>`)
        .join('');
    }

    setMarketSearchMode('market');
    appState.msResults = [];
    appState.msSelected = new Set();
    const loading = document.getElementById('ms-loading');
    const wrap = document.getElementById('ms-results-wrap');
    if (loading) loading.hidden = true;
    if (wrap) wrap.hidden = true;
    updateMsAddButton();

    if (!dlg.open) dlg.showModal();
  }

  function buildStaticMarketFallback({ unit, query, zone, url, count }) {
    const existing = [...getMergedLeads('studio'), ...getMergedLeads('labs')];
    const seenNames = new Set(existing.map((l) => normKey(l.name)));
    const seenDomains = new Set(existing.map((l) => normDomain(l.website)).filter(Boolean));

    if (url) {
      const normalized = safeUrl(url);
      const host = normDomain(normalized) || String(url).trim();
      const label = host.replace(/\.[a-z]{2,}(?:\.[a-z]{2,})?$/i, '').replace(/[-_.]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      const isLabs = unit === 'labs';
      const draft = {
        id: `scan-${Date.now()}`,
        unit,
        priority: 'Alta',
        score: 84,
        name: label || host,
        category: isLabs ? 'Empresa B2B' : 'Gastronomía',
        address: '',
        comuna: zone || 'Chile',
        decisionMaker: 'Gerencia / Dirección',
        phone: '',
        whatsappDigits: '',
        email: '',
        website: normalized || url,
        demoUrl: '',
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label || host)}`,
        instagramUrl: '',
        linkedinSearchUrl: `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(label || host)}`,
        googleRating: '',
        ticketLabel: isLabs ? '$900.000 - $1.800.000' : '$450.000 - $850.000',
        badge: 'NUEVO HOY',
        sourceTag: 'Auditoría web en vivo',
        findings: [
          { title: 'Revisión inicial del sitio web', detail: `Revisar tiempos de carga, propuesta comercial y llamado a la acción principal en ${host}.` },
          { title: 'Canal de respuesta directa', detail: 'Verificar acceso rápido a WhatsApp o agenda desde celular en menos de un toque.' },
          { title: 'Captura y seguimiento', detail: 'Activar flujo simple para convertir visitas en reuniones de 30 minutos.' },
        ],
        weakness: `Oportunidad de conversión inmediata en ${host}`,
        salesAngle: `Propuesta práctica de 3 mejoras aplicables a ${host}`,
        solution: isLabs ? 'Asistente IA 24/7 + Sistema de Reputación Google' : 'Motor de Ventas Gastronómico (4 pasos)',
        status: 'Por contactar',
      };
      draft.scripts = generateScriptsForNewLead(draft);
      return { results: [draft], metaLabel: 'Modo Vista Previa (URL puntual)' };
    }

    const qTokens = normKey(query).split(' ').filter((t) => t.length > 2);
    const zNorm = normKey(zone);
    const pool = (appState.marketPool[unit] || []).filter((item) => {
      if (seenNames.has(normKey(item.name))) return false;
      const dom = normDomain(item.website);
      if (dom && seenDomains.has(dom)) return false;
      return true;
    });

    const scored = pool.map((item) => {
      let match = 0;
      const hay = normKey(`${item.name} ${item.category} ${item.weakness} ${item.solution}`);
      const zHay = normKey(`${item.comuna} ${item.region || ''} ${item.address || ''}`);
      qTokens.forEach((t) => { if (hay.includes(t)) match += 2; });
      if (zNorm && zHay.includes(zNorm)) match += 3;
      return { item, match };
    });

    scored.sort((a, b) => b.match - a.match || (b.item.score || 0) - (a.item.score || 0));
    const chosen = scored.slice(0, count).map(({ item }) => ({
      ...item,
      badge: 'NUEVO HOY',
      sourceTag: item.sourceTag || 'Catálogo verificado',
    }));

    return { results: chosen, metaLabel: `${chosen.length} del catálogo verificado` };
  }

  async function handleMarketSearchSubmit(e) {
    e.preventDefault();
    const loading = document.getElementById('ms-loading');
    const wrap = document.getElementById('ms-results-wrap');
    const submitBtn = document.getElementById('ms-submit-btn');

    const isUrlMode = appState.msMode === 'url';
    const url = isUrlMode ? String(document.getElementById('ms-url')?.value || '').trim() : '';
    const query = !isUrlMode ? String(document.getElementById('ms-query')?.value || '').trim() : '';
    const zone = !isUrlMode ? String(document.getElementById('ms-zone')?.value || '').trim() : '';
    const count = Number(document.getElementById('ms-count')?.value || 5);

    if (isUrlMode && !url) {
      showToast('Ingresa una URL para auditar.', 'warn');
      return;
    }

    if (loading) loading.hidden = false;
    if (wrap) wrap.hidden = true;
    if (submitBtn) submitBtn.disabled = true;

    let results = [];
    let metaLabel = '';

    try {
      if (appState.apiAvailable) {
        const res = await fetch('/api/market-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ unit: appState.unit, query, zone, url, count }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        results = Array.isArray(data.results) ? data.results : [];
        if (data.mode === 'url') {
          metaLabel = 'Auditoría web en vivo';
        } else {
          const parts = [];
          if (data.liveCount) parts.push(`${data.liveCount} en vivo`);
          if (data.poolCount) parts.push(`${data.poolCount} catálogo verificado`);
          metaLabel = parts.join(' · ');
        }
      } else {
        throw new Error('static-mode');
      }
    } catch {
      const fb = buildStaticMarketFallback({ unit: appState.unit, query, zone, url, count });
      results = fb.results;
      metaLabel = fb.metaLabel;
    } finally {
      if (loading) loading.hidden = true;
      if (submitBtn) submitBtn.disabled = false;
    }

    appState.msResults = results;
    appState.msSelected = new Set(results.map((_, i) => i));
    renderMsResults(metaLabel);
  }

  async function addSelectedMarketResults() {
    const selected = appState.msResults.filter((_, idx) => appState.msSelected.has(idx));
    if (!selected.length) return;

    const autoDemo = Boolean(document.getElementById('ms-auto-demo')?.checked);
    const btn = document.getElementById('ms-add-selected');
    if (btn) btn.disabled = true;

    const createdList = [];
    for (const item of selected) {
      const scripts = item.scripts && item.scripts.wa1 ? { ...item.scripts } : generateScriptsForNewLead({ ...item, unit: appState.unit });
      if (!scripts.linkedinNote && scripts.linkedin) scripts.linkedinNote = scripts.linkedin;
      const draft = {
        ...item,
        unit: appState.unit,
        badge: 'NUEVO HOY',
        status: 'Por contactar',
        isCustom: true,
        autoGenerateDemo: autoDemo,
        scripts,
      };
      delete draft.id;

      let created = { ...draft, id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
      if (appState.apiAvailable) {
        try {
          const res = await fetch('/api/leads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(draft),
          });
          if (res.ok) {
            const payload = await res.json();
            if (payload?.lead) created = { ...created, ...payload.lead, badge: 'NUEVO HOY', isCustom: true };
          }
        } catch {
          // Conserva en local
        }
      } else if (autoDemo && window.WDSDemoGen) {
        created.demoHtmlGenerated = true;
        created.demoSlug = window.WDSDemoGen.slugifyDemo(created.name);
      }
      createdList.push(created);
    }

    appState.customLeads = [...createdList, ...appState.customLeads];
    saveLocalOverlay();
    document.getElementById('market-search-dialog')?.close();
    renderAll();
    switchView('view-leads');
    const suffix = autoDemo ? ' con sus páginas web demo listas.' : '.';
    showToast(`${createdList.length} ${createdList.length === 1 ? 'nuevo prospecto agregado' : 'nuevos prospectos agregados'}${suffix}`, 'ok');
  }

  /* --------------------------------------------------------------------------
     Eventos globales y fallback Safari <dialog closedby="any">
     -------------------------------------------------------------------------- */
  function bindEvents() {
    document.querySelectorAll('[data-unit-switch]').forEach((btn) => {
      btn.addEventListener('click', () => switchUnit(btn.dataset.unitSwitch));
    });
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.gotoView));
    });

    // Abrir buscador de mercado en vivo
    document.querySelectorAll('#btn-market-search, [data-open-market-search]').forEach((btn) => {
      btn.addEventListener('click', openMarketSearchDialog);
    });
    document.querySelectorAll('[data-ms-mode]').forEach((tab) => {
      tab.addEventListener('click', () => setMarketSearchMode(tab.dataset.msMode));
    });
    document.getElementById('market-search-dialog')?.addEventListener('click', (e) => {
      const qChip = e.target.closest('[data-ms-query]');
      if (qChip) {
        const input = document.getElementById('ms-query');
        if (input) input.value = qChip.dataset.msQuery;
        return;
      }
      const zChip = e.target.closest('[data-ms-zone]');
      if (zChip) {
        const input = document.getElementById('ms-zone');
        if (input) input.value = zChip.dataset.msZone;
      }
    });
    document.getElementById('market-search-form')?.addEventListener('submit', handleMarketSearchSubmit);
    document.getElementById('ms-select-all')?.addEventListener('click', () => {
      appState.msSelected = new Set(appState.msResults.map((_, i) => i));
      renderMsResults();
    });
    document.getElementById('ms-select-none')?.addEventListener('click', () => {
      appState.msSelected = new Set();
      renderMsResults();
    });
    document.getElementById('ms-add-selected')?.addEventListener('click', addSelectedMarketResults);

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

    document.getElementById('btn-client-mode')?.addEventListener('click', () => toggleClientMode());
    document.getElementById('btn-exit-client-mode')?.addEventListener('click', () => toggleClientMode(false));
    document.getElementById('btn-sync-excel')?.addEventListener('click', handleSyncExcel);
    document.getElementById('btn-export-csv')?.addEventListener('click', exportCsv);
    document.getElementById('btn-new-lead')?.addEventListener('click', () => {
      document.getElementById('new-lead-form')?.reset();
      const unitSelect = document.getElementById('new-lead-unit');
      if (unitSelect) unitSelect.value = appState.unit;
      document.getElementById('new-lead-dialog')?.showModal();
    });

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

    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => document.getElementById(btn.dataset.closeDialog)?.close());
    });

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
      else if (action === 'advance-stage') {
        const next = btn.dataset.next;
        if (next) {
          patchLead(id, { status: next });
          showToast(`Avanzado a "${next}".`, 'ok');
        }
      } else if (action === 'gen-demo') {
        handleGenerateDemo(id);
      } else if (action === 'publish-demo') {
        handlePublishDemo(id, btn);
      } else if (action === 'delete-demo') {
        handleDeleteDemo(id, btn);
      } else if (action === 'open-demo') {
        const lead = findLeadById(id);
        if (lead) openGeneratedDemo(lead);
      } else if (action === 'dl-demo') {
        const lead = findLeadById(id);
        if (lead) downloadGeneratedDemo(lead);
      } else if (action === 'copy-demo-wa') {
        const lead = findLeadById(id);
        if (lead?.demoUrl) {
          copyToClipboard(
            `Hola ${cleanDecisionMakerShort(lead.decisionMaker)}, preparamos esta propuesta web demo para ${lead.name}: ${lead.demoUrl}`,
            'Enlace demo copiado para WhatsApp.'
          );
        }
      } else if (action === 'deck') {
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
      showToast(`Prospecto movido a "${sel.value}".`, 'ok');
    });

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
        badge: 'Prospecto agregado en plataforma',
        findings: [
          { title: 'Oportunidad principal detectada', detail: weakness || 'Fuga de consultas o reservas por fricción en el primer contacto.' },
          { title: 'Velocidad de respuesta', detail: 'Potencial inmediato de mejorar conversión respondiendo en menos de 2 minutos.' },
          { title: 'Solución propuesta', detail: solution || (unit === 'labs' ? 'Asistente IA 24/7 + Reputación Google' : 'Motor de Ventas Gastronómico 4 pasos') },
        ],
        weakness,
        salesAngle: weakness,
        solution,
        notes: String(fd.get('notes') || '').trim(),
        status: 'Por contactar',
        isCustom: true,
        autoGenerateDemo: true,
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
          // Conserva prospecto local
        }
      } else if (window.WDSDemoGen) {
        created.demoHtmlGenerated = true;
        created.demoSlug = window.WDSDemoGen.slugifyDemo(created.name);
      }

      appState.customLeads.unshift(created);
      saveLocalOverlay();
      document.getElementById('new-lead-dialog')?.close();

      if (appState.unit !== unit) appState.unit = unit;
      renderAll();
      switchView('view-leads');
      showToast(`"${created.name}" creado con mensajes y presentación.`, 'ok');
    });
  }

  async function init() {
    bindEvents();
    await loadInitialState();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
