#!/usr/bin/env bash
# Run from a scratch directory containing the listed Natural Earth 10m GeoJSONs,
# basemap-data shadedrelief.jpg, OurAirports airports.csv and npm install mapshaper all-the-cities.
set -eu
out=${1:?absolute path to repository}
for item in admin_1_states_provinces_lines:7 rivers_lake_centerlines:10 lakes:8; do
  layer=${item%:*}
  node_modules/.bin/mapshaper "$layer.json" -filter-fields '' -simplify "${item#*:}%" -rename-layers "$layer" -o force format=topojson quantization=100000 "$out/public/map/$layer.topo.json"
done
node -e "console.log(JSON.stringify(require('all-the-cities').sort((a,b)=>b.population-a.population).map(({name,country,loc,population})=>[name,country,...loc.coordinates,population])))" > cities.json
python "$out/tools/maps.py" "$out"
node_modules/.bin/mapshaper admin_0_countries.json -filter-fields '' -simplify 80% -rename-layers admin_0_countries -o force format=topojson quantization=400000 "$out/public/map/admin_0_countries.topo.json"
node_modules/.bin/mapshaper roads.json -filter 'featurecla=="Road" && type!="Ferry Route" && type!="Ferry, seasonal"' -filter-fields '' -simplify 68% -rename-layers roads -o force format=topojson quantization=240000 "$out/public/map/roads.topo.json"
node_modules/.bin/mapshaper urban_areas.json -filter-fields '' -simplify 10% -rename-layers urban -o force format=topojson quantization=120000 "$out/public/map/urban.topo.json"
