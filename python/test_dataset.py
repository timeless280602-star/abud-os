import tempfile, unittest
from pathlib import Path
from dataset import profile, analyze
class DatasetTest(unittest.TestCase):
    def test_statistics(self):
        r=profile([['x','y'],['1',''],['2','text'],['3','4']]);c=r['columns'];self.assertEqual(r['rows'],3);self.assertEqual(c[0]['sum'],'6');self.assertEqual(c[0]['mean'],'2');self.assertEqual(c[1]['missing'],1);self.assertEqual(c[1]['other'],1)
    def test_duplicate_header(self):
        with self.assertRaises(ValueError):profile([['x','x'],[1,2]])
    def test_bad_row(self):
        with self.assertRaises(ValueError):profile([['x'],[1,2]])
    def test_nonfinite(self):
        r=profile([['x'],['NaN'],['Infinity'],['3']]);self.assertEqual(r['columns'][0]['numeric'],1)
    def test_csv(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'a.csv';p.write_text('Nama;Nilai\n"A;B";5\nC;15\n',encoding='utf-8');r=analyze(p);self.assertEqual(r['columns'][1]['sum'],'20')
    def test_xlsx(self):
        from openpyxl import Workbook
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'a.xlsx';w=Workbook();w.active.append(['x']);w.active.append([3]);w.active.append([5]);w.save(p);r=analyze(p);self.assertEqual(r['columns'][0]['mean'],'4')
    def test_reject_non_supported(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'a.txt';p.write_text('x');self.assertRaises(ValueError,analyze,p)
if __name__=='__main__':unittest.main()
