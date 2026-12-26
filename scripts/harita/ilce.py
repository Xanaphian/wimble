"""Büyük illerin ilçe listesini yazar: python ilce.py <yer.pkl klasörü> <packages/shared/src/counties.ts>
Koordinat ilçe sınırının ortası değil, ilçe merkezidir: geniş ilçelerde ikisi arası 30 kilometreyi bulur.
ciz.py için aynı klasöre ilce.json da yazar (hangi ilin yakın haritası nereyi kapsayacak)."""
import sys,pickle,json,math
D,OUT=sys.argv[1:3]
# İl kodu ve packages/shared içindeki şehir merkezi. İstanbul packages/shared/src/index.ts içinde elle yazılmıştır.
CITIES=dict(ankara=('06',39.9208,32.8541),izmir=('35',38.4237,27.1428),bursa=('16',40.1885,29.061),antalya=('07',36.8969,30.7133),
 konya=('42',37.8746,32.4932),adana=('01',37,35.3213),sanliurfa=('63',37.1674,38.7955),gaziantep=('27',37.0662,37.3833),
 kocaeli=('41',40.7654,29.9408),mersin=('33',36.8121,34.6415),diyarbakir=('21',37.9144,40.2306),hatay=('31',36.2021,36.16),
 manisa=('45',38.6191,27.4289),kayseri=('38',38.7205,35.4826),samsun=('55',41.2867,36.33))
rows=pickle.load(open(D+'/yer.pkl','rb'))
slug=lambda s:s.replace('İ','i').lower().translate(str.maketrans('ıçğöşüâî ','icgosuai-'))
far=lambda a,b:math.hypot((a[0]-b[0])*111.3,(a[1]-b[1])*111.3*math.cos(math.radians(a[0])))
core={};ts=[]
for city,(code,*mid) in CITIES.items():
    here=[r for r in rows if r[3]=='TR-'+code]
    town={r[4]:r[2] for r in here if r[0]=='locality' and r[1] in('town','city')}
    found=[]
    for kind,_,point,_,name in here:
        if kind!='county': continue
        if name not in town: raise SystemExit(f'{city} {name}: ilçe merkezi bulunamadı')
        p=town[name];found.append((f'{city}-{slug(name)}',name,round(p.y,4),round(p.x,4)))
    found.sort(key=lambda f:far(mid,f[2:]))
    assert all(i.isascii() for i,*_ in found) and len({i for i,*_ in found})==len(found)
    core[city]=[f[2:] for f in found if far(mid,f[2:])<22]
    ts+=[f"  {{ id: '{i}', label: '{n}', lat: {a}, lng: {o} }}," for i,n,a,o in found]
    print(city,len(found),'yakın haritada',len(core[city]))
json.dump(core,open(D+'/ilce.json','w'))
open(OUT,'w').write('// Büyük illerin ilçeleri, il merkezine yakından uzağa. scripts/harita/ilce.py yazar, elle değiştirme.\n// Kimliğin başı ilin kimliğidir. Kaynak: Overture Maps, OpenStreetMap (ODbL).\nexport const COUNTIES = [\n'+'\n'.join(ts)+'\n] as const;\n')
