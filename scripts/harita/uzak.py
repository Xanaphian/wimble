"""Türkiye'nin tamamını ve çevresini haritaya ekler: python uzak.py <geojson klasörü> <istanbul.json yanına yazılacak uzak.json>
Girdi Natural Earth 1:10m (kamu malı): ne_10m_{land,minor_islands,lakes,roads,admin_0_boundary_lines_land}.geojson
https://github.com/nvkelso/natural-earth-vector/tree/master/geojson"""
import json,math,sys
import numpy as np
import shapely
from shapely.geometry import shape
from shapely.ops import linemerge,unary_union
D=sys.argv[1]
K=111.32;C=math.cos(math.radians(41))
proj=lambda g:shapely.transform(g,lambda p:np.c_[(p[:,0]-29)*K*C,-(p[:,1]-41)*K])
# Yalnızca çizilecek alana değen parçalar okunur.
WIDE=shapely.box(-14,14,84,68)
def load(name,keep=lambda p:True):
    return [shape(f['geometry']) for f in json.load(open(f'{D}/ne_10m_{name}.geojson'))['features'] if f['geometry'] and keep(f['properties'])]
clip=lambda gs:[proj(shapely.make_valid(g).intersection(WIDE)) for g in gs if g.intersects(WIDE)]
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
def area(gs,box,tol,least,u):
    g=unary_union(gs).intersection(box).simplify(tol)
    return ''.join(enc(r.coords,u,True) for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>least for r in [p.exterior,*[i for i in p.interiors if shapely.Polygon(i).area>least]])
def line(gs,box,tol,least,u):
    g=unary_union(gs).intersection(box)
    g=linemerge(g) if g.geom_type=='MultiLineString' else g
    return ''.join(enc(l.simplify(tol).coords,u,False) for l in getattr(g,'geoms',[g]) if l.geom_type=='LineString' and l.length>least)
land=clip(load('land')+load('minor_islands')); lakes=clip(load('lakes')); border=clip(load('admin_0_boundary_lines_land'))
roads=clip(load('roads',lambda p:p.get('type') in('Major Highway','Secondary Highway')))
def draw(box,tol,least,u,road):
    return {'unit':u,'land':area(land,box,tol,least,u),'lakes':area(lakes,box,tol,least*2,u),'border':line(border,box,tol,5,u),'main':line(roads,box,tol,8,u) if road else ''}
out={'country':draw(shapely.box(-1100,-1050,2100,1150),.7,6,5,True),'world':draw(shapely.box(-3500,-2900,4500,2900),4,120,1,False)}
json.dump(out,open(sys.argv[2],'w'))
print({a:{k:len(v) if isinstance(v,str) else v for k,v in b.items()} for a,b in out.items()})
