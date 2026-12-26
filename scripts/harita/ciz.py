"""Haritayı çizer: python ciz.py <pkl klasörü> <apps/mobile/assets/harita>
turkiye.json bütün ülkeyi kareler hâlinde, <şehir>.json büyük şehirleri yakından, kutular.json hangisinin nereyi kapladığını tutar.
Girdi: indir.py ve ilce.py çıktıları (Overture Maps 2026-12-16, kaynak: OpenStreetMap, ODbL)."""
import sys,pickle,json,math
from multiprocessing import Pool
import numpy as np
import shapely
from shapely.ops import unary_union,linemerge
D,OUT=sys.argv[1:3]
K=111.32;C=math.cos(math.radians(41))
flat=lambda lat,lng:((lng-29)*K*C,-(lat-41)*K)
proj=lambda g:shapely.transform(np.array(g),lambda p:np.c_[(p[:,0]-29)*K*C,-(p[:,1]-41)*K])
L=lambda n:pickle.load(open(f'{D}/{n}.pkl','rb'))
def enc(coords,u,close):
    pts=[(round(x*u),round(y*u)) for x,y in coords]
    out=[pts[0]]
    for p in pts[1:]:
        if p!=out[-1]: out.append(p)
    if len(out)<(4 if close else 2): return ''
    if close and out[0]==out[-1]: out.pop()
    a=out[0];r=[]
    for b in out[1:]: r.append(f'{b[0]-a[0]} {b[1]-a[1]}');a=b
    return f'M{out[0][0]} {out[0][1]}l'+' '.join(r).replace(' -','-')+('z' if close else '')
def pick(name,box):
    g,tree=G[name]
    return shapely.clip_by_rect(g[tree.query(box,predicate='intersects')],*box.bounds)
def area(gs,box,tol,least,u):
    if not len(gs): return ''
    g=unary_union(shapely.buffer(shapely.make_valid(shapely.simplify(gs,tol/4)),.004,quad_segs=1)).intersection(box).simplify(tol)
    return ''.join(enc(r.coords,u,True) for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>least for r in [p.exterior,*[i for i in p.interiors if shapely.Polygon(i).area>least/2]])
def line(gs,box,tol,least,u):
    gs=[g for g in gs if not g.is_empty]
    if not gs: return ''
    g=unary_union(gs)
    g=linemerge(g) if g.geom_type=='MultiLineString' else g
    return ''.join(enc(l.simplify(tol).coords,u,False) for l in getattr(g,'geoms',[g]) if l.geom_type=='LineString' and l.length>least)
SIDE=150
def tile(k):
    # Kareler birbirine biraz biner ki aralarında çizgi görünmesin.
    x,y=k;b=shapely.box(x*SIDE-.3,y*SIDE-.3,(x+1)*SIDE+.3,(y+1)*SIDE+.3)
    return f'{x}_{y}',{'water':area(pick('water',b),b,.14,1.5,20),'green':area(pick('big',b),b,.4,9,20),'main':line(pick('main',b),b,.2,.3,20),'mid':line(pick('mid',b),b,.25,2,20)}
def near(job):
    name,bounds=job;b=shapely.box(*bounds)
    return name,{'water':area(pick('water',b),b,.018,.01,100),'green':area(np.concatenate([pick('green',b),pick('wood',b)]),b,.04,.06,100),
     'main':line(pick('main',b),b,.018,.15,100),'mid':line(pick('mid',b),b,.018,.12,100),'small':line(pick('small',b),b,.025,.2,100)}
if __name__=='__main__':
    G={}
    def add(name,g): G[name]=(g,shapely.STRtree(g))
    add('water',proj([g for *_,g in L('water')])); add('green',proj([g for *_,g in L('green')]))
    wood=proj([g for *_,g in L('wood')]);size=shapely.area(wood)
    add('wood',wood[size>.25]); add('big',wood[size>4])
    road=L('road')
    for name,kinds in(('main',('motorway','trunk')),('mid',('primary',)),('small',('secondary',))): add(name,proj([g for _,k,g in road if k in kinds]))
    boxes={'istanbul':[-50,-42,58,38]}
    for city,points in json.load(open(D+'/ilce.json')).items():
        x,y=zip(*[flat(*p) for p in points])
        boxes[city]=[round(min(x)-34),round(min(y)-24),round(max(x)+34),round(max(y)+24)]
    x0,y0=flat(42.3,25.4);x1,y1=flat(35.6,45.2)
    X=range(math.floor(x0/SIDE),math.floor(x1/SIDE)+1);Y=range(math.floor(y0/SIDE),math.floor(y1/SIDE)+1)
    with Pool(4) as pool:
        sheets=dict(pool.imap_unordered(near,boxes.items()))
        tiles=dict(pool.map(tile,[(x,y) for x in X for y in Y],1))
    save=lambda name,v:json.dump(v,open(f'{OUT}/{name}.json','w'),separators=(',',':'))
    for city in boxes: save(city,sheets[city]);print(city,boxes[city],sum(map(len,sheets[city].values())))
    save('turkiye',{k:v for k,v in tiles.items() if any(v.values())})
    print('turkiye',{k:sum(len(v[k]) for v in tiles.values()) for k in('water','green','main','mid')})
    save('kutular',{'side':SIDE,'tiles':[X[0]*SIDE,Y[0]*SIDE,(X[-1]+1)*SIDE,(Y[-1]+1)*SIDE],'cities':boxes})
