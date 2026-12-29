# White Dog Sales OS

Command Center comercial para **White Dog Studio** (Gastronomía Santiago) y **White Dog Labs** (IA, Reputación & Soluciones B2B).

## Modos de ejecución

### 1. GitHub Pages (Estático — Sin backend)
La rama `gh-pages` sirve directamente el contenido de `public/` con rutas relativas (`./`).
- Persistencia local automática en `localStorage` del navegador.
- Exportación CSV directa desde cliente (UTF-8 con BOM).
- Presentaciones ejecutivas 16:9 de 6 slides con descarga HTML y exportación PDF (`window.print()`).

### 2. Local / Railway (Full-Stack Node.js ESM, 0 dependencias)
```bash
node server.mjs
```
- Puerto: `process.env.PORT || 4321`.
- API REST completa en `/api/health`, `/api/state`, `/api/leads`, `/api/leads/:id/touch`, `/api/export.csv`.
- Persistencia atómica en `data/state.json`.
- Incluye `railway.json` listo para despliegue en Railway (healthcheck `/api/health`).
