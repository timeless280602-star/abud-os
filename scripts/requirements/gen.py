import json,re,sys,collections
sys.path.insert(0,'.')
from rules import R,O
raw=json.load(open('../raw_reqs.json'))
def secno(s):
  m=re.match(r'(\d+)\.',s); return m.group(1).zfill(2) if m else re.sub(r'[^A-Z0-9]','',s.upper())[:6] or 'XX'
skip=re.compile(r'^(?:[A-Z][\w &/-]{0,30}:?|Hindari|Contoh|Example:?)$')
out=[];cnt=collections.Counter();unmatched=collections.Counter()
for x in raw:
  t=x['text'].strip()
  if len(t)<4: continue
  key=x['src']+'-'+secno(x['section']); cnt[key]+=1
  rid=f"{key}-{cnt[key]:03d}"
  a=None
  for pat,attr in R:
    if re.search(pat,x['section']): a=dict(attr);break
  if a is None: unmatched[x['src']+' '+x['section']]+=1; a=dict(cat='unclassified',pri='P10',status='NOT STARTED',files=[],tests=[],lim='Belum dipetakan; perlu ditinjau.')
  for pat,upd in O:
    if re.search(pat,t) and a['status'] not in ('NOT APPLICABLE',) and a['cat']!='governance': a.update(upd)
  out.append(dict(id=rid,source=x['src'],section=x['section'],group=x.get('group',''),text=t,category=a['cat'],priority=a['pri'],status=a['status'],
    justification=a.get('just',''),files=a.get('files',[]),tests=a.get('tests',[]),limitations=a.get('lim',''),blockers=a.get('blk',''),
    dependencies=['D4-07 (trusted devices)'] if a['cat'] in('connect',) and a['pri']!='P1' else [],
    acceptance=a.get('acc','Perilaku sesuai teks asli, dengan tes otomatis lulus; untuk fitur fisik/perangkat, diverifikasi di perangkat nyata.'),
    next=a.get('next',{'NOT STARTED':'Rancang dan implementasi sesuai prioritas.','IN PROGRESS':'Lengkapi implementasi dan tes.','IMPLEMENTED':'Tambah tes.','TESTED':'Verifikasi di perangkat/akun nyata.','PARTIALLY VERIFIED':'Lengkapi verifikasi yang tersisa.','BLOCKED':'Tunggu izin/perangkat yang disebut di blocker.'}.get(a['status'],''))))
json.dump(out,open('trace.json','w'),ensure_ascii=False,indent=1)
print(len(out));print(collections.Counter(o['status'] for o in out));print(collections.Counter(o['priority'] for o in out))
print('UNMATCHED',unmatched)
