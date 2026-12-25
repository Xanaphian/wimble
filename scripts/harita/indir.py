"""İstanbul çevresinin harita verisini Overture Maps'ten indirir: python indir.py water|road|green|wood
Her biri çalışılan klasöre <ad>.pkl yazar; sonra ciz.py çalıştırılır. pip install pyarrow shapely"""
import sys,pickle,pyarrow as pa,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,shapely
k=sys.argv[1]
fs3=fs.S3FileSystem(anonymous=True,region='us-west-2')
R="overturemaps-us-west-2/release/2026-12-16.0/"
F=pc.field
box=lambda a,b,d,e:(F('bbox','xmin')<d)&(F('bbox','xmax')>a)&(F('bbox','ymin')<e)&(F('bbox','ymax')>b)
W=box(26.2,39.2,32,43); N=box(28.55,40.75,29.5,41.3)
p,flt={
'water':('theme=base/type=water',W&F('subtype').isin(['ocean','lake','reservoir'])),
'road':('theme=transportation/type=segment',(F('subtype')=='road')&((W&F('class').isin(['motorway','trunk']))|(N&F('class').isin(['primary','secondary'])))),
'green':('theme=base/type=land_use',N&F('class').isin(['park','forest','recreation_ground','cemetery','military','nature_reserve'])),
'wood':('theme=base/type=land',W&(F('subtype')=='forest')&(F('bbox','xmax')-F('bbox','xmin')>0.04)),
}[k]
d=ds.dataset(R+p,filesystem=fs3,format='parquet')
t=d.to_table(columns=['subtype','class','geometry'],filter=flt)
g=shapely.from_wkb(t['geometry'].to_pylist())
pickle.dump([(a,b,x) for a,b,x in zip(t['subtype'].to_pylist(),t['class'].to_pylist(),g)],open(k+'.pkl','wb'))
print(k,len(g),sum(shapely.get_num_coordinates(g)))
