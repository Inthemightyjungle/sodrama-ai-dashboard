"""Builds js/template.js: the two styled Excel files the app fills in. Run it only to change how they look.
   python3 tools/build_template.py   (needs openpyxl)
   One is HR's workbook with charts and dropdowns, the other is the short file staff send to HR."""
import os
import base64, json, re, zipfile, io
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.chart.text import RichText
from openpyxl.drawing.text import Paragraph, ParagraphProperties, CharacterProperties, Font as DFont
from openpyxl.drawing.line import LineProperties
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter as L

wb=Workbook(); S=wb.active; S.title='Summary'
E=wb.create_sheet('By event'); P=wb.create_sheet('By department'); R=wb.create_sheet('Requests'); K=wb.create_sheet('Trip feedback'); W=wb.create_sheet('Scoring'); X=wb.create_sheet('Lists')
F='Arial'; INK='000000'; GREY='595F69'
thin=Side(style='thin',color='D9DEE5'); box=Border(bottom=thin)
yellow=PatternFill('solid',fgColor='FFFF99'); black=PatternFill('solid',fgColor='000000'); pale=PatternFill('solid',fgColor='EEF2F6')
def st(font=None,fill=None,al=None,nf=None,bd=None): return dict(font=font or Font(name=F,size=10),fill=fill,al=al,nf=nf,bd=bd)
top=Alignment(vertical='top',horizontal='left',indent=1); wrap=Alignment(vertical='top',horizontal='left',wrap_text=True,indent=1); # a small indent keeps words clear of the number beside them
right=Alignment(vertical='top',horizontal='right'); mid=Alignment(vertical='center')
B=Font(name=F,size=10,bold=True)
styles={
 'title':st(Font(name=F,size=20,bold=True)), 'sub':st(Font(name=F,size=10,color=GREY)),
 'h2':st(Font(name=F,size=12,bold=True)),
 'head':st(Font(name=F,size=10,bold=True,color='FFFFFF'),black,Alignment(vertical='center',horizontal='left',wrap_text=True,indent=1)),
 'headr':st(Font(name=F,size=10,bold=True,color='FFFFFF'),black,Alignment(vertical='center',horizontal='right',wrap_text=True)),
 'headc':st(Font(name=F,size=10,bold=True,color='FFFFFF'),black,Alignment(vertical='center',horizontal='center',wrap_text=True)),
 'text':st(al=top,bd=box), 'wrap':st(al=wrap,bd=box), 'bold':st(B,al=top,bd=box),
 'int':st(al=right,nf='#,##0',bd=box), 'intb':st(B,al=right,nf='#,##0',bd=box), 'grid':st(al=Alignment(vertical='top',horizontal='center'),nf='0;-0;"";@',bd=box),
 'money':st(al=right,nf='#,##0;(#,##0);"-"',bd=box), 'moneyb':st(B,al=right,nf='#,##0;(#,##0);"-"',bd=box),
 'date':st(al=Alignment(vertical='top',horizontal='left',indent=1),nf='d mmm yyyy',bd=box), 'pct':st(al=right,nf='0%',bd=box),
 'input':st(Font(name=F,size=11,bold=True,color='0000FF'),yellow,Alignment(vertical='center'),bd=Border(left=thin,right=thin,top=thin,bottom=thin)),
 'inputn':st(Font(name=F,size=11,bold=True,color='0000FF'),yellow,Alignment(vertical='center',horizontal='right'),'0',Border(left=thin,right=thin,top=thin,bottom=thin)),
 'status':st(Font(name=F,size=10,bold=True,color='0000FF'),yellow,top,bd=box),
 'label':st(Font(name=F,size=10,color=GREY),al=mid), 'kpi':st(Font(name=F,size=16,bold=True),al=Alignment(vertical='center',horizontal='left'),nf='"S$"#,##0'), 'kpin':st(Font(name=F,size=16,bold=True),al=Alignment(vertical='center',horizontal='left'),nf='#,##0'),
 'tot':st(B,pale,Alignment(vertical='center',horizontal='left',indent=1)), 'totn':st(B,pale,Alignment(vertical='center',horizontal='right'),'#,##0'), 'totg':st(B,pale,Alignment(vertical='center',horizontal='center'),'0'),
 'plain':st(al=mid),
 'starb':st(B,al=Alignment(vertical='top',horizontal='center'),nf='0.0',bd=box), 'tots':st(B,pale,Alignment(vertical='center',horizontal='center'),'0.0'),
}
# one sample cell per style; the app replaces this sheet's rows, so only the style numbers matter
for i,(k,v) in enumerate(styles.items(),1):
    c=X.cell(i,1,k); c.font=v['font']
    if v['fill']: c.fill=v['fill']
    if v['al']: c.alignment=v['al']
    if v['nf']: c.number_format=v['nf']
    if v['bd']: c.border=v['bd']

def widths(ws,ws_w):
    for i,w in enumerate(ws_w,1): ws.column_dimensions[L(i)].width=w
widths(S,[20,30,3,20,17,3,20,17,3,20,17]); widths(E,[36,18,13,13,11,10,13,10]+[13]*20)
widths(P,[22,11,10,14,14,14,14,12,60]); widths(R,[13,34,16,16,11,13,13,9,18,9,38]+[11]*9+[12,13,9]+[11]*5+[12,13,34,30,34,60,10,40,13,10,12])
widths(K,[34,16,11,13,13,18,12,12,10,14,14,24,64,13]); widths(W,[24,12,12,70]); widths(X,[22,22,40,22,16,4,22,40])
for ws in (S,E,P,R,K,W): ws.sheet_view.showGridLines=False
E.freeze_panes='B6'; R.freeze_panes='C6'; P.freeze_panes='B6'; K.freeze_panes='B6'
E.auto_filter.ref='A5:H6'; R.auto_filter.ref='A5:AM6'; P.auto_filter.ref='A5:I6'; K.auto_filter.ref='A5:N6'
X.sheet_state='hidden'
for ws in (S,E,P,R,K,W):
    ws.page_setup.orientation='landscape'; ws.page_setup.fitToWidth=1; ws.page_setup.fitToHeight=0; ws.sheet_properties.pageSetUpPr.fitToPage=True

def dv(ws,f,sq,msg):
    d=DataValidation(type='list',formula1=f,allow_blank=False,showErrorMessage=True); d.error='Pick one from the list.'; d.errorTitle='Not on the list'; d.prompt=msg; d.promptTitle='Filter' if ws is S else 'Status'; d.showInputMessage=True; d.add(sq); ws.add_data_validation(d)
dv(S,'Lists!$A$2:$A$9001','B4','Pick a department. Every number and chart follows.')
dv(S,'Lists!$B$2:$B$9002','B5','Pick a destination.')
dv(S,'Lists!$C$2:$C$9003','B6','Pick an event.')
dv(S,'Lists!$D$2:$D$7','B7','Pick a status.')
dv(R,'Lists!$E$2:$E$5','A6:A1000','Approve, hold or decline here. Totals update by themselves.')

good=PatternFill('solid',bgColor='D8F0DC'); hold=PatternFill('solid',bgColor='FFE9B8'); bad=PatternFill('solid',bgColor='F9D3D0'); new=PatternFill('solid',bgColor='FFFF99'); hit=PatternFill('solid',bgColor='CFE2FA')
for t,f in (('Approved',good),('On hold',hold),('Declined',bad)): R.conditional_formatting.add('A6:A1000',FormulaRule(formula=[f'$A6="{t}"'],fill=f,stopIfTrue=True))
R.conditional_formatting.add('W6:W1000',FormulaRule(formula=['AND(ISNUMBER($W6),$W6>=75)'],fill=hit))
E.conditional_formatting.add('I6:AB1000',FormulaRule(formula=['AND(ISNUMBER(I6),I6>0)'],fill=hit))

for t,f in (('AND(ISNUMBER(G6),G6>=4)',good),('AND(ISNUMBER(G6),G6<=2)',bad)): K.conditional_formatting.add('G6:I1000',FormulaRule(formula=[t],fill=f))

def chart(title,vals,cats,anchor,horizontal,w,h):
    c=BarChart(); c.type='bar' if horizontal else 'col'; c.style=10; c.title=title; c.width=w; c.height=h; c.gapWidth=55
    c.add_data(Reference(S,range_string=vals),titles_from_data=False); c.set_categories(Reference(S,range_string=cats))
    s=c.series[0]; s.graphicalProperties=GraphicalProperties(solidFill='257DE0'); s.graphicalProperties.line=LineProperties(noFill=True)
    c.legend=None; c.roundedCorners=False; c.title.overlay=False
    cp=CharacterProperties(sz=900,solidFill='404650',latin=DFont(typeface=F)); tx=RichText(p=[Paragraph(pPr=ParagraphProperties(defRPr=cp),endParaRPr=cp)])
    for a in (c.x_axis,c.y_axis): a.delete=False; a.txPr=tx
    c.title.tx.rich.p[0].pPr=ParagraphProperties(defRPr=CharacterProperties(sz=1200,b=True,solidFill='000000',latin=DFont(typeface=F)))
    for r in c.title.tx.rich.p[0].r: r.rPr=CharacterProperties(sz=1200,b=True,solidFill='000000',latin=DFont(typeface=F))
    c.y_axis.numFmt='#,##0'; c.y_axis.number_format='#,##0'; c.y_axis.majorGridlines.spPr=GraphicalProperties(ln=LineProperties(solidFill='E3E7EC'))
    c.y_axis.title=None; c.x_axis.title=None
    if horizontal: c.x_axis.scaling.orientation='maxMin'; c.y_axis.crosses='max'
    c.dataLabels=DataLabelList(); c.dataLabels.showVal=True; c.dataLabels.showSerName=False; c.dataLabels.showCatName=False; c.dataLabels.showLegendKey=False; c.dataLabels.showPercent=False; c.dataLabels.numFmt='#,##0;;'; c.dataLabels.txPr=tx
    S.add_chart(c,anchor)
# 9001.. are stand-ins that the app swaps for the real last row
chart('Budget by month, S$',"Summary!$B$50:$B$61","Summary!$A$50:$A$61",'A10',False,18.2,9.2)
chart('Budget by department, S$',"Summary!$E$50:$E$9001","Summary!$D$50:$D$9001",'G10',True,16.4,9.2)
chart('Budget by type of cost, S$',"Summary!$H$50:$H$58","Summary!$G$50:$G$58",'A29',True,18.2,9.2)
chart('Budget by destination, S$',"Summary!$K$50:$K$9002","Summary!$J$50:$J$9002",'G29',True,16.4,9.2)
wb.calculation.fullCalcOnLoad=True
wb.properties.title='Travel requests'; wb.properties.creator='Travel Scanner'

def probe(book):
    """saves the book, and finds the number Excel gave each style"""
    buf=io.BytesIO(); book.save(buf); z=zipfile.ZipFile(io.BytesIO(buf.getvalue())); n=len(book.sheetnames)
    ids=dict(zip(styles,map(int,re.findall(r'<c r="A\d+" s="(\d+)"',z.read(f'xl/worksheets/sheet{n}.xml').decode())))); assert len(ids)==len(styles),(len(ids),len(styles))
    return ids,base64.b64encode(buf.getvalue()).decode(),len(buf.getvalue())
hr=probe(wb)

# ---------- the file staff send: their trips, their ratings, and a hidden sheet the HR desk reads ----------
w2=Workbook(); T=w2.active; T.title='Travel request'; Q=w2.create_sheet('Trip ratings'); X=w2.create_sheet('Data')
for i,(k,v) in enumerate(styles.items(),1):
    c=X.cell(i,1,k); c.font=v['font']
    if v['fill']: c.fill=v['fill']
    if v['al']: c.alignment=v['al']
    if v['nf']: c.number_format=v['nf']
    if v['bd']: c.border=v['bd']
widths(T,[34,16,13,13,9,38]+[11]*9+[12,13,13,34,30,34,60,40]); widths(Q,[34,16,13,18,12,12,14,14,24,64]); widths(X,[60])
for ws in (T,Q):
    ws.sheet_view.showGridLines=False; ws.freeze_panes='B6'; ws.page_setup.orientation='landscape'; ws.page_setup.fitToWidth=1; ws.page_setup.fitToHeight=0; ws.sheet_properties.pageSetUpPr.fitToPage=True
X.sheet_state='hidden'; w2.calculation.fullCalcOnLoad=True; w2.properties.title='Travel request'; w2.properties.creator='Travel Scanner'
one=probe(w2)
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','js','template.js')
open(out,'w').write('/* Travel Scanner: the styled Excel files the app fills in (charts, dropdowns, formats). Built by tools/build_template.py. */\nwindow.TS = window.TS || {};\nwindow.TS.tpl = { s: '+json.dumps(hr[0])+',\n  b64: "'+hr[1]+'",\n  one: { s: '+json.dumps(one[0])+',\n  b64: "'+one[1]+'" } };\n')
print('HR workbook',hr[2],'bytes, staff file',one[2],'bytes')
