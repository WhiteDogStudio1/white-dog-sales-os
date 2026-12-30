/* ============================================================================
   White Dog · Plataforma Comercial — Presentación Ejecutiva para el Cliente
   6 diapositivas 16:9 · 100% orientada al cliente (cero datos internos del CRM)
   Expone: window.WDSDeck { open, renderSlides, buildStandaloneHTML, exportStandaloneHTML, printDeck }
   ============================================================================ */
(function () {
  'use strict';

  const TOTAL_SLIDES = 6;
  const WDS_WA_DIGITS = '56982226253';
  const WDS_WA_DISPLAY = '+56 9 8222 6253';
  const WDS_EMAIL = 'contacto@whitedogstudio.cl';
  const PUBLIC_LOGO_STUDIO = 'https://whitedogstudio1.github.io/white-dog-sales-os/brand/logo-studio.png';
  const PUBLIC_LOGO_LABS = 'https://demos.whitedogstudio.cl/assets/firma-wds-badge.png';

  let currentLead = null;
  let currentUnit = 'studio';
  let currentIndex = 0;
  let controlsBound = false;

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw) {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val) || /^mailto:/i.test(val)) return val;
    if (/^[\w.-]+\.[a-z]{2,}/i.test(val)) return `https://${val}`;
    return '';
  }

  function safeDemoUrl(raw, standalone) {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (standalone) return /^https:\/\//i.test(val) ? val : '';
    if (val.startsWith('/demos/') || val.startsWith('./demos/')) return val;
    return safeUrl(val);
  }

  function sanitizeStudioText(text) {
    return String(text ?? '')
      .replace(/\bmeta\s+p[ií]xel\b/gi, 'medición de resultados')
      .replace(/\bp[ií]xel(es)?\b/gi, 'seguimiento digital')
      .replace(/\bgoogle\s+analytics\b/gi, 'métricas de visitas')
      .replace(/\bgtm\b/gi, 'medición')
      .replace(/\bretargeting\b/gi, 'recuperación de clientes')
      .replace(/\bgoogle\s+ads\b/gi, 'visibilidad en Google')
      .replace(/\bhtml\s+inicial\b/gi, 'velocidad de carga');
  }

  function sanitizeClientText(text, unit) {
    let out = String(text ?? '').trim();
    out = out
      .replace(/\bprospectos\b/gi, 'clientes potenciales')
      .replace(/\bprospecto\b/gi, 'cliente potencial')
      .replace(/\bleads\b/gi, 'consultas')
      .replace(/\blead\b/gi, 'consulta')
      .replace(/\b20\s*minutos\b/gi, '30 minutos')
      .replace(/\b20\s*min\b/gi, '30 min');
    if (unit === 'studio') out = sanitizeStudioText(out);
    return out;
  }

  function cleanFindingTitle(text) {
    return String(text ?? '')
      .replace(/\(?\s*DEMO\s+WEB\s+LISTA\s*\)?/gi, '')
      .replace(/\(?\s*DEMO\s+EN\s+VIVO\s*\)?/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/[—–-]\s*$/, '')
      .trim();
  }

  function cleanDecisionMakerShort(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return 'Equipo Directivo';
    const segments = text
      .split(/[\n|;]+/)
      .map((s) => s.replace(/^[\s•\-–—*]+/, '').replace(/\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim())
      .filter(Boolean);
    if (!segments.length) return 'Equipo Directivo';
    if (segments[0].endsWith(':') && segments[1]) {
      const role = segments[0].replace(/:+\s*$/, '').trim();
      const person = segments[1].replace(/^[\s•\-–—*]+/, '').trim();
      return person ? `${person} · ${role}` : role;
    }
    return segments[0].replace(/:+\s*$/, '').trim() || 'Equipo Directivo';
  }

  function extractCleanDomain(raw) {
    try {
      const url = safeUrl(raw);
      if (!url) return '';
      return new URL(url).hostname.replace(/^www\./i, '');
    } catch {
      return '';
    }
  }

  function getTodayFormatted() {
    try {
      return new Intl.DateTimeFormat('es-CL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function getLogoSrc(unit, standalone) {
    if (standalone) {
      return unit === 'labs' ? PUBLIC_LOGO_LABS : PUBLIC_LOGO_STUDIO;
    }
    const embedded = window.__WDS_LOGOS__;
    if (embedded && embedded[unit]) return embedded[unit];
    return unit === 'labs' ? './brand/logo-labs.png' : './brand/logo-studio.png';
  }

  function getUnitMeta(unit) {
    if (unit === 'labs') {
      return {
        name: 'White Dog Labs',
        tagline: 'Inteligencia Artificial, Reputación y Automatización B2B',
        webLabel: 'labs.whitedogstudio.cl',
        webUrl: 'https://labs.whitedogstudio.cl',
        accent: '#38BDF8',
        accentBright: '#7DD3FC',
        accentSoft: 'rgba(56, 189, 248, 0.16)',
        accentBorder: 'rgba(56, 189, 248, 0.42)',
        accentContrast: '#06131C',
      };
    }
    return {
      name: 'White Dog Studio',
      tagline: 'Marketing y Ventas Gastronómicas',
      webLabel: 'whitedogstudio.cl',
      webUrl: 'https://whitedogstudio.cl',
      accent: '#E11D48',
      accentBright: '#FF2D55',
      accentSoft: 'rgba(225, 29, 72, 0.16)',
      accentBorder: 'rgba(225, 29, 72, 0.42)',
      accentContrast: '#FFFFFF',
    };
  }

  function normalizeFindings(lead, unit) {
    const raw = Array.isArray(lead.findings) ? lead.findings : [];
    const mapped = raw
      .map((item, idx) => {
        if (typeof item === 'string') {
          const text = sanitizeClientText(cleanFindingTitle(item), unit);
          if (!text) return null;
          return { title: `Oportunidad ${idx + 1}`, detail: text };
        }
        if (item && typeof item === 'object') {
          const title = sanitizeClientText(cleanFindingTitle(item.title || `Oportunidad ${idx + 1}`), unit);
          const detail = sanitizeClientText(item.detail || item.description || '', unit);
          if (!title && !detail) return null;
          return { title, detail };
        }
        return null;
      })
      .filter(Boolean);

    if (mapped.length >= 3) return mapped.slice(0, 3);

    const weaknessText = sanitizeClientText(lead.weakness || '', unit);
    if (mapped.length === 0 && weaknessText) {
      weaknessText
        .split(/[;\n•]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
        .forEach((p, idx) => mapped.push({ title: `Oportunidad ${idx + 1}`, detail: p }));
    }

    const fallbacks =
      unit === 'labs'
        ? [
            {
              title: 'Atención fuera de horario',
              detail: 'Personas interesadas que escriben de noche o fin de semana y no reciben una respuesta inmediata para avanzar.',
            },
            {
              title: 'Visibilidad y reseñas en Google',
              detail: 'Oportunidad de reforzar la confianza digital multiplicando reseñas recientes y mejorando el posicionamiento local.',
            },
            {
              title: 'Seguimiento comercial más ágil',
              detail: 'Ordenar el paso entre el primer mensaje, la cotización y la agenda para evitar que las consultas se enfríen.',
            },
          ]
        : [
            {
              title: 'Recorrido más directo para reservar',
              detail: 'Quienes conocen tu local por redes o Google necesitan una ruta clara y rápida para consultar o reservar en segundos.',
            },
            {
              title: 'Valor percibido de la propuesta',
              detail: 'Hay espacio para que la imagen digital refleje con la misma fuerza la calidad real de la experiencia en mesa.',
            },
            {
              title: 'Clientes que vuelven y recomiendan',
              detail: 'Un flujo simple de reseñas y seguimiento permite multiplicar segundas visitas y llenar horarios más tranquilos.',
            },
          ];

    for (const fb of fallbacks) {
      if (mapped.length >= 3) break;
      mapped.push(fb);
    }

    return mapped.slice(0, 3);
  }

  function buildBrandHeader(unit, unitMeta, logoSrc) {
    if (unit === 'labs') {
      return `
        <div class="wds-brand-row">
          <img src="${esc(logoSrc)}" alt="White Dog Labs" class="wds-slide-logo wds-slide-logo-labs">
          <div class="wds-brand-text">
            <strong>WHITE DOG</strong>
            <span style="color:${unitMeta.accent}">LABS · IA Y B2B</span>
          </div>
        </div>
      `;
    }
    return `
      <div class="wds-brand-row">
        <img src="${esc(logoSrc)}" alt="White Dog Studio" class="wds-slide-logo">
      </div>
    `;
  }

  function buildSlideFooter(unitMeta, slideNum) {
    return `
      <footer class="wds-slide-footer">
        <div class="wds-slide-footer-left">
          <span class="wds-footer-dot" style="background:${unitMeta.accent}"></span>
          <span>${esc(unitMeta.name)} · ${esc(unitMeta.webLabel)}</span>
        </div>
        <span class="wds-slide-num">${String(slideNum).padStart(2, '0')} / ${String(TOTAL_SLIDES).padStart(2, '0')}</span>
      </footer>
    `;
  }

  function buildSummaryText(lead, unit) {
    const u = getUnitMeta(unit);
    const name = sanitizeClientText(lead.name || 'su negocio', unit);
    const decisor = cleanDecisionMakerShort(lead.decisionMaker);
    const findings = normalizeFindings(lead, unit);
    const demoUrl = safeDemoUrl(lead.demoUrl, true);
    const lines = [
      `Hola ${decisor}, preparamos un breve análisis digital para ${name}:`,
      '',
      '3 oportunidades concretas detectadas:',
      ...findings.map((f, i) => `${i + 1}. ${f.title}: ${f.detail}`),
      '',
      `Si te hace sentido, lo revisamos juntos en 30 minutos sin compromiso.`,
    ];
    if (demoUrl) lines.push('', `Demo web preparada para ustedes: ${demoUrl}`);
    if (lead.deckPublicUrl) lines.push('', `Ver presentación completa: ${lead.deckPublicUrl}`);
    lines.push('', `${u.name} · ${WDS_WA_DISPLAY} · ${WDS_EMAIL}`);
    return lines.join('\n');
  }

  function renderSlides(lead, unitOverride, options = {}) {
    if (!lead) return '';
    const standalone = Boolean(options.standalone);
    const unit = unitOverride || lead.unit || 'studio';
    const u = getUnitMeta(unit);
    const logoSrc = getLogoSrc(unit, standalone);
    const today = getTodayFormatted();
    const name = sanitizeClientText(lead.name || 'Tu negocio', unit);
    const decisor = cleanDecisionMakerShort(lead.decisionMaker);
    const comuna = sanitizeClientText(lead.comuna || 'Chile', unit);
    const category = sanitizeClientText(lead.category || (unit === 'labs' ? 'Servicios B2B' : 'Gastronomía'), unit);
    const findings = normalizeFindings(lead, unit);
    const demoUrl = safeDemoUrl(lead.demoUrl, standalone);
    const cleanDomain = extractCleanDomain(lead.website);

    const channelsBase = cleanDomain
      ? `${cleanDomain}, Google Maps y redes`
      : 'Google Maps, redes y experiencia móvil';
    const channelsLabel = demoUrl ? `${channelsBase} · Demo Web incluida` : channelsBase;

    const waCloseText = encodeURIComponent(
      `Hola Jason, revisé el análisis digital de ${name} y me gustaría coordinar una reunión de 30 minutos.`
    );
    const waCloseHref = `https://wa.me/${WDS_WA_DIGITS}?text=${waCloseText}`;
    const mailCloseHref = `mailto:${WDS_EMAIL}?subject=${encodeURIComponent(
      `Reunión de 30 minutos — ${name} × ${u.name}`
    )}&body=${encodeURIComponent(
      `Hola equipo de ${u.name},\n\nRevisé el análisis digital preparado para ${name} y me gustaría coordinar la reunión de 30 minutos.\n\nSaludos.`
    )}`;

    const slideVars = `--sl-accent:${u.accent};--sl-bright:${u.accentBright};--sl-soft:${u.accentSoft};--sl-border:${u.accentBorder};--sl-contrast:${u.accentContrast};`;

    // SLIDE 1: Portada cliente-céntrica (cero score, prioridad, precio o badge interno)
    const slide1 = `
      <section class="deck-slide wds-slide wds-slide-cover is-active" data-slide="0" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <div class="wds-cover-glow" aria-hidden="true"></div>
        <header class="wds-slide-top">
          ${buildBrandHeader(unit, u, logoSrc)}
          <span class="wds-kicker-pill">${esc(u.tagline)}</span>
        </header>

        <div class="wds-cover-body">
          <p class="wds-eyebrow">ANÁLISIS DIGITAL Y OPORTUNIDADES DE MEJORA · ${esc(today.toUpperCase())}</p>
          <h1 class="wds-cover-title">${esc(name)}</h1>
          <p class="wds-cover-sub">
            ${
              unit === 'labs'
                ? 'Revisamos dónde se están escapando oportunidades hoy y cómo automatizar atención, reputación y seguimiento con inteligencia artificial.'
                : 'Propuesta práctica para elevar el valor percibido de tu marca y convertir tu visibilidad digital en mesas llenas desde el primer mes.'
            }
          </p>

          <div class="wds-meta-strip">
            <div class="wds-meta-item">
              <span>Preparado para</span>
              <strong>${esc(decisor)}</strong>
            </div>
            <div class="wds-meta-item">
              <span>Ubicación y rubro</span>
              <strong>${esc(comuna)} · ${esc(category)}</strong>
            </div>
            <div class="wds-meta-item">
              <span>Canales analizados</span>
              <strong>${esc(channelsLabel)}</strong>
            </div>
          </div>
        </div>
        ${buildSlideFooter(u, 1)}
      </section>
    `;

    // SLIDE 2: Punto de partida positivo (sin score/ticket/badge)
    const strengths = [
      {
        label: 'Presencia y respaldo actual',
        value: lead.googleRating ? String(lead.googleRating) : 'Trayectoria activa',
        detail: lead.googleRating
          ? `Una base real de opiniones que respalda la calidad de ${name} y da confianza a nuevos clientes.`
          : `Operación consolidada en ${comuna} dentro de ${category}, con un público que ya valora su propuesta.`,
      },
      {
        label: 'Demanda activa en tu zona',
        value: comuna,
        detail:
          unit === 'labs'
            ? `Cada día personas y empresas buscan soluciones de ${category} en Google y comparan rapidez de respuesta antes de elegir.`
            : `El sector gastronómico en ${comuna} tiene búsqueda constante en redes y mapas: quien aparece mejor y responde rápido se lleva la mesa.`,
      },
      {
        label: 'Oportunidad inmediata de mejora',
        value: 'Desde el mes 1',
        detail:
          unit === 'labs'
            ? 'Alinear la imagen digital y agilizar el primer contacto permite capturar consultas que hoy se pierden fuera de horario.'
            : 'Elevar la presentación digital y facilitar el camino para reservar genera un salto visible en la percepción y las visitas.',
      },
    ];

    const slide2 = `
      <section class="deck-slide wds-slide" data-slide="1" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">01 · PUNTO DE PARTIDA</span>
          <h2 class="wds-slide-title">Lo que observamos hoy en ${esc(name)}</h2>
          <p class="wds-slide-lead">Ya construyeron lo más importante: un negocio real con clientes que confían en ustedes. Ahora el objetivo es que lo digital lo refleje.</p>
        </header>

        <div class="wds-grid-3">
          ${strengths
            .map(
              (s, i) => `
            <article class="wds-card">
              <span class="wds-card-index">0${i + 1}</span>
              <span class="wds-card-label">${esc(s.label)}</span>
              <strong class="wds-card-big">${esc(s.value)}</strong>
              <p class="wds-card-text">${esc(s.detail)}</p>
            </article>
          `
            )
            .join('')}
        </div>

        <div class="wds-callout">
          <strong>Nuestro enfoque:</strong>
          <span>No buscamos cambiar la esencia de ${esc(name)}, sino que su presencia digital esté a la altura real de lo que ofrecen.</span>
        </div>
        ${buildSlideFooter(u, 2)}
      </section>
    `;

    // SLIDE 3: 3 oportunidades concretas de mejora
    const slide3 = `
      <section class="deck-slide wds-slide" data-slide="2" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">02 · NUESTRO ANÁLISIS</span>
          <h2 class="wds-slide-title">3 oportunidades concretas de mejora para ${esc(name)}</h2>
          <p class="wds-slide-lead">En nuestra revisión de la presencia digital de ${esc(name)}, detectamos 3 puntos específicos donde hoy se escapan clientes o valor percibido:</p>
        </header>

        <div class="wds-grid-3">
          ${findings
            .map(
              (f, idx) => `
            <article class="wds-card wds-card-finding">
              <div class="wds-finding-num">0${idx + 1}</div>
              <h3 class="wds-card-heading">${esc(f.title)}</h3>
              <p class="wds-card-text">${esc(f.detail)}</p>
            </article>
          `
            )
            .join('')}
        </div>

        <div class="wds-callout wds-callout-subtle">
          <strong>Oportunidad de mejora para ustedes:</strong>
          <span>${esc(
            unit === 'labs'
              ? 'Resolver estos tres puntos permite responder antes, generar mayor confianza y convertir más consultas en reuniones reales sin sobrecargar al equipo.'
              : 'Mejorar estos tres puntos permite que quienes ya descubren el local perciban el verdadero nivel de su propuesta y reserven con menos fricción.'
          )}</span>
        </div>
        ${buildSlideFooter(u, 3)}
      </section>
    `;

    // SLIDE 4: Cómo lo resolvemos para ustedes (4 flujos reales Studio / 4 pilares Labs)
    const fourSteps =
      unit === 'labs'
        ? [
            {
              num: 'PILAR 01 · ATENCIÓN IA 24/7',
              title: 'Respuesta inmediata siempre',
              desc: 'Asistente IA entrenado para atender WhatsApp, Instagram y web al instante, incluso de noche o fines de semana.',
            },
            {
              num: 'PILAR 02 · CALIFICACIÓN Y AGENDA',
              title: 'Reuniones con filtro real',
              desc: 'Responde preguntas clave, entiende qué necesita cada cliente potencial y agenda directo con tu equipo.',
            },
            {
              num: 'PILAR 03 · REPUTACIÓN GOOGLE',
              title: 'Más confianza local',
              desc: 'Sistema automático para multiplicar reseñas positivas, mejorar visibilidad en mapas y destacar frente a la competencia.',
            },
            {
              num: 'PILAR 04 · SEGUIMIENTO AUTOMÁTICO',
              title: 'Cero oportunidades perdidas',
              desc: 'Recordatorios ordenados para que ninguna cotización o consulta quede sin respuesta en el proceso comercial.',
            },
          ]
        : [
            {
              num: 'FLUJO 01 · DESCUBRIMIENTO',
              title: 'Que te encuentren',
              desc: 'Contenido audiovisual profesional y campañas segmentadas a personas cerca de tu local.',
            },
            {
              num: 'FLUJO 02 · DECISIÓN',
              title: 'Que te elijan',
              desc: 'Redes con estrategia, mayor valor percibido de tus platos y carta o web rápida para reservar en segundos.',
            },
            {
              num: 'FLUJO 03 · REGRESO',
              title: 'Que vuelvan y recomienden',
              desc: 'Sistema automático de reputación en Google y seguimiento para multiplicar reseñas y visitas repetidas.',
            },
            {
              num: 'FLUJO 04 · EXPANSIÓN',
              title: 'Que gasten más y sean leales',
              desc: 'Chatbot de atención rápida 24/7, promociones en horarios valle y acompañamiento continuo.',
            },
          ];

    const slide4 = `
      <section class="deck-slide wds-slide" data-slide="3" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">03 · CÓMO LO RESOLVEMOS PARA USTEDES</span>
          <h2 class="wds-slide-title">${
            unit === 'labs' ? '4 pilares pensados para crecer con orden' : 'Los 4 flujos que convierten visitas en mesas llenas'
          }</h2>
          <p class="wds-slide-lead">${
            unit === 'labs'
              ? 'Un ecosistema práctico y a medida que conecta atención rápida, reputación digital y seguimiento comercial.'
              : 'Un sistema integral para que la gente descubra tu local, elija tu propuesta con confianza y vuelva con frecuencia.'
          }</p>
        </header>

        <div class="slide-steps-grid">
          ${fourSteps
            .map(
              (p) => `
            <article class="slide-step-card">
              <span class="slide-step-num">${esc(p.num)}</span>
              <h3 class="wds-card-heading">${esc(p.title)}</h3>
              <p class="wds-card-text">${esc(p.desc)}</p>
            </article>
          `
            )
            .join('')}
        </div>

        <div class="wds-solution-bar">
          <div>
            <span class="wds-solution-bar-label">Cómo trabajamos</span>
            <strong>Sistema completo a medida · Salto visible desde el primer mes</strong>
          </div>
          ${
            demoUrl
              ? `<a href="${esc(demoUrl)}" target="_blank" rel="noopener noreferrer" class="wds-slide-btn">Ver Demo Web preparada para ${esc(name)} ↗</a>`
              : `<span class="wds-solution-pill">Propuesta personalizada para ${esc(name)}</span>`
          }
        </div>
        ${buildSlideFooter(u, 4)}
      </section>
    `;

    // SLIDE 5: Plan de mejora 30–60–90 días
    const roadmap =
      unit === 'labs'
        ? [
            {
              phase: 'MES 1',
              title: 'Nueva imagen y captación',
              items: [
                'Orden de canales, mensaje comercial y presencia en Google',
                'Activación de atención inmediata 24/7 con IA',
                'Primer flujo para captar y responder sin esperas',
              ],
            },
            {
              phase: 'MES 2',
              title: 'Demanda constante y reputación',
              items: [
                'Sistema automático de reseñas y respuesta activa',
                'Calificación y agenda directa con tu equipo',
                'Seguimiento ordenado de cotizaciones abiertas',
              ],
            },
            {
              phase: 'MES 3',
              title: 'Fidelización y escala',
              items: [
                'Ajustes según consultas reales y horarios peak',
                'Resumen ejecutivo claro para tomar decisiones',
                'Expansión hacia nuevos servicios o líneas de negocio',
              ],
            },
          ]
        : [
            {
              phase: 'MES 1',
              title: 'Nueva imagen y captación',
              items: [
                'Renovación visual de redes, Google Maps y carta digital',
                'Producción de contenido que eleva el valor de tus platos',
                'Ruta directa para consultar o reservar desde el celular',
              ],
            },
            {
              phase: 'MES 2',
              title: 'Demanda constante y reputación',
              items: [
                'Campañas locales enfocadas en atraer clientes cerca de tu zona',
                'Sistema automático para sumar reseñas positivas en Google',
                'Atención rápida 24/7 para no perder reservas fuera de horario',
              ],
            },
            {
              phase: 'MES 3',
              title: 'Fidelización y escala',
              items: [
                'Acciones específicas para llenar horarios más tranquilos',
                'Seguimiento simple para incentivar segundas visitas',
                'Acompañamiento mensual con resultados claros',
              ],
            },
          ];

    const slide5 = `
      <section class="deck-slide wds-slide" data-slide="4" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">04 · PLAN DE MEJORA 30 – 60 – 90 DÍAS</span>
          <h2 class="wds-slide-title">Qué lograríamos juntos en 90 días</h2>
          <p class="wds-slide-lead">Avance progresivo, medible y diseñado para no interrumpir la operación diaria de ${esc(name)}.</p>
        </header>

        <div class="wds-grid-3">
          ${roadmap
            .map(
              (r, i) => `
            <article class="wds-card wds-card-roadmap">
              <span class="wds-roadmap-phase">${esc(r.phase)}</span>
              <h3 class="wds-card-heading">${esc(r.title)}</h3>
              <ul class="wds-list">
                ${r.items.map((it) => `<li>${esc(it)}</li>`).join('')}
              </ul>
              <div class="wds-roadmap-step">Etapa ${i + 1} de 3</div>
            </article>
          `
            )
            .join('')}
        </div>

        <div class="wds-kpi-row">
          <div class="wds-mini-kpi">
            <strong>Mes 1</strong>
            <span>Salto visible en imagen y claridad</span>
          </div>
          <div class="wds-mini-kpi">
            <strong>&lt; 2 min</strong>
            <span>Tiempo objetivo de respuesta</span>
          </div>
          <div class="wds-mini-kpi">
            <strong>30 min</strong>
            <span>Revisión inicial sin compromiso</span>
          </div>
        </div>
        ${buildSlideFooter(u, 5)}
      </section>
    `;

    // SLIDE 6: Cierre 100% cliente (sin botón "Copiar resumen" dentro de la lámina)
    const slide6 = `
      <section class="deck-slide wds-slide wds-slide-close" data-slide="5" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <div class="wds-cover-glow wds-close-glow" aria-hidden="true"></div>
        <header class="wds-slide-top">
          ${buildBrandHeader(unit, u, logoSrc)}
          <span class="wds-kicker-pill">SIGUIENTE PASO</span>
        </header>

        <div class="wds-close-body">
          <span class="wds-eyebrow">CONVERSACIÓN SIN COMPROMISO</span>
          <h2 class="wds-close-title">¿Revisamos este análisis juntos en <span>30 minutos</span>?</h2>
          <p class="wds-close-sub">
            Sin compromiso: vemos en detalle las oportunidades detectadas para <strong>${esc(name)}</strong>${
              demoUrl ? ' y recorremos la demo web que preparamos' : ''
            } para definir si tiene sentido trabajar juntos.
          </p>

          <div class="wds-cta-group">
            <a href="${esc(waCloseHref)}" target="_blank" rel="noopener noreferrer" class="wds-cta-btn wds-cta-wa">
              <span class="wds-cta-label">Agendar por WhatsApp</span>
              <strong>${WDS_WA_DISPLAY}</strong>
            </a>
            <a href="${esc(mailCloseHref)}" class="wds-cta-btn wds-cta-mail">
              <span class="wds-cta-label">Responder por Correo</span>
              <strong>${WDS_EMAIL}</strong>
            </a>
            ${
              demoUrl
                ? `<a href="${esc(demoUrl)}" target="_blank" rel="noopener noreferrer" class="wds-cta-btn wds-cta-copy">
                    <span class="wds-cta-label">Propuesta visual</span>
                    <strong>Ver tu Demo Web ↗</strong>
                  </a>`
                : ''
            }
          </div>

          <p class="wds-close-meta">
            Jason Sazo Vera · ${esc(u.name)} · <a href="${esc(u.webUrl)}" target="_blank" rel="noopener noreferrer">${esc(u.webLabel)}</a>
          </p>
        </div>
        ${buildSlideFooter(u, 6)}
      </section>
    `;

    return slide1 + slide2 + slide3 + slide4 + slide5 + slide6;
  }

  function injectRuntimeStyles() {
    if (document.getElementById('wds-deck-styles')) return;
    const style = document.createElement('style');
    style.id = 'wds-deck-styles';
    style.textContent = getDeckCSS();
    document.head.appendChild(style);
  }

  function getDeckCSS() {
    return `
      .wds-slide {
        position: relative;
        aspect-ratio: 16 / 9;
        width: 100%;
        background: linear-gradient(155deg, #0E1118 0%, #07080B 100%);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 16px;
        padding: 36px 46px 28px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 18px;
        overflow: hidden;
        color: #F4F5F7;
        font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .wds-slide * { box-sizing: border-box; }
      .wds-slide-grid-bg {
        position: absolute;
        inset: 0;
        background-image:
          linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px),
          linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px);
        background-size: 40px 40px;
        mask-image: radial-gradient(ellipse 80% 70% at 50% 35%, #000 35%, transparent 100%);
        pointer-events: none;
      }
      .wds-cover-glow {
        position: absolute;
        width: 560px;
        height: 560px;
        right: -160px;
        top: -200px;
        background: radial-gradient(circle, var(--sl-soft, rgba(225,29,72,.18)) 0%, transparent 66%);
        pointer-events: none;
      }
      .wds-close-glow { right: auto; left: 50%; top: -220px; transform: translateX(-50%); }
      .wds-slide-top, .wds-slide-footer { display: flex; align-items: center; justify-content: space-between; gap: 16px; position: relative; z-index: 2; }
      .wds-brand-row { display: flex; align-items: center; gap: 12px; }
      .wds-slide-logo { max-height: 36px; max-width: 170px; width: auto; height: auto; object-fit: contain; }
      .wds-slide-logo-labs { max-height: 36px; max-width: 42px; border-radius: 8px; }
      .wds-brand-text { display: flex; flex-direction: column; line-height: 1.08; }
      .wds-brand-text strong { font-size: 14px; letter-spacing: 0.08em; }
      .wds-brand-text span { font-size: 9.5px; font-weight: 700; letter-spacing: 0.14em; }
      .wds-kicker-pill {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--sl-accent);
        background: var(--sl-soft);
        border: 1px solid var(--sl-border);
        padding: 5px 13px;
        border-radius: 999px;
      }
      .wds-cover-body { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 14px; margin: auto 0; }
      .wds-eyebrow { margin: 0; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--sl-accent); text-transform: uppercase; }
      .wds-cover-title { margin: 0; font-size: clamp(32px, 4.4vw, 56px); font-weight: 800; letter-spacing: -0.03em; line-height: 1.05; color: #FFFFFF; }
      .wds-cover-sub { margin: 0; max-width: 740px; font-size: clamp(14.5px, 1.5vw, 19px); color: #B6BDC9; line-height: 1.45; }
      .wds-meta-strip {
        margin-top: 10px;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 12px;
        padding: 15px 20px;
      }
      .wds-meta-item { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .wds-meta-item span { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #828A9B; font-weight: 600; }
      .wds-meta-item strong { font-size: 14px; color: #F4F5F7; line-height: 1.3; }
      .wds-slide-head { display: flex; flex-direction: column; gap: 6px; position: relative; z-index: 2; }
      .wds-slide-title { margin: 0; font-size: clamp(22px, 2.7vw, 34px); font-weight: 800; letter-spacing: -0.025em; color: #FFFFFF; line-height: 1.12; }
      .wds-slide-lead { margin: 0; font-size: clamp(12.5px, 1.25vw, 15px); color: #A9B1C0; max-width: 860px; line-height: 1.45; }
      .wds-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; position: relative; z-index: 2; flex: 1; align-content: center; }
      .wds-card { background: rgba(20, 24, 33, 0.92); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 18px 20px; display: flex; flex-direction: column; gap: 8px; }
      .wds-card-finding { border-top: 3px solid var(--sl-accent); }
      .wds-card-index, .wds-roadmap-phase { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.12em; color: var(--sl-accent); text-transform: uppercase; }
      .wds-finding-num { width: 34px; height: 34px; border-radius: 9px; background: var(--sl-soft); border: 1px solid var(--sl-border); color: var(--sl-accent); display: flex; align-items: center; justify-content: center; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-weight: 800; font-size: 13px; }
      .wds-card-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #828A9B; font-weight: 600; }
      .wds-card-big { font-size: clamp(18px, 2vw, 25px); font-weight: 800; color: #FFFFFF; letter-spacing: -0.02em; line-height: 1.15; }
      .wds-card-heading { margin: 0; font-size: clamp(14px, 1.35vw, 17px); font-weight: 700; color: #FFFFFF; line-height: 1.25; }
      .wds-card-text { margin: 0; font-size: clamp(11.5px, 1.05vw, 13px); color: #A9B1C0; line-height: 1.5; }
      .wds-callout { position: relative; z-index: 2; background: var(--sl-soft); border: 1px solid var(--sl-border); border-radius: 10px; padding: 12px 16px; font-size: 12.5px; color: #E8ECF2; display: flex; gap: 8px; align-items: baseline; }
      .wds-callout strong { color: var(--sl-accent); white-space: nowrap; }
      .wds-callout-subtle { background: rgba(255, 255, 255, 0.035); border-color: rgba(255, 255, 255, 0.1); }
      .wds-solution-bar { position: relative; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.11); border-radius: 10px; padding: 12px 18px; }
      .wds-solution-bar-label { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #828A9B; font-weight: 600; }
      .wds-solution-bar strong { font-size: 14px; color: #FFFFFF; }
      .wds-slide-btn { background: var(--sl-accent); color: var(--sl-contrast); padding: 9px 16px; border-radius: 8px; font-size: 12.5px; font-weight: 700; text-decoration: none; white-space: nowrap; }
      .wds-slide-btn:hover { filter: brightness(1.08); text-decoration: none; }
      .wds-solution-pill { font-size: 12px; font-weight: 700; color: var(--sl-accent); background: var(--sl-soft); border: 1px solid var(--sl-border); padding: 7px 14px; border-radius: 999px; white-space: nowrap; }
      .wds-list { margin: 4px 0 0; padding-left: 16px; display: flex; flex-direction: column; gap: 7px; font-size: 12.5px; color: #C6CDD8; line-height: 1.4; }
      .wds-roadmap-step { margin-top: auto; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08); font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 10.5px; color: #828A9B; }
      .wds-kpi-row { position: relative; z-index: 2; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      .wds-mini-kpi { background: rgba(255, 255, 255, 0.035); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 10px; padding: 11px 16px; display: flex; align-items: center; gap: 12px; }
      .wds-mini-kpi strong { font-size: 20px; font-weight: 800; color: var(--sl-accent); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .wds-mini-kpi span { font-size: 12px; color: #A9B1C0; }
      .wds-close-body { position: relative; z-index: 2; margin: auto; text-align: center; max-width: 780px; display: flex; flex-direction: column; align-items: center; gap: 14px; }
      .wds-close-title { margin: 0; font-size: clamp(28px, 4vw, 48px); font-weight: 800; letter-spacing: -0.03em; line-height: 1.08; color: #FFFFFF; }
      .wds-close-title span { color: var(--sl-accent); }
      .wds-close-sub { margin: 0; font-size: clamp(13.5px, 1.35vw, 17px); color: #B6BDC9; line-height: 1.5; }
      .wds-cta-group { margin-top: 8px; display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
      .wds-cta-btn { min-width: 210px; padding: 13px 18px; border-radius: 10px; display: flex; flex-direction: column; align-items: center; gap: 2px; text-decoration: none; border: 1px solid transparent; cursor: pointer; font-family: inherit; }
      .wds-cta-btn:hover { text-decoration: none; filter: brightness(1.08); }
      .wds-cta-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.86; font-weight: 700; }
      .wds-cta-btn strong { font-size: 14px; }
      .wds-cta-wa { background: var(--sl-accent); color: var(--sl-contrast); }
      .wds-cta-mail { background: rgba(255, 255, 255, 0.06); border-color: rgba(255, 255, 255, 0.2); color: #FFFFFF; }
      .wds-cta-copy { background: transparent; border-color: var(--sl-border); color: var(--sl-accent); }
      .wds-close-meta { margin: 6px 0 0; font-size: 12.5px; color: #828A9B; }
      .wds-close-meta a { color: var(--sl-accent); text-decoration: none; }
      .wds-slide-footer { padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.08); font-size: 11px; color: #828A9B; }
      .wds-slide-footer-left { display: flex; align-items: center; gap: 7px; }
      .wds-footer-dot { width: 7px; height: 7px; border-radius: 999px; }
      .wds-slide-num { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-weight: 700; color: #A9B1C0; }
      .slide-steps-grid { position: relative; z-index: 2; flex: 1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; align-content: center; }
      .slide-step-card { background: rgba(20, 24, 33, 0.94); border: 1px solid rgba(255, 255, 255, 0.11); border-top: 3px solid var(--sl-accent); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
      .slide-step-num { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; color: var(--sl-accent); }
      @media (max-width: 760px) {
        .wds-slide { padding: 20px; aspect-ratio: auto; min-height: 460px; }
        .wds-meta-strip, .wds-grid-3, .wds-kpi-row, .slide-steps-grid { grid-template-columns: 1fr; }
      }
    `;
  }

  function buildStandaloneHTML(lead, unitOverride) {
    if (!lead) return '';
    const unit = unitOverride || lead.unit || 'studio';
    const u = getUnitMeta(unit);
    const slidesHtml = renderSlides(lead, unit, { standalone: true });
    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>${esc(lead.name)} — Análisis Digital · ${esc(u.name)}</title>
<style>
  html, body { margin: 0; padding: 0; background: #07080B; color: #F4F5F7; font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .bar { position: sticky; top: 0; z-index: 20; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 20px; background: #10131A; border-bottom: 1px solid rgba(255,255,255,0.1); flex-wrap: wrap; }
  .bar strong { font-size: 14px; }
  .btns { display: flex; gap: 8px; align-items: center; }
  .btns button { background: #1C2029; color: #F4F5F7; border: 1px solid rgba(255,255,255,0.14); padding: 7px 12px; border-radius: 7px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
  .btns button.primary { background: ${u.accent}; color: ${u.accentContrast}; border-color: transparent; }
  .stage { max-width: 1120px; margin: 24px auto; padding: 0 18px 40px; }
  .deck-slide:not(.is-active) { display: none; }
  ${getDeckCSS()}
  @media print {
    @page { size: 13.33in 7.5in landscape; margin: 0; }
    .bar { display: none !important; }
    .stage { max-width: none; margin: 0; padding: 0; }
    .deck-slide, .deck-slide:not(.is-active) { display: flex !important; width: 13.33in !important; height: 7.5in !important; border: none !important; border-radius: 0 !important; page-break-after: always; break-after: page; }
    .deck-slide:last-child { page-break-after: auto; break-after: auto; }
  }
</style>
</head>
<body>
  <div class="bar">
    <strong>${esc(lead.name)} · ${esc(u.name)}</strong>
    <div class="btns">
      <button type="button" onclick="go(-1)">← Anterior</button>
      <span id="cnt" style="font-family:monospace;font-size:12px;color:#A9B1C0;">1 / 6</span>
      <button type="button" onclick="go(1)">Siguiente →</button>
      <button type="button" class="primary" onclick="window.print()">Exportar PDF</button>
    </div>
  </div>
  <main class="stage">${slidesHtml}</main>
  <script>
    var i = 0, s = document.querySelectorAll('.deck-slide');
    function show(n) { i = Math.max(0, Math.min(n, s.length - 1)); s.forEach(function(el,k){ el.classList.toggle('is-active', k===i); }); document.getElementById('cnt').textContent = (i+1)+' / '+s.length; }
    function go(d) { show(i + d); }
    document.addEventListener('keydown', function(e){ if(e.key==='ArrowRight') go(1); if(e.key==='ArrowLeft') go(-1); });
  <\/script>
</body>
</html>`;
  }

  function exportStandaloneHTML(lead, unitOverride) {
    if (!lead) return;
    const unit = unitOverride || lead.unit || 'studio';
    const doc = buildStandaloneHTML(lead, unit);
    const slug = String(lead.name || 'analisis')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analisis-${slug || 'cliente'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }

  function setActiveSlide(idx) {
    const slidesWrap = document.getElementById('deck-slides');
    const dotsWrap = document.getElementById('deck-dots');
    const counter = document.getElementById('deck-slide-counter');
    const prevBtn = document.getElementById('deck-prev-btn');
    const nextBtn = document.getElementById('deck-next-btn');
    if (!slidesWrap) return;

    const slides = slidesWrap.querySelectorAll('.deck-slide');
    if (!slides.length) return;

    currentIndex = Math.max(0, Math.min(idx, slides.length - 1));
    slides.forEach((el, i) => el.classList.toggle('is-active', i === currentIndex));

    if (dotsWrap) {
      dotsWrap.querySelectorAll('.deck-dot').forEach((dot, i) => {
        dot.classList.toggle('is-active', i === currentIndex);
        dot.setAttribute('aria-current', i === currentIndex ? 'true' : 'false');
      });
    }

    if (counter) counter.textContent = `${currentIndex + 1} / ${slides.length}`;
    if (prevBtn) prevBtn.disabled = currentIndex === 0;
    if (nextBtn) nextBtn.disabled = currentIndex === slides.length - 1;
  }

  function bindControls() {
    if (controlsBound) return;
    controlsBound = true;

    const prevBtn = document.getElementById('deck-prev-btn');
    const nextBtn = document.getElementById('deck-next-btn');
    const fsBtn = document.getElementById('deck-fullscreen-btn');
    const dlBtn = document.getElementById('deck-download-btn');
    const printBtn = document.getElementById('deck-print-btn');
    const copySummaryBtn = document.getElementById('deck-copy-summary-btn');
    const publishBtn = document.getElementById('deck-publish-btn');
    const dialog = document.getElementById('deck-dialog');

    prevBtn?.addEventListener('click', () => setActiveSlide(currentIndex - 1));
    nextBtn?.addEventListener('click', () => setActiveSlide(currentIndex + 1));

    fsBtn?.addEventListener('click', () => {
      const target = document.getElementById('deck-stage') || dialog;
      if (!target) return;
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
      } else if (target.requestFullscreen) {
        target.requestFullscreen().catch(() => {});
      } else if (target.webkitRequestFullscreen) {
        target.webkitRequestFullscreen();
      }
    });

    dlBtn?.addEventListener('click', () => {
      if (currentLead) exportStandaloneHTML(currentLead, currentUnit);
    });

    printBtn?.addEventListener('click', () => printDeck());

    copySummaryBtn?.addEventListener('click', async () => {
      if (!currentLead) return;
      await copyText(buildSummaryText(currentLead, currentUnit));
      const orig = copySummaryBtn.textContent;
      copySummaryBtn.textContent = '¡Copiado!';
      setTimeout(() => { copySummaryBtn.textContent = orig; }, 2000);
    });

    publishBtn?.addEventListener('click', async () => {
      if (!currentLead) return;
      const orig = publishBtn.textContent;
      publishBtn.disabled = true;
      publishBtn.textContent = 'Publicando…';
      try {
        const html = buildStandaloneHTML(currentLead, currentUnit);
        const res = await fetch(`/api/leads/${encodeURIComponent(currentLead.id)}/publish-deck`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ html }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const publicUrl = data.url || data.lead?.deckPublicUrl || '';
        if (publicUrl) {
          currentLead.deckPublicUrl = publicUrl;
          await copyText(publicUrl);
          publishBtn.textContent = 'Link copiado ✓';
          setTimeout(() => {
            publishBtn.textContent = orig;
            publishBtn.disabled = false;
          }, 2600);
          return;
        }
        publishBtn.textContent = 'Publicado ✓';
      } catch {
        publishBtn.textContent = 'Solo en servidor local';
        setTimeout(() => {
          publishBtn.textContent = orig;
          publishBtn.disabled = false;
        }, 2500);
        return;
      }
      setTimeout(() => {
        publishBtn.textContent = orig;
        publishBtn.disabled = false;
      }, 2400);
    });

    document.addEventListener('keydown', (e) => {
      if (!dialog || !dialog.open) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setActiveSlide(currentIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setActiveSlide(currentIndex - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setActiveSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setActiveSlide(TOTAL_SLIDES - 1);
      } else if (e.key === 'Escape' && document.fullscreenElement) {
        document.exitFullscreen?.();
      }
    });
  }

  function open(lead, unitOverride) {
    if (!lead) return;
    injectRuntimeStyles();
    bindControls();

    currentLead = lead;
    currentUnit = unitOverride || lead.unit || 'studio';
    currentIndex = 0;

    const dialog = document.getElementById('deck-dialog');
    const titleEl = document.getElementById('deck-dialog-title');
    const slidesWrap = document.getElementById('deck-slides');
    const dotsWrap = document.getElementById('deck-dots');

    if (titleEl) titleEl.textContent = `${lead.name} — Análisis Digital`;
    if (slidesWrap) slidesWrap.innerHTML = renderSlides(lead, currentUnit, { standalone: false });

    if (dotsWrap) {
      dotsWrap.innerHTML = Array.from({ length: TOTAL_SLIDES }, (_, i) => {
        return `<button type="button" class="deck-dot" data-dot-idx="${i}" aria-label="Ir a diapositiva ${i + 1}"></button>`;
      }).join('');
      dotsWrap.querySelectorAll('.deck-dot').forEach((btn) => {
        btn.addEventListener('click', () => setActiveSlide(Number(btn.dataset.dotIdx || 0)));
      });
    }

    setActiveSlide(0);

    if (dialog && typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else if (dialog) {
      dialog.setAttribute('open', '');
    }
  }

  function printDeck() {
    window.print();
  }

  window.WDSDeck = {
    open,
    renderSlides,
    buildStandaloneHTML,
    exportStandaloneHTML,
    printDeck,
  };
})();
