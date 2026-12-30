(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined') {
    root.WDSDemoGen = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ASSETS_BASE = 'https://demos.whitedogstudio.cl/assets/';
  const WDS_WA = '56982226253';
  const WDS_EMAIL = 'contacto@whitedogstudio.cl';

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugifyDemo(name) {
    const raw = String(name || 'prospecto')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return raw || 'prospecto-demo';
  }

  function pickDemoTheme(lead) {
    const unit = lead?.unit === 'labs' ? 'labs' : 'studio';
    if (unit === 'labs') {
      return {
        id: 'labs-tech',
        unit: 'labs',
        label: 'Tecnología & IA Empresarial',
        bg: '#070B14',
        surface: '#0E1525',
        card: '#131C31',
        text: '#F3F7FF',
        muted: '#9AA8C2',
        accent: '#06B6D4',
        accent2: '#3B82F6',
        accentContrast: '#04121C',
        border: 'rgba(148, 163, 184, 0.16)',
        heroImg: '',
        dishImg: '',
        isLight: false
      };
    }

    const hay = String([lead?.category, lead?.name, lead?.salesAngle, lead?.weakness].join(' '))
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (/parrilla|asado|carne|brasa|steak|chilena|picada|churrasco/.test(hay)) {
      return {
        id: 'parrilla',
        unit: 'studio',
        label: 'Fuego, Brasa & Cocina Chilena',
        bg: '#120D0A',
        surface: '#1A130F',
        card: '#231913',
        text: '#FAF5EF',
        muted: '#C2B1A0',
        accent: '#EA580C',
        accent2: '#F59E0B',
        accentContrast: '#FFFFFF',
        border: 'rgba(245, 158, 11, 0.2)',
        heroImg: ASSETS_BASE + 'el-mundo-de-la-parrilla-hero.jpg',
        dishImg: ASSETS_BASE + 'el-mundo-de-la-parrilla-dish.jpg',
        isLight: false
      };
    }

    if (/sushi|nikkei|ramen|asiatic|japon|corean|wok|izakaya|baos/.test(hay)) {
      const useHansoban = /ramen|corean|wok|baos|k-food/.test(hay);
      return {
        id: 'nikkei',
        unit: 'studio',
        label: 'Cocina Asiática & Nikkei',
        bg: '#090C12',
        surface: '#101520',
        card: '#161D2B',
        text: '#F5F7FB',
        muted: '#A0AEC4',
        accent: '#E11D48',
        accent2: '#FB7185',
        accentContrast: '#FFFFFF',
        border: 'rgba(225, 29, 72, 0.24)',
        heroImg: ASSETS_BASE + (useHansoban ? 'hansoban-hero.jpg' : 'ama-nikkei-hero.jpg'),
        dishImg: ASSETS_BASE + (useHansoban ? 'hansoban-dish.jpg' : 'ama-nikkei-dish.jpg'),
        isLight: false
      };
    }

    if (/cafe|cafeter|pastel|panader|brun|torta|dulce|kiosko|helad/.test(hay)) {
      return {
        id: 'cafe',
        unit: 'studio',
        label: 'Cafetería & Pastelería Artesanal',
        bg: '#F7F3EE',
        surface: '#EFE8DF',
        card: '#FFFFFF',
        text: '#231812',
        muted: '#6E5A4C',
        accent: '#7C4A2D',
        accent2: '#B45309',
        accentContrast: '#FFFFFF',
        border: 'rgba(124, 74, 45, 0.18)',
        heroImg: ASSETS_BASE + 'domestico-cafe-hero.jpg',
        dishImg: ASSETS_BASE + 'domestico-cafe-dish.jpg',
        isLight: true
      };
    }

    if (/marisc|peruan|ceviche|pescad|ostra|marina|costa|restomar/.test(hay)) {
      const useOstras = /ostra|calbuco|marisc/.test(hay);
      return {
        id: 'marina',
        unit: 'studio',
        label: 'Cocina Marina & Sabores del Sur',
        bg: '#0D1520',
        surface: '#131F30',
        card: '#1A2940',
        text: '#F4F7FC',
        muted: '#A7B8CE',
        accent: '#D4A359',
        accent2: '#E5BC7A',
        accentContrast: '#0D1520',
        border: 'rgba(212, 163, 89, 0.25)',
        heroImg: ASSETS_BASE + (useOstras ? 'ostras-calbuco-hero.jpg' : 'winnipeg-restomar-hero.jpg'),
        dishImg: ASSETS_BASE + (useOstras ? 'ostras-calbuco-dish.jpg' : 'winnipeg-restomar-dish.jpg'),
        isLight: false
      };
    }

    if (/bar|taquer|mexic|taco|cocktail|coctel|pub|burger|hamburg|casual|fusion|lobby/.test(hay)) {
      const useTaqueria = /taquer|mexic|taco/.test(hay);
      return {
        id: 'casual',
        unit: 'studio',
        label: 'Bar, Ambiente & Cocina Casual',
        bg: '#111318',
        surface: '#181C24',
        card: '#202531',
        text: '#F5F7FA',
        muted: '#A8B1C2',
        accent: '#F97316',
        accent2: '#FB923C',
        accentContrast: '#111318',
        border: 'rgba(249, 115, 22, 0.26)',
        heroImg: ASSETS_BASE + (useTaqueria ? 'cabron-taqueria-hero.jpg' : 'guksi-hero.jpg'),
        dishImg: ASSETS_BASE + (useTaqueria ? 'cabron-taqueria-dish.jpg' : 'guksi-dish.jpg'),
        isLight: false
      };
    }

    // Editorial / Cocina de Autor / Bistró / Italiana / Restaurante general
    const useWarmLight = /bistro|italian|trattoria|pasta|autor/.test(hay);
    if (useWarmLight) {
      return {
        id: 'editorial-light',
        unit: 'studio',
        label: 'Cocina de Autor & Experiencia Editorial',
        bg: '#FAF6F0',
        surface: '#F1EAE0',
        card: '#FFFFFF',
        text: '#1F1814',
        muted: '#6C5E53',
        accent: '#C2410C',
        accent2: '#D97706',
        accentContrast: '#FFFFFF',
        border: 'rgba(194, 65, 12, 0.18)',
        heroImg: ASSETS_BASE + 'mili-mili-hero.jpg',
        dishImg: ASSETS_BASE + 'mili-mili-dish.jpg',
        isLight: true
      };
    }

    return {
      id: 'editorial-dark',
      unit: 'studio',
      label: 'Gastronomía & Experiencia de Mesa',
      bg: '#161210',
      surface: '#1F1916',
      card: '#29211D',
      text: '#FBF7F2',
      muted: '#C1B5A9',
      accent: '#D97706',
      accent2: '#F59E0B',
      accentContrast: '#161210',
      border: 'rgba(217, 119, 6, 0.25)',
      heroImg: ASSETS_BASE + 'hijo-del-sol-hero.jpg',
      dishImg: ASSETS_BASE + 'hijo-del-sol-dish.jpg',
      isLight: false
    };
  }

  function normalizeFindings(lead, unit) {
    const raw = Array.isArray(lead?.findings) ? lead.findings : [];
    const out = raw
      .filter((f) => f && (f.title || f.detail))
      .slice(0, 3)
      .map((f) => ({
        title: String(f.title || 'Oportunidad detectada').trim(),
        detail: String(f.detail || '').trim()
      }));

    while (out.length < 3) {
      if (unit === 'labs') {
        out.push({
          title: out.length === 0 ? 'Captación fuera de horario' : out.length === 1 ? 'Seguimiento manual lento' : 'Potencial en reseñas Google',
          detail: out.length === 0
            ? 'Consultas que llegan de noche o fin de semana esperan respuesta hasta el día hábil siguiente.'
            : out.length === 1
              ? 'Sin calificación y agenda automática, parte importante de los interesados se enfría.'
              : 'Una mayor cantidad de reseñas verificadas fortalece la confianza antes de cotizar.'
        });
      } else {
        out.push({
          title: out.length === 0 ? 'Reservas directas por potenciar' : out.length === 1 ? 'Carta visual pensada para celular' : 'Reputación y mapa local',
          detail: out.length === 0
            ? 'Convertir visitas desde Google e Instagram en reservas confirmadas con menos pasos.'
            : out.length === 1
              ? 'Destacar los platos estrella y facilitar el contacto directo por WhatsApp.'
              : 'Sumar reseñas recientes ayuda a elegir tu local frente a otras opciones de la zona.'
        });
      }
    }
    return out;
  }

  function buildLabsDemoHtml(lead, theme) {
    const name = String(lead?.name || 'Empresa B2B').trim();
    const category = String(lead?.category || 'Servicios B2B').trim();
    const comuna = String(lead?.comuna || 'Chile').trim();
    const address = String(lead?.address || `${comuna}, Chile`).trim();
    const solution = String(lead?.solution || 'Asistente IA 24/7 + Sistema de Reputación Google').trim();
    const mapsUrl = lead?.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ' ' + comuna)}`;
    const waText = encodeURIComponent(`Hola Jason, revisé la propuesta demo interactiva para ${name} y me gustaría agendar una reunión de 30 minutos para evaluar la implementación.`);
    const waLink = `https://wa.me/${WDS_WA}?text=${waText}`;
    const findings = normalizeFindings(lead, 'labs');
    const leadWaDigits = String(lead?.whatsappDigits || '').replace(/\D+/g, '');
    const clientWaLink = leadWaDigits.length >= 11
      ? `https://wa.me/${leadWaDigits}`
      : waLink;

    const q1 = `¿Cómo agendar una evaluación en ${name}?`;
    const q2 = `¿Cuál es el horario de atención y ubicación?`;
    const q3 = `¿Atienden consultas urgentes o cotizaciones?`;

    const r1 = `¡Hola! Soy el asistente IA de ${name}. Puedo ayudarte a agendar en menos de 1 minuto: indícame tu nombre, el servicio de ${category.toLowerCase()} que necesitas y tu horario preferido. Nuestro equipo confirmará tu cupo de inmediato.`;
    const r2 = `Estamos en ${address}. Respondemos consultas y pre-agendamos automáticamente las 24 horas, los 7 días de la semana, para que ninguna solicitud quede esperando.`;
    const r3 = `Sí. Califico tu solicitud al instante según prioridad y derivo los datos listos a un ejecutivo de ${name} para contacto prioritario. ¿Te gustaría dejar tu número para que te escribamos por WhatsApp?`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>${esc(name)} — Propuesta Demo Interactiva | White Dog Labs</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: ${theme.bg};
      --surface: ${theme.surface};
      --card: ${theme.card};
      --text: ${theme.text};
      --muted: ${theme.muted};
      --accent: ${theme.accent};
      --accent2: ${theme.accent2};
      --border: ${theme.border};
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      background:
        radial-gradient(900px 440px at 80% -10%, rgba(6, 182, 212, 0.2), transparent 65%),
        radial-gradient(640px 320px at 10% 10%, rgba(59, 130, 246, 0.14), transparent 65%),
        linear-gradient(rgba(148,163,184,0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(148,163,184,0.03) 1px, transparent 1px),
        var(--bg);
      background-size: auto, auto, 42px 42px, 42px 42px, auto;
      color: var(--text);
      line-height: 1.55;
      overflow-x: clip;
    }
    a { color: inherit; text-decoration: none; }
    .demo-banner {
      background: rgba(6, 182, 212, 0.12);
      border-bottom: 1px solid rgba(6, 182, 212, 0.28);
      padding: 8px 18px;
      text-align: center;
      font-size: 12px;
      color: #67E8F9;
      letter-spacing: 0.02em;
    }
    .nav {
      position: sticky;
      top: 0;
      z-index: 40;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px clamp(18px, 5vw, 64px);
      background: rgba(7, 11, 20, 0.84);
      backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
    }
    .nav-brand {
      display: flex;
      flex-direction: column;
      line-height: 1.1;
    }
    .nav-brand strong { font-size: 15px; letter-spacing: -0.01em; }
    .nav-brand span { font-size: 11px; color: var(--accent); font-weight: 600; }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 18px;
      font-size: 13px;
      color: var(--muted);
    }
    .nav-links a:hover { color: var(--text); }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 18px;
      border-radius: 10px;
      border: 1px solid transparent;
      font-size: 13.5px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 180ms ease, filter 180ms ease, box-shadow 180ms ease;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-primary {
      background: linear-gradient(135deg, var(--accent), var(--accent2));
      color: #04121C;
      box-shadow: 0 8px 28px rgba(6, 182, 212, 0.28);
    }
    .btn-ghost {
      background: rgba(255,255,255,0.04);
      border-color: var(--border);
      color: var(--text);
    }
    .wrap {
      max-width: 1160px;
      margin: 0 auto;
      padding: 0 clamp(18px, 5vw, 36px);
    }
    .hero {
      padding: 68px 0 54px;
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 36px;
      align-items: center;
    }
    .kicker {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(6, 182, 212, 0.12);
      border: 1px solid rgba(6, 182, 212, 0.34);
      color: #67E8F9;
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 16px;
    }
    h1 {
      margin: 0 0 14px;
      font-size: clamp(30px, 4.5vw, 50px);
      line-height: 1.08;
      letter-spacing: -0.03em;
    }
    .hero-p {
      margin: 0 0 26px;
      color: var(--muted);
      font-size: 16px;
      max-width: 560px;
    }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 12px; }
    .chat-card {
      background: var(--surface);
      border: 1px solid rgba(6, 182, 212, 0.3);
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 24px 64px rgba(0,0,0,0.45);
    }
    .chat-head {
      padding: 14px 18px;
      background: #0A101D;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .chat-head strong { font-size: 13.5px; display: block; }
    .chat-head small { font-size: 11.5px; color: #34D399; }
    .chat-body {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-height: 220px;
    }
    .msg {
      padding: 10px 13px;
      border-radius: 12px;
      font-size: 13px;
      max-width: 92%;
    }
    .msg-bot {
      background: var(--card);
      border: 1px solid var(--border);
      align-self: flex-start;
    }
    .msg-user {
      background: rgba(6, 182, 212, 0.16);
      border: 1px solid rgba(6, 182, 212, 0.35);
      align-self: flex-end;
      color: #CFFAFE;
    }
    .chat-quick {
      padding: 12px 16px 16px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .chat-q-btn {
      width: 100%;
      text-align: left;
      padding: 9px 12px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: rgba(255,255,255,0.03);
      color: var(--text);
      font-size: 12.5px;
      cursor: pointer;
      transition: background 150ms ease, border-color 150ms ease;
    }
    .chat-q-btn:hover {
      background: rgba(6, 182, 212, 0.14);
      border-color: rgba(6, 182, 212, 0.42);
    }
    section { padding: 48px 0; }
    .sec-title {
      margin: 0 0 8px;
      font-size: clamp(22px, 3vw, 32px);
      letter-spacing: -0.02em;
    }
    .sec-sub { margin: 0 0 26px; color: var(--muted); font-size: 14.5px; max-width: 680px; }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-top: 2px solid var(--accent);
      border-radius: 14px;
      padding: 20px;
    }
    .card-num {
      font-family: ui-monospace, monospace;
      font-size: 11px;
      font-weight: 800;
      color: var(--accent);
      letter-spacing: 0.1em;
    }
    .card h3 { margin: 8px 0 6px; font-size: 16px; }
    .card p { margin: 0; color: var(--muted); font-size: 13.5px; }
    .split {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
    }
    .rep-box, .form-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 24px;
    }
    .stars { color: #F59E0B; font-size: 20px; letter-spacing: 2px; margin-bottom: 8px; }
    .field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
    .field label { font-size: 12px; color: var(--muted); font-weight: 600; }
    .field input, .field textarea {
      width: 100%;
      padding: 10px 12px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: #0A101D;
      color: var(--text);
      font: inherit;
      font-size: 13.5px;
    }
    .cta-box {
      margin: 24px 0 56px;
      padding: 36px 28px;
      border-radius: 20px;
      background: linear-gradient(135deg, rgba(6,182,212,0.16), rgba(59,130,246,0.12));
      border: 1px solid rgba(6, 182, 212, 0.34);
      text-align: center;
    }
    .cta-box h2 { margin: 0 0 10px; font-size: clamp(22px, 3vw, 30px); }
    .cta-box p { margin: 0 auto 22px; max-width: 580px; color: var(--muted); font-size: 14.5px; }
    .float-wa {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 50;
      padding: 12px 18px;
      border-radius: 999px;
      background: #10B981;
      color: #052E16;
      font-weight: 800;
      font-size: 13px;
      box-shadow: 0 12px 30px rgba(16, 185, 129, 0.35);
    }
    footer {
      border-top: 1px solid var(--border);
      padding: 20px 0 34px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }
    .reveal { opacity: 0; transform: translateY(16px); transition: opacity 520ms ease, transform 520ms ease; }
    .reveal.is-visible { opacity: 1; transform: translateY(0); }
    @media (max-width: 860px) {
      .hero, .grid-3, .split { grid-template-columns: 1fr; }
      .nav-links { display: none; }
    }
  </style>
</head>
<body>
  <div class="demo-banner">Propuesta Demo Interactiva · Preparada por White Dog Labs para <strong>${esc(name)}</strong></div>

  <nav class="nav">
    <a class="nav-brand" href="#inicio">
      <strong>${esc(name)}</strong>
      <span>${esc(category)} · ${esc(comuna)}</span>
    </a>
    <div class="nav-links">
      <a href="#hallazgos">Oportunidades</a>
      <a href="#reputacion">Reputación Google</a>
      <a href="#contacto">Cotizar</a>
    </div>
    <a class="btn btn-primary" href="${waLink}" target="_blank" rel="noopener noreferrer">Agendar 30 min</a>
  </nav>

  <main class="wrap" id="inicio">
    <section class="hero">
      <div class="reveal is-visible">
        <span class="kicker">Asistente IA 24/7 + Automatización Comercial</span>
        <h1>Más pacientes y cotizaciones confirmadas para ${esc(name)}</h1>
        <p class="hero-p">Implementamos sistemas propios pensados para <strong>${esc(category)}</strong> en ${esc(comuna)}: respuesta instantánea por WhatsApp y web, calificación automática, agenda y seguimiento sin depender de atención manual.</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="${waLink}" target="_blank" rel="noopener noreferrer">Agendar reunión de 30 minutos →</a>
          <a class="btn btn-ghost" href="#contacto">Probar solicitud</a>
        </div>
      </div>

      <aside class="chat-card reveal is-visible" aria-label="Simulador de Asistente IA 24/7">
        <div class="chat-head">
          <div>
            <strong>Asistente IA · ${esc(name)}</strong>
            <small>● En línea · Respuesta promedio 3 s</small>
          </div>
          <span style="font-size:11px;color:var(--muted);">Simulador</span>
        </div>
        <div class="chat-body" id="chat-log">
          <div class="msg msg-bot">¡Hola! Soy el asistente virtual de <strong>${esc(name)}</strong>. Selecciona una pregunta rápida para probar cómo respondemos 24/7:</div>
        </div>
        <div class="chat-quick">
          <button type="button" class="chat-q-btn" data-q="${esc(q1)}" data-a="${esc(r1)}">${esc(q1)}</button>
          <button type="button" class="chat-q-btn" data-q="${esc(q2)}" data-a="${esc(r2)}">${esc(q2)}</button>
          <button type="button" class="chat-q-btn" data-q="${esc(q3)}" data-a="${esc(r3)}">${esc(q3)}</button>
        </div>
      </aside>
    </section>

    <section id="hallazgos" class="reveal">
      <h2 class="sec-title">3 oportunidades detectadas en ${esc(name)}</h2>
      <p class="sec-sub">Solución recomendada: <strong>${esc(solution)}</strong>.</p>
      <div class="grid-3">
        ${findings.map((f, i) => `
          <article class="card">
            <span class="card-num">0${i + 1}</span>
            <h3>${esc(f.title)}</h3>
            <p>${esc(f.detail)}</p>
          </article>
        `).join('')}
      </div>
    </section>

    <section id="reputacion" class="reveal">
      <div class="split">
        <div class="rep-box">
          <div class="stars">★★★★★</div>
          <h3 style="margin:0 0 8px;font-size:20px;">Sistema de Reputación en Google</h3>
          <p style="margin:0 0 14px;color:var(--muted);font-size:14px;">Automatizamos la solicitud de reseñas con clientes satisfechos y filtramos alertas internas antes de que afecten la nota pública de <strong>${esc(name)}</strong> en ${esc(comuna)}.</p>
          <p style="margin:0 0 16px;font-size:13px;color:var(--text);"><strong>Ubicación:</strong> ${esc(address)}</p>
          <a class="btn btn-ghost" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer">Ver ubicación en Google Maps →</a>
        </div>

        <div class="form-box" id="contacto">
          <h3 style="margin:0 0 6px;font-size:20px;">Solicitar cotización o demo</h3>
          <p style="margin:0 0 16px;color:var(--muted);font-size:13px;">Este formulario abre WhatsApp con la solicitud prellenada lista para enviar.</p>
          <form id="demo-quote-form">
            <div class="field">
              <label for="qf-name">Tu nombre</label>
              <input id="qf-name" type="text" required placeholder="Ej: Camila Rojas">
            </div>
            <div class="field">
              <label for="qf-msg">¿Qué necesitas cotizar o agendar?</label>
              <textarea id="qf-msg" rows="2" placeholder="Ej: Evaluación y disponibilidad esta semana"></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Enviar por WhatsApp</button>
          </form>
        </div>
      </div>
    </section>

    <section class="cta-box reveal">
      <h2>¿Revisamos esta arquitectura en una reunión de 30 minutos?</h2>
      <p>Te mostramos el flujo exacto funcionando para ${esc(name)}, tiempos de implementación y proyección de recuperación de consultas.</p>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
        <a class="btn btn-primary" href="${waLink}" target="_blank" rel="noopener noreferrer">Agendar reunión de 30 minutos</a>
        <a class="btn btn-ghost" href="mailto:${WDS_EMAIL}?subject=${encodeURIComponent('Reunión 30 min — Demo ' + name)}">Escribir a ${WDS_EMAIL}</a>
      </div>
    </section>
  </main>

  <footer>
    Propuesta Demo Interactiva preparada por <strong>White Dog Labs</strong> · labs.whitedogstudio.cl · +56 9 8222 6253
  </footer>

  <a class="float-wa" href="${clientWaLink}" target="_blank" rel="noopener noreferrer">WhatsApp</a>

  <script>
    (function () {
      const log = document.getElementById('chat-log');
      document.querySelectorAll('.chat-q-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const u = document.createElement('div');
          u.className = 'msg msg-user';
          u.textContent = btn.dataset.q;
          const b = document.createElement('div');
          b.className = 'msg msg-bot';
          b.textContent = btn.dataset.a;
          log.appendChild(u);
          log.appendChild(b);
          log.scrollTop = log.scrollHeight;
        });
      });

      const form = document.getElementById('demo-quote-form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const n = document.getElementById('qf-name').value.trim();
          const m = document.getElementById('qf-msg').value.trim() || 'Información y disponibilidad';
          const text = encodeURIComponent('Hola, soy ' + n + '. Escribo desde la demo de ${name.replace(/'/g, '')}: ' + m);
          window.open('https://wa.me/${WDS_WA}?text=' + text, '_blank', 'noopener,noreferrer');
        });
      }

      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) en.target.classList.add('is-visible');
        });
      }, { threshold: 0.12 });
      document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
    })();
  </script>
</body>
</html>`;
  }

  function buildStudioDemoHtml(lead, theme) {
    const name = String(lead?.name || 'Restaurante').trim();
    const category = String(lead?.category || 'Gastronomía').trim();
    const comuna = String(lead?.comuna || 'Santiago').trim();
    const address = String(lead?.address || `${comuna}, Chile`).trim();
    const solution = String(lead?.solution || 'Motor de Ventas 4 flujos + Sitio para reservas directas').trim();
    const mapsUrl = lead?.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ' ' + comuna)}`;
    const waMeetingText = encodeURIComponent(`Hola Jason, revisé la propuesta demo interactiva para ${name} y me gustaría agendar una reunión de 30 minutos para ver cómo llevarla a producción.`);
    const waMeetingLink = `https://wa.me/${WDS_WA}?text=${waMeetingText}`;
    const leadWaDigits = String(lead?.whatsappDigits || '').replace(/\D+/g, '');
    const waReserveBase = leadWaDigits.length >= 11 ? leadWaDigits : WDS_WA;
    const findings = normalizeFindings(lead, 'studio');

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>${esc(name)} — Propuesta Demo Interactiva | White Dog Studio</title>
  <style>
    :root {
      --bg: ${theme.bg};
      --surface: ${theme.surface};
      --card: ${theme.card};
      --text: ${theme.text};
      --muted: ${theme.muted};
      --accent: ${theme.accent};
      --accent2: ${theme.accent2};
      --accent-contrast: ${theme.accentContrast};
      --border: ${theme.border};
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      overflow-x: clip;
    }
    a { color: inherit; text-decoration: none; }
    h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: 700; }
    .demo-banner {
      background: ${theme.isLight ? 'rgba(124, 74, 45, 0.1)' : 'rgba(255,255,255,0.06)'};
      border-bottom: 1px solid var(--border);
      padding: 8px 18px;
      text-align: center;
      font-size: 12px;
      color: var(--muted);
    }
    .demo-banner strong { color: var(--text); }
    .nav {
      position: sticky;
      top: 0;
      z-index: 40;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px clamp(18px, 5vw, 64px);
      background: ${theme.isLight ? 'rgba(247, 243, 238, 0.9)' : 'rgba(12, 12, 14, 0.84)'};
      backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
    }
    .nav-brand strong { font-family: Georgia, serif; font-size: 17px; display: block; line-height: 1.1; }
    .nav-brand span { font-size: 11px; color: var(--accent); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
    .nav-links { display: flex; gap: 20px; font-size: 13px; color: var(--muted); }
    .nav-links a:hover { color: var(--text); }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 20px;
      border-radius: 999px;
      border: 1px solid transparent;
      font-size: 13.5px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 180ms ease, filter 180ms ease;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-primary {
      background: var(--accent);
      color: var(--accent-contrast);
      box-shadow: 0 10px 26px rgba(0,0,0,0.25);
    }
    .btn-outline {
      background: transparent;
      border-color: var(--border);
      color: var(--text);
    }
    .hero {
      position: relative;
      min-height: 76vh;
      display: flex;
      align-items: flex-end;
      padding: 72px clamp(18px, 6vw, 72px) 60px;
      background:
        linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.72) 100%),
        url('${theme.heroImg}') center / cover no-repeat;
      color: #FFFFFF;
    }
    .hero-inner { max-width: 720px; }
    .hero-tag {
      display: inline-block;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(0,0,0,0.45);
      border: 1px solid rgba(255,255,255,0.28);
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      margin-bottom: 16px;
    }
    .hero h1 {
      margin: 0 0 14px;
      font-size: clamp(34px, 5vw, 58px);
      line-height: 1.05;
      letter-spacing: -0.02em;
    }
    .hero p {
      margin: 0 0 26px;
      font-size: 16.5px;
      color: rgba(255,255,255,0.88);
      max-width: 560px;
    }
    .hero-actions { display: flex; gap: 12px; flex-wrap: wrap; }
    .wrap {
      max-width: 1140px;
      margin: 0 auto;
      padding: 0 clamp(18px, 5vw, 36px);
    }
    section { padding: 54px 0; }
    .sec-title { margin: 0 0 8px; font-size: clamp(24px, 3.2vw, 34px); }
    .sec-sub { margin: 0 0 26px; color: var(--muted); font-size: 14.5px; max-width: 680px; }
    .story-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      align-items: center;
    }
    .dish-img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: 18px;
      border: 1px solid var(--border);
      box-shadow: 0 18px 44px rgba(0,0,0,0.22);
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-top: 3px solid var(--accent);
      border-radius: 16px;
      padding: 22px;
    }
    .card-num { font-size: 11px; font-weight: 800; color: var(--accent); letter-spacing: 0.12em; }
    .card h3 { margin: 8px 0 6px; font-size: 18px; }
    .card p { margin: 0; color: var(--muted); font-size: 13.5px; }
    .split {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 26px;
    }
    .field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
    .field label { font-size: 12px; color: var(--muted); font-weight: 600; }
    .field input, .field select {
      width: 100%;
      padding: 11px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      font: inherit;
      font-size: 13.5px;
    }
    .cta-box {
      margin: 20px 0 56px;
      padding: 38px 28px;
      border-radius: 22px;
      background: var(--surface);
      border: 1px solid var(--border);
      text-align: center;
    }
    .cta-box h2 { margin: 0 0 10px; font-size: clamp(24px, 3vw, 32px); }
    .cta-box p { margin: 0 auto 22px; max-width: 580px; color: var(--muted); font-size: 14.5px; }
    .float-wa {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 50;
      padding: 12px 18px;
      border-radius: 999px;
      background: #10B981;
      color: #052E16;
      font-weight: 800;
      font-size: 13px;
      box-shadow: 0 12px 30px rgba(16, 185, 129, 0.32);
    }
    footer {
      border-top: 1px solid var(--border);
      padding: 22px 0 36px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }
    .reveal { opacity: 0; transform: translateY(16px); transition: opacity 520ms ease, transform 520ms ease; }
    .reveal.is-visible { opacity: 1; transform: translateY(0); }
    @media (max-width: 860px) {
      .story-grid, .grid-3, .split { grid-template-columns: 1fr; }
      .nav-links { display: none; }
      .hero { min-height: 62vh; }
    }
  </style>
</head>
<body>
  <div class="demo-banner">Propuesta Demo Interactiva · Preparada por <strong>White Dog Studio</strong> para ${esc(name)}</div>

  <nav class="nav">
    <a class="nav-brand" href="#inicio">
      <strong>${esc(name)}</strong>
      <span>${esc(category)} · ${esc(comuna)}</span>
    </a>
    <div class="nav-links">
      <a href="#experiencia">Propuesta</a>
      <a href="#oportunidades">Diagnóstico</a>
      <a href="#reserva">Reservar</a>
    </div>
    <a class="btn btn-primary" href="#reserva">Reservar mesa</a>
  </nav>

  <header class="hero" id="inicio">
    <div class="hero-inner reveal is-visible">
      <span class="hero-tag">${esc(theme.label)} · ${esc(comuna)}</span>
      <h1>${esc(name)}</h1>
      <p>Una presencia digital pensada para convertir visitas desde Google e Instagram en reservas directas, con carta visual clara y atención rápida por WhatsApp.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#reserva">Reservar por WhatsApp</a>
        <a class="btn btn-outline" style="color:#FFFFFF;border-color:rgba(255,255,255,0.4);" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer">Cómo llegar</a>
      </div>
    </div>
  </header>

  <main class="wrap">
    <section id="experiencia" class="reveal">
      <div class="story-grid">
        <div>
          <h2 class="sec-title">Sabor y presencia que invitan a reservar</h2>
          <p class="sec-sub">Esta maqueta interactiva muestra cómo <strong>${esc(name)}</strong> puede presentar su cocina, destacar sus platos favoritos y recibir reservas directas sin intermediarios ni fricción desde el celular.</p>
          <p style="margin:0 0 18px;font-size:14px;color:var(--muted);"><strong>Solución recomendada:</strong> ${esc(solution)}</p>
          <a class="btn btn-primary" href="${waMeetingLink}" target="_blank" rel="noopener noreferrer">Agendar reunión de 30 minutos →</a>
        </div>
        <img class="dish-img" src="${theme.dishImg}" alt="Presentación gastronómica de referencia para ${esc(name)}" loading="lazy">
      </div>
    </section>

    <section id="oportunidades" class="reveal">
      <h2 class="sec-title">3 mejoras clave para ${esc(name)}</h2>
      <p class="sec-sub">Diagnóstico comercial enfocado en aumentar reservas directas y visibilidad en ${esc(comuna)}.</p>
      <div class="grid-3">
        ${findings.map((f, i) => `
          <article class="card">
            <span class="card-num">PUNTO 0${i + 1}</span>
            <h3>${esc(f.title)}</h3>
            <p>${esc(f.detail)}</p>
          </article>
        `).join('')}
      </div>
    </section>

    <section id="reserva" class="reveal">
      <div class="split">
        <div class="panel">
          <h3 style="margin:0 0 10px;font-size:24px;">Reserva directa</h3>
          <p style="margin:0 0 18px;color:var(--muted);font-size:13.5px;">El formulario arma el mensaje listo y abre WhatsApp en un clic.</p>
          <form id="demo-reserve-form">
            <div class="field">
              <label for="rf-name">Tu nombre</label>
              <input id="rf-name" type="text" required placeholder="Ej: Francisca Soto">
            </div>
            <div class="field">
              <label for="rf-people">Personas</label>
              <select id="rf-people">
                <option value="2 personas">2 personas</option>
                <option value="4 personas">4 personas</option>
                <option value="6 personas">6 personas</option>
                <option value="Grupo / Celebración">Grupo / Celebración</option>
              </select>
            </div>
            <div class="field">
              <label for="rf-when">Día y horario estimado</label>
              <input id="rf-when" type="text" required placeholder="Ej: Viernes 20:30 hrs">
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Confirmar solicitud por WhatsApp</button>
          </form>
        </div>

        <div class="panel" style="display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <h3 style="margin:0 0 10px;font-size:24px;">Ubicación y contacto</h3>
            <p style="margin:0 0 12px;color:var(--muted);font-size:14px;"><strong>${esc(name)}</strong></p>
            <p style="margin:0 0 18px;color:var(--muted);font-size:14px;">${esc(address)}</p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <a class="btn btn-outline" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer">Abrir en Google Maps →</a>
            <a class="btn btn-primary" href="${waMeetingLink}" target="_blank" rel="noopener noreferrer">Reunión 30 min</a>
          </div>
        </div>
      </div>
    </section>

    <section class="cta-box reveal">
      <h2>¿Te mostramos esta propuesta en una reunión de 30 minutos?</h2>
      <p>Revisamos el diseño personalizado para ${esc(name)}, cómo integrar reservas y reseñas de Google, y los plazos de lanzamiento.</p>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
        <a class="btn btn-primary" href="${waMeetingLink}" target="_blank" rel="noopener noreferrer">Agendar reunión de 30 minutos</a>
        <a class="btn btn-outline" href="mailto:${WDS_EMAIL}?subject=${encodeURIComponent('Reunión 30 min — Demo ' + name)}">Escribir a ${WDS_EMAIL}</a>
      </div>
    </section>
  </main>

  <footer>
    Propuesta Demo Interactiva preparada por <strong>White Dog Studio</strong> · whitedogstudio.cl · +56 9 8222 6253
  </footer>

  <a class="float-wa" href="https://wa.me/${waReserveBase}?text=${encodeURIComponent('Hola, quiero consultar por reserva en ' + name)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>

  <script>
    (function () {
      const form = document.getElementById('demo-reserve-form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const n = document.getElementById('rf-name').value.trim();
          const p = document.getElementById('rf-people').value;
          const w = document.getElementById('rf-when').value.trim();
          const msg = encodeURIComponent('Hola, soy ' + n + '. Quisiera reservar en ${name.replace(/'/g, '')} para ' + p + ' (' + w + ').');
          window.open('https://wa.me/${waReserveBase}?text=' + msg, '_blank', 'noopener,noreferrer');
        });
      }

      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) en.target.classList.add('is-visible');
        });
      }, { threshold: 0.12 });
      document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
    })();
  </script>
</body>
</html>`;
  }

  function getDemoPhotoAssets(lead) {
    const theme = pickDemoTheme(lead);
    if (theme.unit === 'labs') return [];
    const list = [];
    const pushAsset = (role, url) => {
      if (!url) return;
      const filename = String(url).split('/').pop().split('?')[0];
      list.push({
        role,
        url,
        filename,
        source: 'Catálogo White Dog / Demos verificados (listo para reemplazar con Envato Elements)',
        licenseStatus: 'Verificada libre de fotos personales',
        envatoItemId: null,
        envatoLicenseId: null
      });
    };
    pushAsset('hero', theme.heroImg);
    pushAsset('dish', theme.dishImg);
    return list;
  }

  function buildDemoHtml(lead) {
    const theme = pickDemoTheme(lead);
    if (theme.unit === 'labs') {
      return buildLabsDemoHtml(lead, theme);
    }
    return buildStudioDemoHtml(lead, theme);
  }

  return {
    slugifyDemo,
    pickDemoTheme,
    getDemoPhotoAssets,
    buildDemoHtml
  };
});
