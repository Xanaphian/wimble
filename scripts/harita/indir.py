"""Türkiye ve çevresinin harita verisini Overture Maps'ten indirir: python indir.py water|road|green|wood|yer
Her biri çalışılan klasöre <ad>.pkl yazar. Sonra ilce.py, sonra ciz.py çalıştırılır. pip install pyarrow shapely numpy"""
import sys,pickle,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,shapely
k=sys.argv[1]
fs3=fs.S3FileSystem(anonymous=True,region='us-west-2')
R="overturemaps-us-west-2/release/2026-12-16.0/"
F=pc.field
# Haritanın karelerinden biraz geniş: kıyıdaki komşu ülkeler de görünür.
W=(F('bbox','xmin')<47.2)&(F('bbox','xmax')>23.4)&(F('bbox','ymin')<43)&(F('bbox','ymax')>34)
p,flt={
'water':('theme=base/type=water',W&F('subtype').isin(['ocean','lake','reservoir'])),
'road':('theme=transportation/type=segment',W&(F('subtype')=='road')&F('class').isin(['motorway','trunk','primary','secondary'])),
'green':('theme=base/type=land_use',W&F('class').isin(['park','forest','recreation_ground','cemetery','military','nature_reserve'])),
'wood':('theme=base/type=land',W&(F('subtype')=='forest')&(F('bbox','xmax')-F('bbox','xmin')>0.008)),
'yer':('theme=divisions/type=division',(F('country')=='TR')&F('subtype').isin(['county','locality'])),
}[k]
d=ds.dataset(R+p,filesystem=fs3,format='parquet')
extra=['region','names'] if k=='yer' else []
t=d.to_table(columns=['subtype','class','geometry',*extra],filter=flt)
g=shapely.from_wkb(t['geometry'].to_pylist())
col=lambda n:t[n].to_pylist()
if k=='yer': rows=[(a,b,x,r,n['primary']) for a,b,x,r,n in zip(col('subtype'),col('class'),g,col('region'),col('names'))]
else: rows=list(zip(col('subtype'),col('class'),g))
pickle.dump(rows,open(k+'.pkl','wb'))
print(k,len(g),sum(shapely.get_num_coordinates(g)))
