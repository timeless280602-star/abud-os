import json,re,os,sys,collections,datetime
sys.path.insert(0,'.')
from features import F
T=json.load(open('trace.json'))
# Item-level honesty: catalog sections listing many distinct skills/capabilities only have partial evidence.
for t in T:
  t['assessment']='section'
  if t['source']=='D2' and t['section'].startswith('7.') and t['status']=='TESTED':
    t['status']='IN PROGRESS'; t['limitations']='Katalog skill ada, tetapi butir skill ini belum dipetakan ke implementasi/tes spesifik.'
RED=re.compile(r'(?i)badsidehandler|the highest hq')
def red(s): return RED.sub('[layanan lain milik bara]',s)
STAT=['VERIFIED','PARTIALLY VERIFIED','TESTED','IMPLEMENTED','IN PROGRESS','PLANNED','NOT STARTED','BLOCKED','SUPERSEDED','NOT APPLICABLE']
def write(root,public):
  os.makedirs(root,exist_ok=True)
  items=[dict(t,text=(red(t['text'])[:160] if public else t['text']),group=('' if public else t['group'])) for t in T]
  json.dump(dict(generated='2026-11-28',baseline='d87c96c',method='Status dinilai per bagian direktif dari bukti kode/tes, lalu dikoreksi per butir dengan kata kunci (macOS, wake word, VPS, perangkat nyata, dll). Butir dengan assessment=section belum ditinjau satu per satu.',count=len(items),items=items),open(root+'/REQUIREMENTS_TRACEABILITY_MATRIX.json','w'),ensure_ascii=False,indent=1)
  c=collections.Counter(t['status'] for t in T)
  L=['# Master Requirements Registry — ABUD OS','',f'Dibuat 2026-11-28 dari teks asli lima direktif (D1 Ultimate Master, D2 Principal Engineering, D3 Fase II, D4 Fase III, D5 Master Execution). Baseline kode: `d87c96c`, 314/314 tes otomatis lulus.','','## Cara membaca','','- ID: `D<direktif>-<bagian>-<nomor>`, misalnya `D4-07-003` = Direktif 4, bagian 7, butir 3.','- Status dinilai **per bagian** dari bukti nyata (file + tes), lalu dikoreksi per butir lewat kata kunci. Butir yang belum ditinjau satu per satu ditandai `assessment: section` di JSON.','- TESTED berarti lulus tes otomatis (sering dengan mock/simulator). VERIFIED hanya untuk verifikasi di perangkat/akun nyata; saat ini **tidak ada** butir VERIFIED.','- NOT APPLICABLE dipakai hanya untuk deskripsi peran tim (bukan fitur), dengan justifikasi.','','## Ringkasan status','','| Status | Butir |','|---|---|']
  L+= [f'| {s} | {c.get(s,0)} |' for s in STAT]+[f'| **Total** | **{len(T)}** |','']
  L+=['## Per bagian','','| Bagian | Butir | Kategori | Prioritas | Status | Bukti (file) | Tes | Keterbatasan / blocker |','|---|---|---|---|---|---|---|---|']
  bysec=collections.OrderedDict()
  for t in T: bysec.setdefault((t['source'],t['section']),[]).append(t)
  for (src,sec),ts in bysec.items():
    st=collections.Counter(x['status'] for x in ts); s0=ts[0]
    sts=', '.join(f'{k} {v}' for k,v in st.most_common())
    rng=ts[0]['id']+(' … '+ts[-1]['id'] if len(ts)>1 else '')
    L.append(f"| {src} {sec or '(pembuka)'} `{rng}` | {len(ts)} | {s0['category']} | {s0['priority']} | {sts} | {', '.join(s0['files']) or '—'} | {', '.join(s0['tests']) or '—'} | {(s0['limitations']+' '+s0['blockers']).strip() or '—'} |")
  L+=['','## Daftar butir','','Teks lengkap dan field lain (dependensi, kriteria penerimaan, langkah berikut) ada di `REQUIREMENTS_TRACEABILITY_MATRIX.json`.','']
  for (src,sec),ts in bysec.items():
    L+=[f'### {src} — {sec or "(pembuka)"}','','| ID | Status | Kebutuhan |','|---|---|---|']
    for t in ts:
      tx=(red(t['text'])[:160] if public else t['text']).replace('|','\\|')
      L.append(f"| {t['id']} | {t['status']} | {tx} |")
    L.append('')
  open(root+'/MASTER_REQUIREMENTS.md','w').write('\n'.join(L))
  fc=collections.Counter(f[2] for f in F)
  M=['# Feature Coverage Matrix — 26 fitur wajib','','Penilaian manual dari kode dan tes di `d87c96c` (2026-11-28). Tidak ada fitur yang berstatus VERIFIED karena belum ada uji di perangkat/akun nyata untuk fitur-fitur ini.','','Ringkasan: '+', '.join(f'{k} {v}' for k,v in fc.most_common()),'','| # | Fitur | Status | Bukti (file) | Tes | Yang belum |','|---|---|---|---|---|---|']
  M+=[f'| {a} | {b} | {s} | {fi} | {te} | {n} |' for a,b,s,fi,te,n in F]
  open(root+'/FEATURE_COVERAGE_MATRIX.md','w').write('\n'.join(M)+'\n')
  return c,fc
c,fc=write(sys.argv[1],False); write(sys.argv[2],True)
print(c,fc)
