// v8 (27-01-01): 루트 지도 자료(maps.js)를 저장본에 넣음. 인터넷 없이도 "루트 지도 보기"가 열림.
//   파일이 서버에 없으면(404) 저장하지 않고 그대로 넘김. 화면은 파일이 없으면 지도 단추를 안 보임. 저장본 이름(sori-v3, sori-dl)은 그대로.
// v7 (26-12-31): 화면 v45가 읽는 FAQ(faq.js)와 참고한 자료(refs.js)를 저장본에 넣음. 인터넷 없이도 입장 정보와 자주 묻는 질문이 보임.
//   두 파일이 서버에 없으면(404) 저장하지 않고 그대로 넘김. 화면은 파일이 없어도 돌아감. 저장본 이름(sori-v3, sori-dl)은 그대로.
// v6 (26-12-16): 녹음이 sori-api Worker(Cloudflare R2, 다른 출처)로 옮겨 감. 화면 v44와 함께 sw.js로 올림.
//   1) Worker의 /a/ 녹음도 미리 받기(sori-dl)에 있으면 저장본에서 꺼내 줌. 키는 표(?t=) 없는 주소(출처 + 경로).
//   2) 옛 GitHub 주소(/sori-audio-N/목소리/파일)로 오는 요청도 Worker 주소 키로 찾아 줌(Worker가 안 돼 옛 주소로 되돌아갔을 때).
//   옛 미리 받기 키는 화면(v44 dlMigrate)이 Worker 주소 키로 옮김. 저장본 이름(sori-v3, sori-dl)은 그대로.
// v5 (26-12-14): 사진 출처 파일(photo_credits.js)을 저장본에 넣음. 쇤브룬 궁전 사진(images/sch.jpg)을 출처가 분명한 사진으로 바꿔서,
//   미리 받기에 남은 옛 사진은 지움(새 사진과 출처 표기가 어긋나지 않게). 저장본 이름(sori-v3)은 그대로.
// v4 (26-12-14): 플레이 스토어 앱(TWA) 준비하며 고침.
//   1) 첫 화면(./ 또는 index.html, 200)만 "./"로 저장. v3는 연 화면을 모두 "./"로 저장해서 privacy.html이나 404 화면이 인터넷 없을 때 첫 화면 자리에 뜰 수 있었음.
//   2) soon.js, search_dict.js, manifest, 아이콘도 저장본에 넣음(인터넷 없을 때 '준비 중' 목록과 검색이 그대로 되게).
//   3) 오래된 저장본은 sori- 로 시작하는 것만 지움. v3는 KEEP 밖의 저장본을 모두 지워서 같은 주소(/korea/)의 영어 앱 저장본(sorikr-*)까지 지울 수 있었음.
// v3 (26-11-12): 녹음이 sori-audio-N 저장소(같은 출처 /sori-audio-N/...)로 옮겨 가서, 미리 받은 녹음 꺼내기에 그 경로도 넣음.
// v2 (26-11-09): 미리 받기. 화면과 guide_data.js, chime.wav는 늘 인터넷에서 새로 받고 끊겼을 때만 저장본.
// 사진과 녹음은 '미리 받기'로 받아 둔 것(sori-dl)만 저장본에서 꺼내고, 나머지는 그대로 인터넷에서.
const C = "sori-v3", DL = "sori-dl", KEEP = [C, DL];
const API = "https://sori-api.soritravel-app.workers.dev";
const GH = /^\/sori-audio-\d+\/([a-z0-9]+\/[a-z0-9]+_\d{2,3}\.mp3)$/;
const BASE = ["guide_data.js", "chime.wav", "soon.js", "search_dict.js", "photo_credits.js", "faq.js", "refs.js", "maps.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const SWAPPED = ["images/sch.jpg"];  // v5: 사진을 바꾼 곳. 미리 받기의 옛 사진을 지움
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => Promise.all([c.add(new Request("./", { cache: "reload" })), ...BASE.map(f => c.add(new Request(f, { cache: "reload" })).catch(() => {}))])));
});
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("sori-") && !KEEP.includes(k)).map(k => caches.delete(k))))
    .then(() => caches.open(DL)).then(c => Promise.all(SWAPPED.map(f => c.delete(new URL(f, self.registration.scope).href))))
    .then(() => self.clients.claim())
));
async function ranged(res, req) {  // 녹음은 재생기가 부분(Range)으로 달라고 하므로 잘라서 206으로
  const r = req.headers.get("range"); if (!r) return res;
  const buf = await res.arrayBuffer(), n = buf.byteLength, m = /bytes=(\d*)-(\d*)/.exec(r);
  let s = 0, en = n - 1;
  if (m && m[1]) { s = +m[1]; if (m[2]) en = Math.min(+m[2], n - 1); } else if (m && m[2]) { s = Math.max(0, n - +m[2]); }
  return new Response(buf.slice(s, en + 1), { status: 206, headers: { "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
    "Content-Range": `bytes ${s}-${en}/${n}`, "Content-Length": String(en - s + 1), "Accept-Ranges": "bytes" } });
}
// 미리 받은 것이 있으면 저장본, 없으면 인터넷(keys 중 먼저 찾은 것)
const fromDL = (req, keys) => caches.open(DL).then(async c => { for (const k of keys) { const hit = await c.match(k); if (hit) return ranged(hit, req); } return fetch(req); });
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === API) { if (u.pathname.startsWith("/a/")) e.respondWith(fromDL(req, [API + u.pathname])); return; }   // v6
  if (u.origin !== location.origin) return;
  const scope = new URL(self.registration.scope).pathname, rel = u.pathname.startsWith(scope) ? u.pathname.slice(scope.length) : "";
  if (req.mode === "navigate") {
    const home = rel === "" || rel === "index.html";
    e.respondWith(fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(r => {
      if (home && r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put("./", copy)); } return r;
    }).catch(() => home ? caches.open(C).then(c => c.match("./")).then(hit => hit || Response.error()) : Response.error()));
  } else if (BASE.includes(rel)) {
    e.respondWith(fetch(req.url, { cache: "no-cache" }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(rel, copy)); } return r;
    }).catch(() => caches.open(C).then(c => c.match(rel)).then(hit => hit ? ranged(hit, req) : Response.error())));
  } else if (rel.startsWith("images/") || rel.startsWith("audio/") || rel.startsWith("sori-audio-")) {
    const m = GH.exec(u.pathname), keys = [u.origin + u.pathname];
    if (m) keys.push(API + "/a/" + m[1]);   // v6: 옛 주소로 와도 Worker 주소 키로 받아 둔 것을 꺼냄
    e.respondWith(fromDL(req, keys));
  }
});
