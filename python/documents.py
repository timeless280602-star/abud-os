import sys,json,os,re
from pathlib import Path

BLUE='20374F'

def blocks(body):
    for line in body.splitlines():
        if line.startswith('### '): yield 'h2',line[4:]
        elif line.startswith('## '): yield 'h1',line[3:]
        elif line.startswith('# '): yield 'h1',line[2:]
        elif line.startswith(('- ','* ')): yield 'bullet',line[2:]
        else: yield 'body',line

def run(p):
    operation=p['operation']; output=Path(p['output']); output.mkdir(parents=True,exist_ok=True)
    if operation=='read':
        from markitdown import MarkItDown
        text=MarkItDown(enable_plugins=False).convert(p['path']).text_content
        return {'text':text[:30000],'truncated':len(text)>30000,'source':p['path']}
    if operation!='create': raise ValueError('Operasi dokumen tidak valid')
    title=p.get('title','Dokumen ABUD'); body=p.get('body',''); fmt=p.get('format','docx')
    if fmt=='docx':
        from docx import Document
        from docx.shared import Inches,Pt,RGBColor
        doc=Document();doc.core_properties.title=title
        section=doc.sections[0];section.top_margin=section.bottom_margin=Inches(.85);section.left_margin=section.right_margin=Inches(.9)
        normal=doc.styles['Normal'];normal.font.name='Calibri';normal.font.size=Pt(11);normal.paragraph_format.space_after=Pt(6)
        for name in ['Title','Heading 1','Heading 2']: doc.styles[name].font.color.rgb=RGBColor.from_string(BLUE)
        doc.add_heading(title,0)
        for kind,line in blocks(body):
            if kind in ('h1','h2'):doc.add_heading(line,1 if kind=='h1' else 2)
            elif kind=='bullet':doc.add_paragraph(line,style='List Bullet')
            else:doc.add_paragraph(line)
        path=output/'dokumen.docx';doc.save(path)
    elif fmt=='pdf':
        from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.colors import HexColor
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        from xml.sax.saxutils import escape
        font=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'/'arial.ttf'
        styles=getSampleStyleSheet()
        for name in ['Title','Heading1','Heading2','BodyText']:
            if font.exists():
                if 'ABUDArial' not in pdfmetrics.getRegisteredFontNames():pdfmetrics.registerFont(TTFont('ABUDArial',str(font)))
                styles[name].fontName='ABUDArial'
            if name!='BodyText':styles[name].textColor=HexColor('#'+BLUE)
        path=output/'dokumen.pdf';flow=[Paragraph(escape(title),styles['Title']),Spacer(1,12)]
        for kind,line in blocks(body):
            style={'h1':'Heading1','h2':'Heading2'}.get(kind,'BodyText')
            flow += [Paragraph(escape(('• ' if kind=='bullet' else '')+line) or ' ',styles[style]),Spacer(1,5)]
        def page_number(canvas,doc):
            canvas.saveState();canvas.setFont('Helvetica',9);canvas.drawRightString(A4[0]-42,28,str(doc.page));canvas.restoreState()
        SimpleDocTemplate(str(path),pagesize=A4,title=title).build(flow,onFirstPage=page_number,onLaterPages=page_number)
    elif fmt=='xlsx':
        from openpyxl import Workbook
        from openpyxl.styles import Font,PatternFill,Alignment
        from openpyxl.utils import get_column_letter
        book=Workbook();book.properties.title=title;sheet=book.active;sheet.title='ABUD'
        for row in p.get('rows',[]):
            # Prefix formula-like user/model strings, preserve actual numbers.
            sheet.append([("'"+v) if isinstance(v,str) and v.startswith(('=','+','-','@','\t','\r','\n')) else v for v in row])
        if sheet.max_row and p.get('rows'):
            sheet.freeze_panes='A2';sheet.auto_filter.ref=sheet.dimensions
            for cell in sheet[1]:cell.font=Font(bold=True,color='FFFFFF');cell.fill=PatternFill('solid',fgColor=BLUE);cell.alignment=Alignment(wrap_text=True)
            for row in sheet.iter_rows(min_row=2):
                for cell in row:
                    cell.alignment=Alignment(vertical='top',wrap_text=True)
                    if cell.row%2==0:cell.fill=PatternFill('solid',fgColor='EFF4F8')
            for idx,column in enumerate(sheet.columns,1):
                width=max((max(map(len,str(c.value).splitlines() or [''])) if c.value is not None else 0 for c in column),default=0)
                sheet.column_dimensions[get_column_letter(idx)].width=max(12,min(48,width+3))
        path=output/'tabel.xlsx';book.save(path)
    elif fmt=='pptx':
        from pptx import Presentation
        from pptx.util import Inches,Pt
        from pptx.dml.color import RGBColor
        from pptx.enum.text import MSO_AUTO_SIZE
        presentation=Presentation();presentation.slide_width=Inches(13.333);presentation.slide_height=Inches(7.5);presentation.core_properties.title=title
        slides=p.get('slides')
        if not slides:
            # A body written as "## Slide title" sections (Studio, chat) becomes one slide per section.
            import re
            parts=[x for x in re.split(r'(?m)^#{1,2} ',body) if x.strip()]
            slides=[{'title':x.split('\n',1)[0].strip()[:200],'body':(x.split('\n',1)[1] if '\n' in x else '').strip()} for x in parts] if len(parts)>1 and re.search(r'(?m)^#{1,2} ',body) else [{'title':title,'body':body}]
        # Split long body content over slides, instead of shrinking to unreadable text.
        import textwrap
        from pptx.enum.shapes import MSO_SHAPE
        ACCENT='C8102E';MUTED='6B7280'
        def bar(slide,x,y,w,h,color):
            shape=slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,x,y,w,h);shape.fill.solid();shape.fill.fore_color.rgb=RGBColor.from_string(color);shape.line.fill.background();shape.shadow.inherit=False;return shape
        number=0
        for index,item in enumerate(slides):
            # A multi-slide deck opens with a dark title slide; everything stays editable text.
            if index==0 and len(slides)>2:
                slide=presentation.slides.add_slide(presentation.slide_layouts[6]);number+=1
                bg=slide.background.fill;bg.solid();bg.fore_color.rgb=RGBColor.from_string('111827')
                bar(slide,Inches(.8),Inches(2.55),Inches(1.2),Inches(.08),ACCENT)
                head=slide.shapes.add_textbox(Inches(.8),Inches(2.8),Inches(11.7),Inches(1.9)).text_frame;head.word_wrap=True;head.auto_size=MSO_AUTO_SIZE.TEXT_TO_FIT_SHAPE
                para=head.paragraphs[0];para.text=item['title'];para.font.size=Pt(40);para.font.bold=True;para.font.color.rgb=RGBColor.from_string('FFFFFF')
                if item['body'].strip():
                    sub=slide.shapes.add_textbox(Inches(.8),Inches(4.8),Inches(11.7),Inches(1.4)).text_frame;sub.word_wrap=True
                    para=sub.paragraphs[0];para.text=item['body'].strip()[:400];para.font.size=Pt(18);para.font.color.rgb=RGBColor.from_string('D1D5DB')
                continue
            lines=[]
            for line in item['body'].splitlines() or ['']:
                lines.extend(textwrap.wrap(line,width=83,replace_whitespace=False) or [''])
            for i in range(0,len(lines),10):
                slide=presentation.slides.add_slide(presentation.slide_layouts[6]);number+=1
                bar(slide,Inches(.7),Inches(.62),Inches(.09),Inches(.85),ACCENT)
                head=slide.shapes.add_textbox(Inches(.95), Inches(.5), Inches(11.6), Inches(1.25)).text_frame
                head.word_wrap=True;head.auto_size=MSO_AUTO_SIZE.TEXT_TO_FIT_SHAPE;para=head.paragraphs[0];para.text=item['title']+(' (lanjutan)' if i else '');para.font.size=Pt(30);para.font.bold=True;para.font.color.rgb=RGBColor.from_string(BLUE)
                frame=slide.shapes.add_textbox(Inches(.95), Inches(1.95), Inches(11.5), Inches(4.9)).text_frame;frame.word_wrap=True
                for j,line in enumerate(lines[i:i+10]):
                    para=frame.paragraphs[0] if j==0 else frame.add_paragraph();para.text=line;para.font.size=Pt(22);para.space_after=Pt(10);para.font.color.rgb=RGBColor.from_string('1F2937')
                foot=slide.shapes.add_textbox(Inches(11.8),Inches(6.85),Inches(1.0),Inches(.4)).text_frame;para=foot.paragraphs[0];para.text=str(number);para.font.size=Pt(12);para.font.color.rgb=RGBColor.from_string(MUTED)
        path=output/'presentasi.pptx';presentation.save(path)
    elif fmt=='md':
        path=output/'dokumen.md';path.write_text('# '+title+'\n\n'+body,encoding='utf-8')
    else:raise ValueError('Format tidak didukung')
    return {'output':str(path),'bytes':path.stat().st_size}
if __name__=='__main__':
    try:
        p=json.load(sys.stdin);print(json.dumps(run(p),ensure_ascii=True))
    except Exception as e:
        print(str(e),file=sys.stderr);sys.exit(1)
