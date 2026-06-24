#!/usr/bin/env node
/**
 * EP027 live review server — see every food image AND swap any of them in place.
 * Run:  node EP027_Easy_Foods_Quiz/scripts/review_server.cjs
 * Open: http://localhost:8027
 * Paste a new image URL in a cell and hit Swap → it downloads, crops to 3:2,
 * saves over the slug, and the cell refreshes to the final image. Live.
 */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const DATA = path.join(ROOT, 'public/data/ep027_easyfoods.json');
const IMG_DIR = path.join(ROOT, 'public/assets/images/ep027');
const TMP = path.join(ROOT, 'EP027_Easy_Foods_Quiz/.img_tmp');
const MANIFEST = path.join(IMG_DIR, 'ep027_sources.json');
fs.mkdirSync(TMP, { recursive: true });
const PORT = 8027;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Safari/537.36';

function httpGet(url, depth = 0) {
  return new Promise((resolve, reject) => {
    if (depth > 5) return reject(new Error('redirects'));
    const lib = url.startsWith('http://') ? http : https;
    const req = lib.get(url, { headers: { 'User-Agent': UA, 'Referer': 'https://duckduckgo.com/' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.destroy();
        const next = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, url).href;
        return httpGet(next, depth + 1).then(resolve, reject);
      }
      const ch = []; res.on('data', c => ch.push(c));
      res.on('end', () => res.statusCode === 200 ? resolve(Buffer.concat(ch)) : reject(new Error('HTTP ' + res.statusCode)));
    });
    req.on('error', reject); req.setTimeout(20000, () => req.destroy(new Error('timeout')));
  });
}
const magicOk = b => b.length > 6000 && ((b[0] === 0xFF && b[1] === 0xD8) || (b[0] === 0x89 && b[1] === 0x50) || b.slice(0, 4).toString() === 'RIFF');
function normalize(tmp, out) {
  const r = spawnSync('ffmpeg', ['-y', '-i', tmp, '-vf', 'scale=1200:800:force_original_aspect_ratio=increase,crop=1200:800', '-q:v', '3', '-map_metadata', '-1', out], { stdio: 'ignore' });
  return r.status === 0 && fs.existsSync(out) && fs.statSync(out).size > 6000;
}

function page() {
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const cells = data.questions.map((q, idx) => {
    const slug = path.basename(q.img).replace(/\.jpg$/, '');
    return `<div class="cell" id="c-${slug}">
      <div class="imgwrap"><img id="img-${slug}" src="/img/${slug}?v=${Date.now()}" alt=""></div>
      <div class="lab"><b>${idx + 1}.</b> ${q.name}</div>
      <div class="row">
        <input id="u-${slug}" placeholder="paste image URL">
        <button onclick="swap('${slug}')">Swap</button>
      </div>
      <div class="st" id="s-${slug}"></div>
    </div>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>EP027 live image review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#15171c;color:#eee;font-family:Arial,sans-serif}
header{position:sticky;top:0;background:#0c0e12;padding:12px 18px;border-bottom:2px solid #2a2f3a;z-index:5}
header h1{margin:0;font-size:17px}header p{margin:4px 0 0;color:#9aa;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;padding:16px}
@media(min-width:1500px){.grid{grid-template-columns:repeat(7,1fr)}}
.cell{background:#1d2128;border:2px solid #2a2f3a;border-radius:10px;overflow:hidden}
.imgwrap{position:relative;width:100%;aspect-ratio:3/2;background:#000}
.imgwrap img{width:100%;height:100%;object-fit:cover;display:block}
.lab{padding:6px 9px 2px;font-size:14px}.lab b{color:#ffd23f}
.row{display:flex;gap:6px;padding:4px 8px 8px}
.row input{flex:1;min-width:0;padding:5px 7px;border-radius:6px;border:1px solid #333a47;background:#0e1015;color:#cde;font-size:11px}
.row button{padding:5px 12px;border-radius:6px;border:2px solid #ffd23f;background:transparent;color:#ffd23f;font-weight:800;cursor:pointer}
.row button:active{background:#ffd23f;color:#111}
.st{padding:0 9px 8px;font-size:11px;min-height:14px}
.ok{color:#42e06a}.err{color:#ff6b6b}.busy{color:#ffd23f}
</style></head><body>
<header><h1>EP027 — "Guess the Food" · live image review &amp; swap</h1>
<p>${data.questions.length} foods. Paste an image URL in any cell and hit <b>Swap</b> — it downloads, crops to 3:2, saves, and the picture updates here instantly.</p></header>
<div class="grid">${cells}</div>
<script>
async function swap(slug){
  const u=document.getElementById('u-'+slug).value.trim();
  const st=document.getElementById('s-'+slug);
  if(!u){st.textContent='paste a URL first';st.className='st err';return;}
  st.textContent='swapping…';st.className='st busy';
  try{
    const r=await fetch('/swap',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,url:u})});
    const j=await r.json();
    if(j.ok){document.getElementById('img-'+slug).src='/img/'+slug+'?v='+Date.now();st.textContent='✓ swapped';st.className='st ok';document.getElementById('u-'+slug).value='';}
    else{st.textContent='✗ '+(j.error||'failed');st.className='st err';}
  }catch(e){st.textContent='✗ '+e.message;st.className='st err';}
}
</script></body></html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?'))) {
      res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(page());
    }
    if (req.method === 'GET' && req.url.startsWith('/img/')) {
      const slug = req.url.slice(5).split('?')[0];
      const f = path.join(IMG_DIR, slug + '.jpg');
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
      return fs.createReadStream(f).pipe(res);
    }
    if (req.method === 'POST' && req.url === '/swap') {
      let body = ''; req.on('data', c => body += c);
      req.on('end', async () => {
        try {
          const { slug, url } = JSON.parse(body || '{}');
          if (!/^[a-z0-9_]+$/.test(slug || '')) throw new Error('bad slug');
          const buf = await httpGet(url);
          if (!magicOk(buf)) throw new Error('not a valid image');
          const tmp = path.join(TMP, slug + '.dl');
          fs.writeFileSync(tmp, buf);
          const out = path.join(IMG_DIR, slug + '.jpg');
          if (!normalize(tmp, out)) throw new Error('crop/encode failed');
          fs.rmSync(tmp, { force: true });
          const man = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
          man[slug] = { source: 'manual', image: url, q: 'manual-swap', dims: '1200x800' };
          fs.writeFileSync(MANIFEST, JSON.stringify(man, null, 2));
          res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true }));
        } catch (e) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: e.message })); }
      });
      return;
    }
    res.writeHead(404); res.end();
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
server.listen(PORT, '127.0.0.1', () => console.log(`EP027 review server → http://localhost:${PORT}`));
