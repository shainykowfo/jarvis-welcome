// Land points for the globe: Natural Earth 110m outlines (public domain) → scene/assets/land.bin (Int16: latitude, longitude ×100)
import fs from 'fs'; import { feature } from 'topojson-client'; import { geoContains } from 'd3-geo';
const w = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-110m.json')), land = feature(w, w.objects.land), N = 26000, out = [];
for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, lat = Math.asin(y) * 180 / Math.PI, lon = ((i * 137.50776405 + 180) % 360) - 180; if (lat > -78 && geoContains(land, [lon, lat])) out.push(Math.round(lat * 100), Math.round(lon * 100)); }
fs.writeFileSync('scene/assets/land.bin', Buffer.from(new Int16Array(out).buffer)); console.log('land points', out.length / 2);
