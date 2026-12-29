/* ============================================================================
   White Dog · Plataforma Comercial — Generador de Presentaciones 16:9 (6 slides)
   Expone: window.WDSDeck { open, renderSlides, exportStandaloneHTML, printDeck }
   ============================================================================ */
(function () {
  'use strict';

  const TOTAL_SLIDES = 6;
  const WDS_WA_DIGITS = '56982226253';
  const WDS_WA_DISPLAY = '+56 9 8222 6253';
  const WDS_EMAIL = 'contacto@whitedogstudio.cl';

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

  function cleanText(text, unit) {
    const str = String(text ?? '').trim();
    return unit === 'studio' ? sanitizeStudioText(str) : str;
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
    if (!text) return 'Dirección General';
    const first = text
      .split(/[•|;\n]/)[0]
      .replace(/\([^)]*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return first || 'Dirección General';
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

  function getLogoSrc(unit) {
    const embedded = window.__WDS_LOGOS__;
    if (embedded && embedded[unit]) return embedded[unit];
    return unit === 'labs' ? './brand/logo-labs.png' : './brand/logo-studio.png';
  }

  function getUnitMeta(unit) {
    if (unit === 'labs') {
      return {
        name: 'White Dog Labs',
        tagline: 'Inteligencia Artificial, Reputación y Soluciones B2B',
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
      tagline: 'Motor de Ventas Gastronómico',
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
          const text = cleanText(cleanFindingTitle(item), unit);
          if (!text) return null;
          return { title: `Hallazgo ${idx + 1}`, detail: text };
        }
        if (item && typeof item === 'object') {
          const title = cleanText(cleanFindingTitle(item.title || `Hallazgo ${idx + 1}`), unit);
          const detail = cleanText(item.detail || item.description || '', unit);
          if (!title && !detail) return null;
          return { title, detail };
        }
        return null;
      })
      .filter(Boolean);

    if (mapped.length >= 3) return mapped.slice(0, 3);

    const weaknessText = cleanText(lead.weakness || '', unit);
    if (mapped.length === 0 && weaknessText) {
      const parts = weaknessText
        .split(/[;\n•]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      parts.slice(0, 3).forEach((p, idx) => {
        mapped.push({ title: `Oportunidad clave ${idx + 1}`, detail: p });
      });
    }

    const fallbacks =
      unit === 'labs'
        ? [
            {
              title: 'Fuga de consultas fuera de horario',
              detail: 'Prospectos de alto valor que escriben de noche o fin de semana sin calificación ni agendamiento inmediato.',
            },
            {
              title: 'Reputación y búsqueda local sin sistema',
              detail: 'Menor confianza frente a competidores con más reseñas recientes y respuesta activa en Google.',
            },
            {
              title: 'Seguimiento comercial manual',
              detail: 'Oportunidades que se enfrían por falta de automatización entre web, WhatsApp y gestión comercial.',
            },
          ]
        : [
            {
              title: 'Fricción antes de reservar o pedir',
              detail: 'El cliente llega con intención desde Instagram o Google, pero no encuentra una ruta directa e inmediata.',
            },
            {
              title: 'Experiencia digital por debajo del local',
              detail: 'La propuesta gastronómica presencial supera ampliamente lo que hoy transmite la web o la carta móvil.',
            },
            {
              title: 'Clientes que no vuelven con sistema',
              detail: 'Falta un flujo simple para capturar datos, incentivar la segunda visita y llenar horarios valle.',
            },
          ];

    for (const fb of fallbacks) {
      if (mapped.length >= 3) break;
      mapped.push(fb);
    }

    return mapped.slice(0, 3);
  }

  function buildStrengths(lead, unit) {
    const strengths = [];
    if (lead.googleRating) {
      strengths.push({
        label: 'Reputación validada',
        value: String(lead.googleRating),
        detail: 'Calificación comprobada en Google que demuestra calidad real y respaldo de clientes.',
      });
    } else {
      strengths.push({
        label: 'Posicionamiento activo',
        value: unit === 'labs' ? 'Operación B2B' : 'Local Activo',
        detail: `Presencia comercial consolidada en ${lead.comuna || 'Chile'} dentro de ${lead.category || 'su rubro'}.`,
      });
    }

    strengths.push({
      label: 'Oferta y potencial',
      value: lead.ticketLabel || (unit === 'labs' ? 'Alto ticket B2B' : 'Ticket competitivo'),
      detail: cleanText(
        lead.badge ||
          (unit === 'labs'
            ? 'Modelo con margen para recuperar rápidamente la inversión en automatización.'
            : 'Propuesta atractiva con alto potencial de recompra y reservas recurrentes.'),
        unit
      ),
    });

    strengths.push({
      label: 'Ventaja actual',
      value: lead.score ? `Índice ${lead.score}/100` : 'Alta oportunidad',
      detail: cleanText(
        lead.salesAngle ||
          (unit === 'labs'
            ? 'Con demanda ya existente, el mayor retorno está en responder antes, filtrar mejor y ordenar el cierre.'
            : 'El producto ya conquista en mesa; ahora toca convertir esa reputación en reservas constantes.'),
        unit
      ),
    });

    return strengths;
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
    const name = cleanText(lead.name || 'Empresa', unit);
    const decisor = cleanDecisionMakerShort(lead.decisionMaker);
    const findings = normalizeFindings(lead, unit);
    const solution = cleanText(
      lead.solution ||
        (unit === 'labs'
          ? 'Asistente IA 24/7 + Sistema de Reputación Google + Automatización comercial'
          : 'Motor de Ventas Gastronómico de 4 flujos'),
      unit
    );
    return [
      `Resumen Ejecutivo — ${name} × ${u.name}`,
      `Preparado para: ${decisor} (${lead.comuna || 'Chile'})`,
      '',
      '3 hallazgos críticos:',
      ...findings.map((f, i) => `${i + 1}. ${f.title}: ${f.detail}`),
      '',
      `Solución recomendada: ${solution}`,
      `Siguiente paso: Reunión ejecutiva de 30 minutos`,
      `Contacto: ${WDS_WA_DISPLAY} · ${WDS_EMAIL}`,
    ].join('\n');
  }

  function renderSlides(lead, unitOverride) {
    if (!lead) return '';
    const unit = unitOverride || lead.unit || 'studio';
    const u = getUnitMeta(unit);
    const logoSrc = getLogoSrc(unit);
    const today = getTodayFormatted();
    const name = cleanText(lead.name || 'Empresa', unit);
    const decisor = cleanDecisionMakerShort(lead.decisionMaker);
    const comuna = cleanText(lead.comuna || 'Chile', unit);
    const category = cleanText(lead.category || (unit === 'labs' ? 'Servicios B2B' : 'Gastronomía'), unit);
    const findings = normalizeFindings(lead, unit);
    const strengths = buildStrengths(lead, unit);
    const solutionText = cleanText(
      lead.solution ||
        (unit === 'labs'
          ? 'Asistente IA 24/7 + Sistema de Reputación Google + Automatización comercial y web orientada a conversión.'
          : 'Motor de Ventas Gastronómico de 4 flujos: web veloz, reservas directas, contenido y seguimiento.'),
      unit
    );
    const demoUrl = safeUrl(lead.demoUrl);

    const waCloseText = encodeURIComponent(
      `Hola Jason, revisé la presentación de ${name} y me gustaría coordinar la reunión de 30 minutos.`
    );
    const waCloseHref = `https://wa.me/${WDS_WA_DIGITS}?text=${waCloseText}`;
    const mailCloseHref = `mailto:${WDS_EMAIL}?subject=${encodeURIComponent(
      `Reunión 30 min — ${name} × ${u.name}`
    )}&body=${encodeURIComponent(
      `Hola equipo de ${u.name},\n\nRevisé el diagnóstico de ${name} y me gustaría coordinar la reunión de 30 minutos.\n\nSaludos.`
    )}`;

    const slideVars = `--sl-accent:${u.accent};--sl-bright:${u.accentBright};--sl-soft:${u.accentSoft};--sl-border:${u.accentBorder};--sl-contrast:${u.accentContrast};`;

    // DIAPOSITIVA 1: Portada Ejecutiva
    const slide1 = `
      <section class="deck-slide wds-slide wds-slide-cover is-active" data-slide="0" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <div class="wds-cover-glow" aria-hidden="true"></div>
        <header class="wds-slide-top">
          ${buildBrandHeader(unit, u, logoSrc)}
          <span class="wds-kicker-pill">${esc(u.tagline)}</span>
        </header>

        <div class="wds-cover-body">
          <p class="wds-eyebrow">DIAGNÓSTICO EJECUTIVO PERSONALIZADO · ${esc(today.toUpperCase())}</p>
          <h1 class="wds-cover-title">${esc(name)}</h1>
          <p class="wds-cover-sub">
            Plan práctico para ${
              unit === 'labs'
                ? 'captar demanda 24/7, fortalecer reputación en Google y acelerar cierres B2B'
                : 'convertir visibilidad en reservas directas y mesas llenas con sistema'
            }.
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
              <span>Índice de oportunidad</span>
              <strong style="color:${u.accent}">${esc(lead.score ?? 80)} / 100 · Prioridad ${esc(lead.priority || 'Alta')}</strong>
            </div>
          </div>
        </div>
        ${buildSlideFooter(u, 1)}
      </section>
    `;

    // DIAPOSITIVA 2: Fortalezas Validadas
    const slide2 = `
      <section class="deck-slide wds-slide" data-slide="1" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">01 · BASE ACTUAL</span>
          <h2 class="wds-slide-title">Fortalezas validadas de ${esc(name)}</h2>
          <p class="wds-slide-lead">Ya construyeron lo más difícil: un negocio real con clientes que validan la calidad. El siguiente paso es multiplicar esa ventaja.</p>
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
          <strong>Conclusión clave:</strong>
          <span>${esc(
            unit === 'labs'
              ? 'Cuando una empresa B2B ya tiene respaldo comercial, cada mejora en velocidad de respuesta y reputación se traduce en más reuniones calificadas.'
              : 'Cuando la experiencia en el local ya gusta, cada fricción que eliminamos en el canal digital convierte más curiosos en mesas reales.'
          )}</span>
        </div>
        ${buildSlideFooter(u, 2)}
      </section>
    `;

    // DIAPOSITIVA 3: 3 Hallazgos Críticos
    const slide3 = `
      <section class="deck-slide wds-slide" data-slide="2" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">02 · DIAGNÓSTICO</span>
          <h2 class="wds-slide-title">Los 3 hallazgos críticos detectados</h2>
          <p class="wds-slide-lead">Oportunidades concretas observadas en la presencia y recorrido comercial actual de ${esc(name)}.</p>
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
          <strong>Impacto actual:</strong>
          <span>${esc(
            unit === 'labs'
              ? 'Estas brechas generan oportunidades perdidas cada mes frente a competidores que responden en segundos y dan seguimiento automático.'
              : 'Estos puntos hacen que parte de las personas que ya conocen o buscan el local terminen eligiendo una alternativa más rápida de reservar.'
          )}</span>
        </div>
        ${buildSlideFooter(u, 3)}
      </section>
    `;

    // DIAPOSITIVA 4: Diagrama visual de 4 pasos (Motor de Ventas / Arquitectura IA)
    const fourSteps =
      unit === 'labs'
        ? [
            {
              num: 'PASO 01',
              title: 'Captación 24/7',
              desc: 'Asistente IA entrenado para atender WhatsApp, Instagram y web al instante, incluso fuera de horario.',
            },
            {
              num: 'PASO 02',
              title: 'Calificación y agenda',
              desc: 'Filtra necesidades reales, responde preguntas frecuentes y agenda reuniones directas con tu equipo.',
            },
            {
              num: 'PASO 03',
              title: 'Reputación Google',
              desc: 'Sistema automático para aumentar reseñas positivas, mejorar visibilidad local y generar confianza previa.',
            },
            {
              num: 'PASO 04',
              title: 'Automatización comercial',
              desc: 'Seguimiento ordenado de cotizaciones y reportes claros para que ninguna oportunidad quede olvidada.',
            },
          ]
        : [
            {
              num: 'PASO 01',
              title: 'Atracción con identidad',
              desc: 'Contenido visual y mensaje claro para atraer al comensal ideal que valora tu cocina y ticket promedio.',
            },
            {
              num: 'PASO 02',
              title: 'Web veloz y carta directa',
              desc: 'Página diseñada para celular que destaca tus platos y lleva a reservar o escribir en un solo toque.',
            },
            {
              num: 'PASO 03',
              title: 'Reservas y seguimiento',
              desc: 'Atención ordenada por WhatsApp y reactivación simple para llenar horarios valle y lograr segundas visitas.',
            },
            {
              num: 'PASO 04',
              title: 'Control de crecimiento',
              desc: 'Resumen claro de reservas, consultas y acciones mensuales para decidir con datos y sin tecnicismos.',
            },
          ];

    const slide4 = `
      <section class="deck-slide wds-slide" data-slide="3" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">03 · PROPUESTA RECOMENDADA</span>
          <h2 class="wds-slide-title">${
            unit === 'labs' ? 'Arquitectura comercial inteligente (4 pasos)' : 'Motor de Ventas Gastronómico (4 pasos)'
          }</h2>
          <p class="wds-slide-lead">${esc(solutionText)}</p>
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
            <span class="wds-solution-bar-label">Alcance de referencia</span>
            <strong>${esc(lead.ticketLabel || 'A medida según diagnóstico')}</strong>
          </div>
          ${
            demoUrl
              ? `<a href="${esc(demoUrl)}" target="_blank" rel="noopener noreferrer" class="wds-slide-btn">Abrir Demo Web en vivo ↗</a>`
              : `<span class="wds-solution-pill">${esc(
                  unit === 'labs' ? 'Implementación llave en mano' : 'Enfocado 100% en reservas y ventas'
                )}</span>`
          }
        </div>
        ${buildSlideFooter(u, 4)}
      </section>
    `;

    // DIAPOSITIVA 5: Hoja de Ruta 30–60–90 días
    const roadmap =
      unit === 'labs'
        ? [
            {
              phase: 'DÍAS 1 – 30',
              title: 'Orden y captura rápida',
              items: [
                'Revisión de canales y propuesta de valor B2B',
                'Puesta en marcha de atención inmediata IA 24/7',
                'Activación del sistema base de reseñas Google',
              ],
            },
            {
              phase: 'DÍAS 31 – 60',
              title: 'Calificación y seguimiento',
              items: [
                'Integración con tu flujo comercial y etapas',
                'Secuencias automáticas de seguimiento de cotizaciones',
                'Optimización de página de conversión de alto ticket',
              ],
            },
            {
              phase: 'DÍAS 61 – 90',
              title: 'Escala y previsibilidad',
              items: [
                'Ajustes según cierres reales y tasa de agenda',
                'Automatización de reportes ejecutivos semanales',
                'Plan de expansión hacia nuevos servicios o sucursales',
              ],
            },
          ]
        : [
            {
              phase: 'DÍAS 1 – 30',
              title: 'Base y conversión rápida',
              items: [
                'Orden de perfil Google, Instagram y WhatsApp',
                'Publicación de web rápida o carta orientada a reserva',
                'Guiones listos para responder consultas en minutos',
              ],
            },
            {
              phase: 'DÍAS 31 – 60',
              title: 'Demanda y horarios valle',
              items: [
                'Calendario de contenido y promociones estratégicas',
                'Activación de reservas directas sin fricción',
                'Primer ciclo de seguimiento para segunda visita',
              ],
            },
            {
              phase: 'DÍAS 61 – 90',
              title: 'Consolidación y escala',
              items: [
                'Optimización según los platos y días más rentables',
                'Crecimiento sostenido en reseñas y recomendación',
                'Sistema mensual simple para mantener mesas llenas',
              ],
            },
          ];

    const slide5 = `
      <section class="deck-slide wds-slide" data-slide="4" style="${slideVars}">
        <div class="wds-slide-grid-bg" aria-hidden="true"></div>
        <header class="wds-slide-head">
          <span class="wds-eyebrow">04 · IMPLEMENTACIÓN</span>
          <h2 class="wds-slide-title">Hoja de ruta 30 – 60 – 90 días</h2>
          <p class="wds-slide-lead">Avance progresivo, medible y sin frenar la operación diaria de ${esc(name)}.</p>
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
            <strong>&lt; 2 min</strong>
            <span>Tiempo objetivo de respuesta</span>
          </div>
          <div class="wds-mini-kpi">
            <strong>+25% – 40%</strong>
            <span>Meta de consultas efectivas</span>
          </div>
          <div class="wds-mini-kpi">
            <strong>30 min</strong>
            <span>Revisión ejecutiva inicial</span>
          </div>
        </div>
        ${buildSlideFooter(u, 5)}
      </section>
    `;

    // DIAPOSITIVA 6: Cierre — Reunión de 30 minutos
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
          <h2 class="wds-close-title">Reunión ejecutiva de <span>30 minutos</span></h2>
          <p class="wds-close-sub">
            Revisamos juntos los 3 hallazgos de <strong>${esc(name)}</strong>${
              demoUrl ? ', te mostramos tu demo web en vivo' : ''
            } y definimos el primer paso práctico para los próximos 30 días.
          </p>

          <div class="wds-cta-group">
            <a href="${esc(waCloseHref)}" target="_blank" rel="noopener noreferrer" class="wds-cta-btn wds-cta-wa">
              <span class="wds-cta-label">WhatsApp directo</span>
              <strong>${WDS_WA_DISPLAY}</strong>
            </a>
            <a href="${esc(mailCloseHref)}" class="wds-cta-btn wds-cta-mail">
              <span class="wds-cta-label">Correo directo</span>
              <strong>${WDS_EMAIL}</strong>
            </a>
            <button type="button" class="wds-cta-btn wds-cta-copy" data-deck-copy-summary="1">
              <span class="wds-cta-label">Compartir rápido</span>
              <strong>Copiar resumen</strong>
            </button>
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
      .wds-close-glow {
        right: auto;
        left: 50%;
        top: -220px;
        transform: translateX(-50%);
      }
      .wds-slide-top, .wds-slide-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        position: relative;
        z-index: 2;
      }
      .wds-brand-row { display: flex; align-items: center; gap: 12px; }
      .wds-slide-logo { max-height: 36px; max-width: 170px; width: auto; height: auto; object-fit: contain; }
      .wds-slide-logo-labs { max-height: 36px; max-width: 42px; }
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
      .wds-cover-body {
        position: relative;
        z-index: 2;
        display: flex;
        flex-direction: column;
        gap: 14px;
        margin: auto 0;
      }
      .wds-eyebrow {
        margin: 0;
        font-family: ui-monospace, "SF Mono", Menlo, monospace;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: var(--sl-accent);
        text-transform: uppercase;
      }
      .wds-cover-title {
        margin: 0;
        font-size: clamp(32px, 4.4vw, 56px);
        font-weight: 800;
        letter-spacing: -0.03em;
        line-height: 1.05;
        color: #FFFFFF;
      }
      .wds-cover-sub {
        margin: 0;
        max-width: 720px;
        font-size: clamp(14.5px, 1.5vw, 19px);
        color: #B6BDC9;
        line-height: 1.45;
      }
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
      .wds-card {
        background: rgba(20, 24, 33, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        padding: 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .wds-card-finding { border-top: 3px solid var(--sl-accent); }
      .wds-card-index, .wds-roadmap-phase {
        font-family: ui-monospace, "SF Mono", Menlo, monospace;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.12em;
        color: var(--sl-accent);
        text-transform: uppercase;
      }
      .wds-finding-num {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        background: var(--sl-soft);
        border: 1px solid var(--sl-border);
        color: var(--sl-accent);
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: ui-monospace, "SF Mono", Menlo, monospace;
        font-weight: 800;
        font-size: 13px;
      }
      .wds-card-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #828A9B; font-weight: 600; }
      .wds-card-big { font-size: clamp(18px, 2vw, 25px); font-weight: 800; color: #FFFFFF; letter-spacing: -0.02em; line-height: 1.15; }
      .wds-card-heading { margin: 0; font-size: clamp(14px, 1.35vw, 17px); font-weight: 700; color: #FFFFFF; line-height: 1.25; }
      .wds-card-text { margin: 0; font-size: clamp(11.5px, 1.05vw, 13px); color: #A9B1C0; line-height: 1.5; }
      .wds-callout {
        position: relative;
        z-index: 2;
        background: var(--sl-soft);
        border: 1px solid var(--sl-border);
        border-radius: 10px;
        padding: 12px 16px;
        font-size: 12.5px;
        color: #E8ECF2;
        display: flex;
        gap: 8px;
        align-items: baseline;
      }
      .wds-callout strong { color: var(--sl-accent); white-space: nowrap; }
      .wds-callout-subtle { background: rgba(255, 255, 255, 0.035); border-color: rgba(255, 255, 255, 0.1); }
      .wds-solution-bar {
        position: relative;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 10px;
        padding: 12px 18px;
      }
      .wds-solution-bar-label { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #828A9B; font-weight: 600; }
      .wds-solution-bar strong { font-size: 14px; color: #FFFFFF; }
      .wds-slide-btn { background: var(--sl-accent); color: var(--sl-contrast); padding: 9px 16px; border-radius: 8px; font-size: 12.5px; font-weight: 700; text-decoration: none; white-space: nowrap; }
      .wds-slide-btn:hover { filter: brightness(1.08); text-decoration: none; }
      .wds-solution-pill { font-size: 12px; font-weight: 700; color: var(--sl-accent); background: var(--sl-soft); border: 1px solid var(--sl-border); padding: 7px 14px; border-radius: 999px; }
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
      .wds-cta-btn {
        min-width: 210px;
        padding: 13px 18px;
        border-radius: 10px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        text-decoration: none;
        border: 1px solid transparent;
        cursor: pointer;
        font-family: inherit;
      }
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
      .slide-step-num { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 10.5px; font-weight: 700; letter-spacing: 0.12em; color: var(--sl-accent); }
      @media (max-width: 760px) {
        .wds-slide { padding: 20px; aspect-ratio: auto; min-height: 460px; }
        .wds-meta-strip, .wds-grid-3, .wds-kpi-row, .slide-steps-grid { grid-template-columns: 1fr; }
      }
    `;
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

    dialog?.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-deck-copy-summary]');
      if (!copyBtn || !currentLead) return;
      const summary = buildSummaryText(currentLead, currentUnit);
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(summary).catch(() => {});
      } else {
        const ta = document.createElement('textarea');
        ta.value = summary;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const strong = copyBtn.querySelector('strong');
      if (strong) {
        const prev = strong.textContent;
        strong.textContent = '¡Resumen copiado!';
        setTimeout(() => { strong.textContent = prev; }, 2200);
      }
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

    if (titleEl) titleEl.textContent = `${lead.name} — Presentación Ejecutiva`;
    if (slidesWrap) slidesWrap.innerHTML = renderSlides(lead, currentUnit);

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

  function exportStandaloneHTML(lead, unitOverride) {
    if (!lead) return;
    const unit = unitOverride || lead.unit || 'studio';
    const u = getUnitMeta(unit);
    const slidesHtml = renderSlides(lead, unit);
    const slug = String(lead.name || 'presentacion')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const doc = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(lead.name)} — ${esc(u.name)}</title>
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

    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `presentacion-${unit}-${slug || 'prospecto'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.WDSDeck = {
    open,
    renderSlides,
    exportStandaloneHTML,
    printDeck,
  };
})();
