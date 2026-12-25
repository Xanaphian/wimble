"""Filtre ekranındaki haritanın yollarını üretir: python ciz.py <pkl klasörü> <çıktı.json>
Girdi, Overture Maps 2026-12-16 sürümünden İstanbul çevresi (kaynak: OpenStreetMap, ODbL)."""
import sys,pickle,json,math
import numpy as np
import shapely
from shapely.ops import unary_union,linemerge
D=sys.argv[1]
L=lambda n:pickle.load(open(f'{D}/{n}.pkl','rb'))
K=111.32;C=math.cos(math.radians(41))
proj=lambda g:shapely.transform(g,lambda p:np.c_[(p[:,0]-29)*K*C,-(p[:,1]-41)*K])
def enc(coords,u,close):
    pts=[(round(x*u),round(y*u)) for x,y in coords]
    out=[pts[0]]
    for p in pts[1:]:
        if p!=out[-1]: out.append(p)
    if len(out)<(4 if close else 2): return ''
    if close and out[0]==out[-1]: out.pop()
    s=f'M{out[0][0]} {out[0][1]}l';a=out[0];r=[]
    for b in out[1:]: r.append(f'{b[0]-a[0]} {b[1]-a[1]}');a=b
    return s+' '.join(r).replace(' -','-')+('z' if close else '')
polys=lambda g:[p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon']
def area(gs,box,tol,least,u):
    g=unary_union([shapely.make_valid(x).buffer(0.004) for x in gs]).intersection(box).simplify(tol)
    return ''.join(enc(r.coords,u,True) for p in polys(g) if p.area>least for r in [p.exterior,*[i for i in p.interiors if shapely.Polygon(i).area>least/2]])
def line(gs,box,tol,least,u):
    g=linemerge(unary_union([x for x in gs]).intersection(box))
    return ''.join(enc(l.simplify(tol).coords,u,False) for l in getattr(g,'geoms',[g]) if l.geom_type=='LineString' and l.length>least)
water=[proj(g) for _,_,g in L('water')]
road={}
for _,c,g in L('road'): road.setdefault(c,[]).append(proj(g))
green=[proj(g) for _,_,g in L('green')]; wood=[proj(g) for _,_,g in L('wood')]
far=shapely.box(-215,-190,230,190); near=shapely.box(-50,-42,58,38)
big=[g for g in wood if g.area>4]
out={'far':{'unit':20,'water':area(water,far,.14,1.5,20),'green':area(big,far,.4,9,20),'main':line(road['motorway']+road['trunk'],far,.2,.3,20)},
'near':{'unit':100,'water':area(water,near,.018,.01,100),'green':area(green+[g for g in wood if g.area>.05],near,.04,.06,100),
 'main':line(road['motorway']+road['trunk'],near,.018,.15,100),'mid':line(road['primary'],near,.018,.12,100),'small':line(road['secondary'],near,.025,.2,100)}}
json.dump(out,open(sys.argv[2],'w'))
print({a:{k:len(v) if isinstance(v,str) else v for k,v in b.items()} for a,b in out.items()})
