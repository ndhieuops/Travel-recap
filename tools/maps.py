import json, csv, sys, gzip
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
root = Path(sys.argv[1])
dest = root/'public/map'
def save(name,data):
    name.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
image = Image.open('shadedrelief.jpg').convert('L')
# Isolate local terrain contrast; coastline and colors come from Natural Earth.
hill = np.asarray(image,dtype=np.float32)-np.asarray(image.filter(ImageFilter.GaussianBlur(4)))
Image.fromarray(np.clip(128+hill*3,0,255).astype('uint8')).save(dest/'terrain.webp',quality=74)
countries=[]
for f in json.load(open('admin_0_countries.json'))['features']:
    p=f['properties']
    countries.append([p['NAME_VI'] or p['NAME'], p['ISO_A2_EH'], round(p['LABEL_X'],3),round(p['LABEL_Y'],3),p['LABELRANK']])
save(dest/'countries.json',countries)
cities=json.load(open('cities.json'))
replace={'Hanoi':'Hà Nội','Ho Chi Minh City':'Hồ Chí Minh','Da Nang':'Đà Nẵng','Haiphong':'Hải Phòng','Can Tho':'Cần Thơ','Hội An':'Hội An','Dalat':'Đà Lạt','Vung Tau':'Vũng Tàu'}
for c in cities:
    if c[1]=='VN': c[0]=replace.get(c[0],c[0])
    c[2:4]=[round(n,5) for n in c[2:4]]
cities.insert(0,['Phú Quốc','VN',103.984,10.22,179480])
save(dest/'cities.json',[c for c in cities if c[4]>12000])
places=[c[:4] for c in cities]
for f in csv.DictReader(open('airports.csv')):
    if f['iata_code'] or f['scheduled_service']=='yes':
        places.append([f['name'],f['iso_country'],round(float(f['longitude_deg']),5),round(float(f['latitude_deg']),5),f['iata_code'] or f['ident'],f['municipality']])
with gzip.open(root/'data/places.json.gz','wt') as z:json.dump(places,z,ensure_ascii=False,separators=(',',':'))
print('Places:',len(places))
