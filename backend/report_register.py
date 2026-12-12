from datetime import datetime, timezone, timedelta
from collections import Counter, defaultdict
import io, csv


def register(rows, mode, month):
    def local(r): return datetime.fromisoformat(r['date'].replace('Z','+00:00')).astimezone(timezone(timedelta(hours=5,minutes=30)))
    rows=[r for r in rows if mode!='monthly' or local(r).strftime('%Y-%m')==month]
    sessions=sorted({(local(r),r['session_id']) for r in rows})
    months=sorted({d.strftime('%Y-%m') for d,_ in sessions})
    counts=Counter(d.date() for d,_ in sessions); seq=Counter(); labels=[]
    for d,s in sessions:
        seq[d.date()]+=1; labels.append(d.strftime('%d %b')+(f' S{seq[d.date()]}' if counts[d.date()]>1 else ''))
    keys=[s for _,s in sessions]; lookup={(r['student_id'],r['session_id']):{'present':'P','absent':'A'}.get(r['final_status'],'U') for r in rows}
    students={r['student_id']:(r['roll_number'],r['name']) for r in rows}
    headers=['USN','Student name']+(labels if mode=='monthly' else [f'{m} {x}' for m in months for x in ('P','A','U')])+['Total P','Total A','Total U','Attendance %']
    values=[]
    for sid,(roll,name) in sorted(students.items(),key=lambda x:x[1]):
        statuses=[lookup.get((sid,k),'—') for k in keys]; c=Counter(statuses)
        cells=statuses if mode=='monthly' else [sum(v==x and d.strftime('%Y-%m')==m for (d,_),v in zip(sessions,statuses)) for m in months for x in ('P','A','U')]
        values.append([roll,name,*cells,c['P'],c['A'],c['U'],round(100*c['P']/(c['P']+c['A']),1) if c['P']+c['A'] else 'N/A'])
    return headers,values


def render(headers,values,fmt,title,subtitle):
    def safe(v): return "'"+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')) else v
    if fmt=='csv':
        out=io.StringIO(); w=csv.writer(out); w.writerow(headers); w.writerows([[safe(v) for v in r] for r in values]); return out.getvalue().encode('utf-8-sig'),'text/csv'
    out=io.BytesIO()
    if fmt=='xlsx':
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment
        from openpyxl.utils import get_column_letter
        wb=Workbook(); ws=wb.active; ws.title='Attendance'; ws.append([title]); ws.append([safe(subtitle)]); ws.append(headers)
        for r in values: ws.append([safe(v) for v in r])
        ws.freeze_panes='C4'; ws.auto_filter.ref=f'A3:{get_column_letter(len(headers))}{ws.max_row}'
        for c in ws[3]: c.fill=PatternFill('solid',fgColor='58365F'); c.font=Font(color='FFFFFF',bold=True); c.alignment=Alignment(wrap_text=True)
        for i in range(1,len(headers)+1): ws.column_dimensions[get_column_letter(i)].width=19 if i==1 else 28 if i==2 else 15
        for row in ws.iter_rows(min_row=4):
            for c in row[2:]:
                color={'P':'DDF2E5','A':'FBE1E5','U':'FFF0CB'}.get(c.value)
                if color: c.fill=PatternFill('solid',fgColor=color)
        wb.save(out); return out.getvalue(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from xml.sax.saxutils import escape
    styles=getSampleStyleSheet(); body=ParagraphStyle('cell',fontSize=8,leading=10); head=ParagraphStyle('head',parent=body,textColor=colors.white,fontName='Helvetica-Bold'); story=[]
    middle=list(range(2,len(headers)-4)); chunks=[middle[i:i+9] for i in range(0,len(middle),9)] or [[]]
    for i,chunk in enumerate(chunks):
        if i: story.append(PageBreak())
        story.extend([Paragraph('BioSign Attendance',styles['Title']),Paragraph(escape(title),styles['Heading2']),Paragraph(escape(subtitle),styles['Normal']),Spacer(1,12)])
        indices=[0,1]+chunk+list(range(len(headers)-4,len(headers)))
        data=[[Paragraph(escape(str(headers[j])),head) for j in indices]]+[[Paragraph(escape(str(r[j])),body) for j in indices] for r in values]
        widths=[86,128]+[46]*len(chunk)+[40,40,40,54]
        t=Table(data,colWidths=widths,repeatRows=1); commands=[('BACKGROUND',(0,0),(-1,0),colors.HexColor('#58365F')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F6F1F8')]),('VALIGN',(0,0),(-1,-1),'MIDDLE'),('BOTTOMPADDING',(0,0),(-1,-1),7),('TOPPADDING',(0,0),(-1,-1),7),('LINEBELOW',(0,0),(-1,0),1,colors.HexColor('#58365F'))]
        for ri,r in enumerate(values,1):
            for ci,j in enumerate(indices[2:],2):
                v=r[j]; color={'P':'#DDF2E5','A':'#FBE1E5','U':'#FFF0CB'}.get(v)
                if j==len(headers)-1 and isinstance(v,(int,float)): color='#DDF2E5' if v>=85 else '#FBE1E5'
                if color: commands.append(('BACKGROUND',(ci,ri),(ci,ri),colors.HexColor(color)))
        t.setStyle(TableStyle(commands)); story.extend([t,Spacer(1,12),Paragraph('P = Present | A = Absent | U = Unfinalized | Attendance % excludes U. Totals count sessions, not unique days.',styles['Normal']),Spacer(1,15),Paragraph('Faculty signature: __________________',styles['Normal'])])
        if not values: story.append(Paragraph('No attendance records for this period.',styles['Normal']))
    def footer(c,d): c.setFont('Helvetica',8); c.drawString(28,18,'BioSign | '+datetime.now().strftime('%d %b %Y')); c.drawRightString(813,18,f'Page {d.page}')
    SimpleDocTemplate(out,pagesize=landscape(A4),leftMargin=18,rightMargin=18,topMargin=24,bottomMargin=32).build(story,onFirstPage=footer,onLaterPages=footer)
    return out.getvalue(),'application/pdf'
