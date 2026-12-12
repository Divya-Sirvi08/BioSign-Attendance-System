import io, csv
from datetime import datetime, timezone, timedelta
from report_register import register

def render_themed(payload):
    from datetime import datetime, timezone, timedelta
    from report_register import register


    rows = payload["rows"]
    sessions_meta = payload.get("sessions") or []
    mode = payload["mode"]
    month = payload.get("month") or None
    fmt = payload["fmt"]
    title = payload["title"]
    subtitle = payload["subtitle"]
    theme_key = "eucalyptus" if payload.get("theme") == "eucalyptus" else "lavender"

    THEMES = {
        "lavender": {
            "name": "Lavender Elegance",
            "primary": "5B2D6E",
            "accent_text": "4A2159",
            "stripe": "F6F1F8",
            "kpi_bg": "EFE2F5",
            "present_bg": "DFF2E8",
            "absent_bg": "FBE1E5",
            "unfinalized_bg": "FFF0CB",
        },
        "eucalyptus": {
            "name": "Eucalyptus Breeze",
            "primary": "3D7468",
            "accent_text": "24544A",
            "stripe": "EEF5F6",
            "kpi_bg": "D4EADF",
            "present_bg": "D9F0E4",
            "absent_bg": "FBE1E5",
            "unfinalized_bg": "FFF0CB",
        },
    }
    T = THEMES[theme_key]

    def to_ist(iso_str):
        return datetime.fromisoformat(iso_str.replace("Z", "+00:00")).astimezone(timezone(timedelta(hours=5, minutes=30)))

    filtered_rows = [r for r in rows if mode != "monthly" or to_ist(r["date"]).strftime("%Y-%m") == month]
    headers, values = register(rows, mode, month)

    session_ids = sorted({r["session_id"] for r in filtered_rows})
    sessions_by_id = {s["id"]: s for s in sessions_meta}
    period_sessions = [sessions_by_id[sid] for sid in session_ids if sid in sessions_by_id]

    total_p = sum(r[-4] for r in values) if values else 0
    total_a = sum(r[-3] for r in values) if values else 0
    total_u = sum(r[-2] for r in values) if values else 0
    finalized_total = total_p + total_a
    all_records = finalized_total + total_u

    overall_pct = f"{round(100 * total_p / finalized_total, 1)}%" if finalized_total else "N/A"
    finalization_pct = f"{round(100 * finalized_total / all_records, 1)}%" if all_records else "0%"
    eligible_count = sum(1 for r in values if isinstance(r[-1], (int, float)) and r[-1] >= 85)
    at_risk_count = sum(1 for r in values if isinstance(r[-1], (int, float)) and r[-1] < 85)

    est_values = [s.get("estimated_headcount") for s in period_sessions if s.get("estimated_headcount") is not None]
    avg_est = f"{round(sum(est_values) / len(est_values), 1)}" if est_values else "N/A"
    conf_values = [s.get("confirmed_count") for s in period_sessions if s.get("confirmed_count") is not None]
    avg_conf = f"{round(sum(conf_values) / len(conf_values), 1)}" if conf_values else "N/A"

    kpis = [
        ("Sessions Conducted", str(len(session_ids))),
        ("Students Tracked", str(len(values))),
        ("Class Attendance %", overall_pct),
        ("Finalization Rate", finalization_pct),
        ("Eligible (>= 85%)", str(eligible_count)),
        ("At Risk (< 85%)", str(at_risk_count)),
        ("Avg Est. Headcount", avg_est),
        ("Avg Confirmed Headcount", avg_conf),
    ]

    def safe(v):
        return "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v

    if fmt == "csv":
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow([title])
        w.writerow([safe(subtitle)])
        w.writerow(["Theme", T["name"]])
        w.writerow([])
        w.writerow(["Key Performance Indicator", "Value"])
        for k, v in kpis:
            w.writerow([k, v])
        w.writerow([])
        w.writerow(headers)
        w.writerows([[safe(v) for v in r] for r in values])
        content = out.getvalue().encode("utf-8-sig")
        mime = "text/csv"
    elif fmt == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter

        wb = Workbook()
        ws = wb.active
        ws.title = "Attendance"
        ws.append([title])
        ws["A1"].font = Font(size=14, bold=True, color=T["primary"])
        ws.append([safe(subtitle) + f" | Theme: {T['name']}"])
        ws["A2"].font = Font(size=10, color=T["accent_text"])
        ws.append([])

        # KPI summary block (rows 4-7)
        ws.append(["Key Performance Indicators"])
        ws["A4"].font = Font(size=11, bold=True, color=T["primary"])
        ws.append([k for k, _ in kpis])
        ws.append([v for _, v in kpis])
        for col_idx in range(1, len(kpis) + 1):
            lbl_cell = ws.cell(row=5, column=col_idx)
            val_cell = ws.cell(row=6, column=col_idx)
            lbl_cell.fill = PatternFill("solid", fgColor=T["kpi_bg"])
            lbl_cell.font = Font(size=9, bold=True, color=T["accent_text"])
            lbl_cell.alignment = Alignment(horizontal="center", wrap_text=True)
            val_cell.fill = PatternFill("solid", fgColor=T["stripe"])
            val_cell.font = Font(size=12, bold=True, color=T["primary"])
            val_cell.alignment = Alignment(horizontal="center")

        ws.append([])
        header_row = 8
        ws.append(headers)
        for r in values:
            ws.append([safe(v) for v in r])

        ws.freeze_panes = "C9"
        ws.auto_filter.ref = f"A{header_row}:{get_column_letter(len(headers))}{ws.max_row}"
        for c in ws[header_row]:
            c.fill = PatternFill("solid", fgColor=T["primary"])
            c.font = Font(color="FFFFFF", bold=True)
            c.alignment = Alignment(wrap_text=True)

        col_count = max(len(headers), len(kpis))
        for i in range(1, col_count + 1):
            ws.column_dimensions[get_column_letter(i)].width = 20 if i == 1 else 26 if i == 2 else 17

        for ri, row in enumerate(ws.iter_rows(min_row=header_row + 1)):
            for ci, c in enumerate(row):
                if ci >= 2:
                    color = {
                        "P": T["present_bg"],
                        "A": T["absent_bg"],
                        "U": T["unfinalized_bg"],
                    }.get(c.value)
                    if color:
                        c.fill = PatternFill("solid", fgColor=color)
                    elif ri % 2 == 1:
                        c.fill = PatternFill("solid", fgColor=T["stripe"])
                elif ri % 2 == 1:
                    c.fill = PatternFill("solid", fgColor=T["stripe"])

        out = io.BytesIO()
        wb.save(out)
        content = out.getvalue()
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        from xml.sax.saxutils import escape
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        out = io.BytesIO()
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "bioTitle",
            parent=styles["Title"],
            textColor=colors.HexColor("#" + T["primary"]),
            fontName="Helvetica-Bold",
        )
        h2_style = ParagraphStyle(
            "bioH2",
            parent=styles["Heading2"],
            textColor=colors.HexColor("#" + T["accent_text"]),
        )
        body = ParagraphStyle("cell", fontSize=8, leading=10)
        head = ParagraphStyle("head", parent=body, textColor=colors.white, fontName="Helvetica-Bold")
        kpi_lbl = ParagraphStyle("kpiLbl", fontSize=7.5, leading=9, textColor=colors.HexColor("#" + T["accent_text"]), fontName="Helvetica-Bold")
        kpi_val = ParagraphStyle("kpiVal", fontSize=11, leading=13, textColor=colors.HexColor("#" + T["primary"]), fontName="Helvetica-Bold")

        kpi_table_data = [
            [Paragraph(escape(k), kpi_lbl) for k, _ in kpis],
            [Paragraph(escape(v), kpi_val) for _, v in kpis],
        ]
        kpi_table = Table(kpi_table_data, colWidths=[98] * len(kpis))
        kpi_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#" + T["kpi_bg"])),
            ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#" + T["stripe"])),
            ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#" + T["primary"])),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.white),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ]))

        story = []
        middle = list(range(2, len(headers) - 4))
        chunks = [middle[i : i + 9] for i in range(0, len(middle), 9)] or [[]]
        for i, chunk in enumerate(chunks):
            if i:
                story.append(PageBreak())
            story.extend([
                Paragraph("BioSign Attendance", title_style),
                Paragraph(escape(title), h2_style),
                Paragraph(escape(subtitle), styles["Normal"]),
                Spacer(1, 8),
            ])
            if i == 0:
                story.extend([kpi_table, Spacer(1, 10)])
            indices = [0, 1] + chunk + list(range(len(headers) - 4, len(headers)))
            data = [[Paragraph(escape(str(headers[j])), head) for j in indices]] + [
                [Paragraph(escape(str(r[j])), body) for j in indices] for r in values
            ]
            widths = [86, 128] + [46] * len(chunk) + [40, 40, 40, 54]
            t = Table(data, colWidths=widths, repeatRows=1)
            commands = [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#" + T["primary"])),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#" + T["stripe"])]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("LINEBELOW", (0, 0), (-1, 0), 1, colors.HexColor("#" + T["primary"])),
            ]
            for ri, r in enumerate(values, 1):
                for ci, j in enumerate(indices[2:], 2):
                    v = r[j]
                    color = {
                        "P": "#" + T["present_bg"],
                        "A": "#" + T["absent_bg"],
                        "U": "#" + T["unfinalized_bg"],
                    }.get(v)
                    if j == len(headers) - 1 and isinstance(v, (int, float)):
                        color = "#" + T["present_bg"] if v >= 85 else "#" + T["absent_bg"]
                    if color:
                        commands.append(("BACKGROUND", (ci, ri), (ci, ri), colors.HexColor(color)))
            t.setStyle(TableStyle(commands))
            story.extend([
                t,
                Spacer(1, 10),
                Paragraph("P = Present | A = Absent | U = Unfinalized | Attendance % excludes U. Totals count sessions, not unique days.", styles["Normal"]),
                Spacer(1, 12),
                Paragraph("Faculty signature: __________________", styles["Normal"]),
            ])
            if not values:
                story.append(Paragraph("No attendance records for this period.", styles["Normal"]))

        def footer(c, d):
            c.setFont("Helvetica", 8)
            c.setFillColor(colors.HexColor("#" + T["accent_text"]))
            c.drawString(28, 18, f"BioSign ({T['name']}) | " + datetime.now().strftime("%d %b %Y"))
            c.drawRightString(813, 18, f"Page {d.page}")

        SimpleDocTemplate(
            out,
            pagesize=landscape(A4),
            leftMargin=18,
            rightMargin=18,
            topMargin=24,
            bottomMargin=32,
        ).build(story, onFirstPage=footer, onLaterPages=footer)
        content = out.getvalue()
        mime = "application/pdf"

    return content, mime
