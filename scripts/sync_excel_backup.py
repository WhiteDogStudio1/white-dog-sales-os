#!/usr/bin/env python3
"""
Synchronize White Dog Plataforma Comercial state (Studio + Labs + customLeads + touches + demos)
into the master Excel CRM workbook safely and atomically.

Sheets preserved intact:
  1. Leads (syncs column N 'Estado' for Studio base leads when overridden)
  2. Guion de visita
  3. Fuentes de Fotos

Sheets created / updated:
  4. Registro Plataforma (Sync)
  5. Control Demos Web
"""

from datetime import datetime, timezone
import json
import os
import re
import tempfile
import unicodedata
import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(SCRIPT_DIR)
PUBLIC_DATA_DIR = os.path.join(APP_DIR, "public", "data")
PUBLIC_DEMOS_DIR = os.path.join(APP_DIR, "public", "demos")
STATE_FILE = os.path.join(APP_DIR, "data", "state.json")

STUDIO_JSON = os.path.join(PUBLIC_DATA_DIR, "studio-leads.json")
LABS_JSON = os.path.join(PUBLIC_DATA_DIR, "labs-leads.json")

EXCEL_PATH = (
    "/Users/jasonsazovera/Library/CloudStorage/GoogleDrive-jason.sazo.vera@outlook.cl/"
    "Mi unidad/1-WHITE DOG STUDIO GENERAL/AGENTE VENTAS ANTIGRAVITY/"
    "Leads_Santiago_WhiteDogStudio_Antigravity.xlsx"
)
DEMOS_STOCK_DIR = (
    "/Users/jasonsazovera/Library/CloudStorage/GoogleDrive-jason.sazo.vera@outlook.cl/"
    "Mi unidad/1-WHITE DOG STUDIO GENERAL/AGENTE VENTAS ANTIGRAVITY/"
    "DEMOS Y STOCK"
)

SHEET_SYNC = "Registro Plataforma (Sync)"
SHEET_DEMOS = "Control Demos Web"
SHEET_PHOTOS = "Fuentes de Fotos"

# Visual palette (dark executive header + subtle readable row fills)
HEADER_FILL = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
HEADER_FONT = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
BODY_FONT = Font(name="Calibri", size=10, color="1E293B")
LINK_FONT = Font(name="Calibri", size=10, color="1D4ED8", underline="single")
ZEBRA_FILL = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
WHITE_FILL = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")

FILL_GREEN = PatternFill(start_color="DCFCE7", end_color="DCFCE7", fill_type="solid")
FONT_GREEN = Font(name="Calibri", size=10, bold=True, color="166534")
FILL_BLUE = PatternFill(start_color="DBEAFE", end_color="DBEAFE", fill_type="solid")
FONT_BLUE = Font(name="Calibri", size=10, bold=True, color="1E40AF")
FILL_AMBER = PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid")
FONT_AMBER = Font(name="Calibri", size=10, bold=True, color="92400E")
FILL_RED = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")
FONT_RED = Font(name="Calibri", size=10, bold=True, color="991B1B")
FILL_GRAY = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
FONT_GRAY = Font(name="Calibri", size=10, color="475569")

THIN_SIDE = Side(style="thin", color="E2E8F0")
CELL_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)


def load_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def norm_name(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()
    return s


def fmt_dt(val):
    if not val:
        return ""
    s = str(val).strip()
    if len(s) >= 16 and "T" in s:
        return s[:16].replace("T", " ")
    return s[:19]


def extract_demo_filename(demo_url, deleted_slug=""):
    if demo_url:
        m = re.search(r"/([a-z0-9\-]+\.html)(?:\?.*)?$", str(demo_url), re.I)
        if m:
            return m.group(1)
    if deleted_slug:
        clean = re.sub(r"[^a-z0-9\-]+", "", str(deleted_slug).lower())
        if clean:
            return f"{clean}.html"
    return ""


def get_demo_status_and_host(lead, local_demo_files):
    demo_status_raw = str(lead.get("demoStatus") or "").strip()
    demo_url = str(lead.get("demoUrl") or "").strip()
    deleted_at = str(lead.get("demoDeletedAt") or "").strip()
    deleted_slug = str(lead.get("demoDeletedSlug") or "").strip()

    if demo_status_raw.lower() == "eliminada" or deleted_at:
        fname = extract_demo_filename("", deleted_slug)
        return "Eliminada", "Eliminada", fname, ""

    if demo_url:
        fname = extract_demo_filename(demo_url)
        if "demos.whitedogstudio.cl" in demo_url.lower():
            return "Publicada en vivo", "demos.whitedogstudio.cl", fname, demo_url
        if demo_url.startswith("/demos/") or "localhost" in demo_url.lower() or "railway" in demo_url.lower():
            return "Activa en servidor", "Servidor local / Railway", fname, demo_url
        return "Publicada en vivo", "Externa", fname, demo_url

    # Check if a matching file exists locally in public/demos/
    lead_slug = re.sub(r"[^a-z0-9]+", "-", norm_name(lead.get("name", ""))).strip("-")
    if lead_slug and f"{lead_slug}.html" in local_demo_files:
        fname = f"{lead_slug}.html"
        return "Activa en servidor", "Servidor local / Railway", fname, f"/demos/{fname}"

    return "Sin demo", "", "", ""


def get_file_mtime_str(filename):
    if not filename:
        return ""
    path = os.path.join(PUBLIC_DEMOS_DIR, filename)
    if not os.path.exists(path):
        return ""
    ts = os.path.getmtime(path)
    return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M")


def apply_status_style(cell, status_text):
    st = str(status_text or "").lower()
    if any(k in st for k in ("cerrado", "publicada en vivo", "reunión", "reunion")):
        cell.fill = FILL_GREEN
        cell.font = FONT_GREEN
    elif any(k in st for k in ("contactado", "diagnóstico", "diagnostico", "propuesta", "activa en servidor")):
        cell.fill = FILL_BLUE
        cell.font = FONT_BLUE
    elif any(k in st for k in ("candidato", "descartado", "eliminada")):
        cell.fill = FILL_RED
        cell.font = FONT_RED
    elif any(k in st for k in ("seguimiento", "por contactar")):
        cell.fill = FILL_AMBER if "seguimiento" in st else FILL_GRAY
        cell.font = FONT_AMBER if "seguimiento" in st else FONT_GRAY


def build_merged_leads():
    studio_data = load_json(STUDIO_JSON, {"leads": []})
    labs_data = load_json(LABS_JSON, {"leads": []})
    state = load_json(STATE_FILE, {"overrides": {}, "customLeads": [], "touches": []})

    overrides = state.get("overrides") or {}
    custom_leads = state.get("customLeads") or []
    touches = state.get("touches") or []

    touch_counts = {}
    touch_latest = {}
    for t in touches:
        lid = t.get("leadId")
        if not lid:
            continue
        touch_counts[lid] = touch_counts.get(lid, 0) + 1
        at = t.get("at") or t.get("createdAt") or ""
        if at and (lid not in touch_latest or at > touch_latest[lid]):
            touch_latest[lid] = at

    merged = []
    for base_lead in list(studio_data.get("leads", [])) + list(labs_data.get("leads", [])):
        item = dict(base_lead)
        ov = overrides.get(item["id"])
        if isinstance(ov, dict):
            item.update(ov)
        item["_touches"] = touch_counts.get(item["id"], 0)
        if not item.get("lastTouchAt") and touch_latest.get(item["id"]):
            item["lastTouchAt"] = touch_latest[item["id"]]
        merged.append(item)

    for cl in custom_leads:
        item = dict(cl)
        ov = overrides.get(item.get("id", ""))
        if isinstance(ov, dict):
            item.update(ov)
        lid = item.get("id", "")
        item["_touches"] = touch_counts.get(lid, 0)
        if not item.get("lastTouchAt") and touch_latest.get(lid):
            item["lastTouchAt"] = touch_latest[lid]
        merged.append(item)

    return merged, state


def recreate_sheet(wb, name):
    if name in wb.sheetnames:
        idx = wb.sheetnames.index(name)
        del wb[name]
        ws = wb.create_sheet(title=name, index=idx)
    else:
        ws = wb.create_sheet(title=name)
    return ws


def style_sheet_table(ws, headers, rows, widths, status_cols=None, link_cols=None, center_cols=None):
    status_cols = status_cols or set()
    link_cols = link_cols or set()
    center_cols = center_cols or set()

    ws.append(headers)
    ws.row_dimensions[1].height = 28
    for c_idx, _ in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=c_idx)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center" if c_idx in center_cols else "left", vertical="center", wrap_text=True)
        cell.border = CELL_BORDER

    for r_idx, row_vals in enumerate(rows, start=2):
        ws.append(row_vals)
        ws.row_dimensions[r_idx].height = 22
        zebra = ZEBRA_FILL if r_idx % 2 == 1 else WHITE_FILL
        for c_idx, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=r_idx, column=c_idx)
            cell.fill = zebra
            cell.font = BODY_FONT
            cell.border = CELL_BORDER
            cell.alignment = Alignment(
                horizontal="center" if c_idx in center_cols else "left",
                vertical="center",
                wrap_text=False,
            )
            if c_idx in status_cols:
                apply_status_style(cell, val)
            if c_idx in link_cols and isinstance(val, str) and val.startswith("http"):
                cell.hyperlink = val
                cell.font = LINK_FONT

    ws.freeze_panes = "A2"
    last_col = get_column_letter(len(headers))
    ws.auto_filter.ref = f"A1:{last_col}{max(1, len(rows) + 1)}"

    for c_idx, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(c_idx)].width = w


def sync_studio_leads_sheet(ws, merged):
    status_by_id = {l["id"]: l.get("status", "") for l in merged if l.get("unit") == "studio"}
    status_by_name = {norm_name(l.get("name", "")): l.get("status", "") for l in merged if l.get("unit") == "studio"}

    for r in range(5, 30):
        idx = r - 4
        lid = f"studio-{idx:02d}"
        name_val = str(ws.cell(r, 2).value or "").split("\n")[0]
        new_status = status_by_id.get(lid) or status_by_name.get(norm_name(name_val))
        if new_status:
            ws.cell(r, 14).value = new_status


def load_photo_manifests():
    """
    Read DEMOS Y STOCK/<slug>/sources.json manifests.
    Returns dict keyed by slug -> manifest dict.
    """
    manifests = {}
    if not os.path.isdir(DEMOS_STOCK_DIR):
        return manifests
    for entry in sorted(os.listdir(DEMOS_STOCK_DIR)):
        folder = os.path.join(DEMOS_STOCK_DIR, entry)
        if not os.path.isdir(folder):
            continue
        manifest_path = os.path.join(folder, "sources.json")
        if os.path.exists(manifest_path):
            try:
                with open(manifest_path, encoding="utf-8") as f:
                    data = json.load(f)
                slug = str(data.get("slug") or entry).strip()
                manifests[slug] = data
            except Exception:
                continue
    return manifests


def fmt_envato_field(asset):
    item_id = asset.get("envatoItemId")
    lic_id = asset.get("envatoLicenseId")
    if item_id or lic_id:
        return f"Item: {item_id or '—'} | Licencia: {lic_id or '—'}"
    return "Pendiente (listo para Envato Elements MCP)"


def sync_photo_sources_sheet(ws, manifests, merged):
    """
    Preserve the 50 original curated rows (rows 5..54) untouched.
    Idempotently append/update [AUTO] rows underneath from DEMOS Y STOCK/*/sources.json.
    If a previously recorded [AUTO] row belongs to a lead marked 'Eliminada', keep it as history
    with status 'Demo eliminada'.
    """
    # Ensure H4 / I4 headers exist for Envato + Sync tag
    h4 = ws.cell(row=4, column=8)
    i4 = ws.cell(row=4, column=9)
    if not h4.value:
        h4.value = "Envato Elements (Item / Licencia)"
        h4.fill = HEADER_FILL
        h4.font = HEADER_FONT
        h4.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        h4.border = CELL_BORDER
        ws.column_dimensions["H"].width = 34
    if not i4.value:
        i4.value = "Notas / Estado Sync"
        i4.fill = HEADER_FILL
        i4.font = HEADER_FONT
        i4.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        i4.border = CELL_BORDER
        ws.column_dimensions["I"].width = 36

    # Map existing [AUTO] rows by (slug, filename) so re-runs are 100% idempotent
    auto_row_by_key = {}
    max_num = 50
    deleted_slugs = set()
    deleted_names = set()
    for lead in merged:
        if str(lead.get("demoStatus") or "").lower() == "eliminada" or lead.get("demoDeletedAt"):
            if lead.get("demoDeletedSlug"):
                deleted_slugs.add(str(lead["demoDeletedSlug"]).lower())
            if lead.get("name"):
                deleted_names.add(norm_name(lead["name"]))

    for r in range(5, ws.max_row + 1):
        num_val = ws.cell(r, 1).value
        if isinstance(num_val, (int, float)) and int(num_val) > max_num:
            max_num = int(num_val)
        note_val = str(ws.cell(r, 9).value or "")
        if "[AUTO]" in note_val:
            m = re.search(r"key=([^|\s]+)", note_val)
            if m:
                key_str = m.group(1)
                auto_row_by_key[key_str] = r
                slug_part = key_str.split(":", 1)[0].lower()
                name_part = norm_name(ws.cell(r, 2).value or "")
                if slug_part in deleted_slugs or name_part in deleted_names:
                    ws.cell(r, 9).value = f"[AUTO] key={key_str} | Demo eliminada"
                    ws.cell(r, 9).fill = FILL_RED
                    ws.cell(r, 9).font = FONT_RED

    added_or_updated = 0
    for slug, manifest in sorted(manifests.items()):
        name = str(manifest.get("name") or slug)
        demo_url = str(manifest.get("demoUrl") or "")
        if demo_url.startswith("/demos/"):
            demo_url = f"http://localhost:4321{demo_url}"
        assets = manifest.get("assets") or []
        is_deleted = (slug.lower() in deleted_slugs) or (norm_name(name) in deleted_names)
        status_note = "Demo eliminada" if is_deleted else "Activa"

        for asset in assets:
            fname = str(asset.get("filename") or asset.get("url") or "asset")
            role = str(asset.get("role") or "imagen").capitalize()
            source = str(asset.get("source") or manifest.get("stockProvider") or "Catálogo verificado")
            lic = str(asset.get("licenseStatus") or "Verificada libre de fotos personales")
            origin = str(asset.get("url") or f"DEMOS Y STOCK/{slug}/stock/{fname}")
            envato_str = fmt_envato_field(asset)
            key_str = f"{slug}:{fname}"
            note_tag = f"[AUTO] key={key_str} | {status_note}"

            if key_str in auto_row_by_key:
                row_idx = auto_row_by_key[key_str]
            else:
                max_num += 1
                row_idx = ws.max_row + 1
                ws.cell(row_idx, 1).value = max_num
                auto_row_by_key[key_str] = row_idx

            vals = [
                ws.cell(row_idx, 1).value,
                name,
                demo_url,
                f"{role} · {fname}",
                source,
                lic,
                origin,
                envato_str,
                note_tag,
            ]
            for c_idx, v in enumerate(vals, start=1):
                cell = ws.cell(row_idx, c_idx)
                cell.value = v
                cell.font = BODY_FONT
                cell.fill = ZEBRA_FILL if row_idx % 2 == 1 else WHITE_FILL
                cell.border = CELL_BORDER
                cell.alignment = Alignment(horizontal="center" if c_idx == 1 else "left", vertical="center")
                if c_idx in (3, 7) and isinstance(v, str) and v.startswith("http"):
                    cell.hyperlink = v
                    cell.font = LINK_FONT
                if c_idx == 9 and is_deleted:
                    cell.fill = FILL_RED
                    cell.font = FONT_RED
            added_or_updated += 1

    return added_or_updated


def main():
    if not os.path.exists(EXCEL_PATH):
        print(json.dumps({"ok": False, "skipped": True, "reason": "Excel file not found on disk"}, ensure_ascii=False))
        return

    merged, _ = build_merged_leads()
    manifests = load_photo_manifests()

    local_demo_files = set()
    if os.path.isdir(PUBLIC_DEMOS_DIR):
        for fn in os.listdir(PUBLIC_DEMOS_DIR):
            if fn.endswith(".html") and not fn.startswith("analisis-"):
                local_demo_files.add(fn)

    wb = openpyxl.load_workbook(EXCEL_PATH)

    # 1. Sync column N 'Estado' on original Leads sheet (preserving all styles/hyperlinks/validations)
    if "Leads" in wb.sheetnames:
        sync_studio_leads_sheet(wb["Leads"], merged)

    # 2. Build Sheet 4: Registro Plataforma (Sync)
    sync_headers = [
        "ID", "Unidad", "Nombre", "Rubro", "Comuna", "Estado",
        "Contactado", "Último Contacto", "Próximo Seguimiento", "Gestiones",
        "Estado Demo Web", "Link Demo Web", "Archivo Demo",
        "Fecha Eliminación Demo", "Link Presentación", "Notas",
    ]
    sync_widths = [24, 10, 32, 24, 18, 18, 12, 18, 18, 10, 18, 42, 28, 18, 42, 36]
    sync_rows = []

    demo_rows = []
    matched_demo_files = set()
    contacted_count = 0
    active_demos_count = 0
    deleted_demos_count = 0

    for lead in merged:
        unit_label = "Labs" if lead.get("unit") == "labs" else "Studio"
        status = str(lead.get("status") or "Por contactar")
        touches_n = int(lead.get("_touches") or 0)
        last_touch = fmt_dt(lead.get("lastTouchAt"))
        next_fu = fmt_dt(lead.get("nextFollowUpAt"))
        contacted = (status != "Por contactar") or bool(last_touch) or (touches_n > 0)
        if contacted:
            contacted_count += 1

        demo_status, host, fname, demo_url = get_demo_status_and_host(lead, local_demo_files)
        if fname:
            matched_demo_files.add(fname)
        deleted_at = fmt_dt(lead.get("demoDeletedAt"))
        deck_url = str(lead.get("deckPublicUrl") or "")
        notes = re.sub(r"\s+", " ", str(lead.get("notes") or "")).strip()

        slug_guess = fname[:-5] if fname.endswith(".html") else str(lead.get("demoDeletedSlug") or "")
        manifest = manifests.get(slug_guess)
        stock_folder = str(lead.get("demoStockFolder") or (f"DEMOS Y STOCK/{slug_guess}" if manifest else ""))
        if demo_status == "Eliminada":
            stock_folder = f"{stock_folder} (eliminada)" if stock_folder else ""
        if manifest and manifest.get("assets"):
            photo_summary = f"{len(manifest['assets'])} activos · {manifest.get('stockProvider', 'Catálogo verificado')}"
        else:
            photo_summary = str(lead.get("photoSources") or "")

        sync_rows.append([
            lead.get("id", ""),
            unit_label,
            lead.get("name", ""),
            lead.get("category", ""),
            lead.get("comuna", ""),
            status,
            "Sí" if contacted else "No",
            last_touch,
            next_fu,
            touches_n,
            demo_status,
            demo_url,
            fname,
            deleted_at,
            deck_url,
            notes,
        ])

        if demo_status != "Sin demo":
            if demo_status == "Eliminada":
                deleted_demos_count += 1
                cleanup = "Ya eliminada"
            else:
                active_demos_count += 1
                cleanup = "Candidato a borrar" if status == "Descartado" else "En seguimiento"

            demo_rows.append([
                unit_label,
                lead.get("name", ""),
                lead.get("comuna", ""),
                status,
                demo_status,
                host,
                fname,
                stock_folder,
                photo_summary,
                demo_url,
                get_file_mtime_str(fname) or fmt_dt(lead.get("updatedAt")),
                deleted_at,
                cleanup,
            ])

    # Include any orphaned demo HTML files present in public/demos/
    for fn in sorted(local_demo_files - matched_demo_files):
        active_demos_count += 1
        slug_orphan = fn[:-5]
        manifest = manifests.get(slug_orphan)
        pretty_name = slug_orphan.replace("-", " ").title()
        stock_folder = f"DEMOS Y STOCK/{slug_orphan}" if manifest else ""
        photo_summary = (
            f"{len(manifest['assets'])} activos · {manifest.get('stockProvider', 'Catálogo verificado')}"
            if (manifest and manifest.get("assets"))
            else ""
        )
        demo_rows.append([
            "Sin asignar",
            pretty_name,
            "",
            "Sin vincular",
            "Activa en servidor",
            "Servidor local / Railway",
            fn,
            stock_folder,
            photo_summary,
            f"/demos/{fn}",
            get_file_mtime_str(fn),
            "",
            "En seguimiento",
        ])

    # 3. Sync Sheet 3: Fuentes de Fotos (preserve 50 original curated rows, append/update [AUTO])
    auto_photo_rows = 0
    if SHEET_PHOTOS in wb.sheetnames:
        auto_photo_rows = sync_photo_sources_sheet(wb[SHEET_PHOTOS], manifests, merged)

    ws_sync = recreate_sheet(wb, SHEET_SYNC)
    style_sheet_table(
        ws_sync,
        sync_headers,
        sync_rows,
        sync_widths,
        status_cols={6, 11},
        link_cols={12, 15},
        center_cols={2, 7, 10},
    )

    # 4. Build Sheet 5: Control Demos Web
    demo_headers = [
        "Unidad", "Nombre", "Comuna", "Estado Comercial", "Estado Demo Web",
        "Alojamiento", "Archivo", "Carpeta Demo / Stock", "Fuentes de Fotos",
        "URL", "Fecha Creación/Modificación", "Fecha Eliminación", "Sugerencia Limpieza",
    ]
    demo_widths = [12, 30, 18, 18, 18, 22, 28, 30, 38, 42, 22, 18, 20]
    ws_demos = recreate_sheet(wb, SHEET_DEMOS)
    style_sheet_table(
        ws_demos,
        demo_headers,
        demo_rows,
        demo_widths,
        status_cols={4, 5, 13},
        link_cols={10},
        center_cols={1},
    )

    # Atomic write in same directory
    excel_dir = os.path.dirname(EXCEL_PATH)
    fd, tmp_path = tempfile.mkstemp(prefix=".sync_wds_", suffix=".xlsx", dir=excel_dir)
    os.close(fd)
    try:
        wb.save(tmp_path)
        os.replace(tmp_path, EXCEL_PATH)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise

    summary = {
        "ok": True,
        "totalLeads": len(merged),
        "contactedCount": contacted_count,
        "activeDemosCount": active_demos_count,
        "deletedDemosCount": deleted_demos_count,
        "manifestsCount": len(manifests),
        "autoPhotoRows": auto_photo_rows,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
