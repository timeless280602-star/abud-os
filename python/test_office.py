import tempfile,unittest
from pathlib import Path
from documents import run,blocks
from docx import Document
from pptx import Presentation
from openpyxl import load_workbook

class OfficeTests(unittest.TestCase):
 def setUp(self): self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
 def create(self,fmt,**kwargs):
  result=run(dict(operation='create',format=fmt,title='ABUD Test',output=self.temp.name,**kwargs));self.assertGreater(result['bytes'],0);return result['output']
 def test_blocks(self):self.assertEqual(list(blocks('# A\n### B\n- C\nD')),[('h1','A'),('h2','B'),('bullet','C'),('body','D')])
 def test_docx(self):
  d=Document(self.create('docx',body='# Bab\n- Isi\nTeks'));self.assertEqual(d.paragraphs[1].style.name,'Heading 1');self.assertEqual(d.paragraphs[2].style.name,'List Bullet')
 def test_pdf(self):self.assertTrue(Path(self.create('pdf',body='# Bab\nA & B < C\n- Isi')).read_bytes().startswith(b'%PDF'))
 def test_xlsx(self):
  w=load_workbook(self.create('xlsx',rows=[['Nama','Nilai'],['=1+1',42],['@foo',-5]]));s=w.active;self.assertEqual(s.freeze_panes,'A2');self.assertEqual(s.auto_filter.ref,'A1:B3');self.assertEqual(s['A2'].data_type,'s');self.assertEqual(s['B3'].value,-5);w.close()
 def test_pptx(self):
  p=Presentation(self.create('pptx',slides=[{'title':'Rapat','body':'\n'.join(['Baris']*25)}]));self.assertEqual(len(p.slides),3);self.assertAlmostEqual(p.slide_width/p.slide_height,16/9,places=3)
 def test_markdown(self):self.assertEqual(Path(self.create('md',body='Isi')).read_text(encoding='utf8'),'# ABUD Test\n\nIsi')
 def test_invalid(self):
  with self.assertRaises(ValueError):self.create('exe')
if __name__=='__main__':unittest.main()
