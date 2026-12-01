/* Nous — page « Notre étoile » (/etoile, réservée à l'espace de l'administrateur et activée depuis l'administration) : position en direct de 32 Cygni, carte du ciel et viseur.
   Tout est calculé dans le téléphone, sans appel réseau. Précision d'environ un demi-degré, largement assez pour l'œil. */
(function () {
  'use strict';
  const D = Math.PI / 180;
  const STAR = { ra: 20.257867, dec: 47.714208 }; // 32 Cygni, J2000
  const START = Date.UTC(2026, 8, 20, 20, 0); // 20 septembre 2026, 22 h à Paris
  let place = { lat: 48.8989, lon: 2.0938, name: 'Depuis Saint-Germain-en-Laye' };
  const $ = id => document.getElementById(id);

  /* ---------- astronomie ---------- */
  const jd = t => t / 864e5 + 2440587.5;
  const norm = a => ((a % 360) + 360) % 360;
  // Précession simplifiée J2000 → date (suffisante sur quelques décennies)
  function precess(ra, dec, t) {
    const y = (jd(t) - 2451545) / 365.25, a = ra * 15 * D, d = dec * D;
    const dra = (3.075 + 1.336 * Math.sin(a) * Math.tan(d)) * y / 240; // secondes de temps → degrés
    const ddec = 20.04 * Math.cos(a) * y / 3600;
    return { ra: ra * 15 + dra, dec: dec + ddec };
  }
  function altaz(raDeg, decDeg, t, p) {
    const n = jd(t) - 2451545;
    const lst = norm(280.46061837 + 360.98564736629 * n + p.lon);
    const H = (lst - raDeg) * D, d = decDeg * D, f = p.lat * D;
    const sa = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H);
    const alt = Math.asin(sa);
    const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(f) * Math.sin(d) - Math.sin(f) * Math.cos(d) * Math.cos(H));
    return { alt: alt / D, az: norm(az / D) };
  }
  function sun(t) {
    const n = jd(t) - 2451545, L = norm(280.46 + 0.9856474 * n), g = norm(357.528 + 0.9856003 * n) * D;
    const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D, eps = (23.439 - 4e-7 * n) * D;
    return { ra: norm(Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / D), dec: Math.asin(Math.sin(eps) * Math.sin(lam)) / D };
  }
  const sunAlt = (t, p) => { const s = sun(t); return altaz(s.ra, s.dec, t, p).alt; };
  const starPos = (t, p) => { const q = precess(STAR.ra, STAR.dec, t); return altaz(q.ra, q.dec, t, p); };
  const DIRS = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'];
  const ABBR = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
  const dirIdx = az => Math.round(az / 22.5) % 16;
  const hhmm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  function nextDark(t, p) { for (let k = 5; k <= 1440; k += 5) { const u = t + k * 6e4; if (sunAlt(u, p) < -10) return u; } return null; }

  /* ---------- état en direct ---------- */
  function update() {
    const t = Date.now(), s = starPos(t, place), sa = sunAlt(t, place), i = dirIdx(s.az);
    $('alt').textContent = Math.round(s.alt) + '°';
    $('dir').textContent = ABBR[i];
    $('dirsub').textContent = 'direction ' + DIRS[i] + ' (' + Math.round(s.az) + '°)';
    let msg;
    if (s.alt < 0) msg = 'Elle est juste sous l\'horizon, elle remonte bientôt.';
    else if (sa > -6) { const n = nextDark(t, place); msg = 'Elle est là, mais le Soleil la cache.' + (n ? ' Rendez-vous ce soir vers ' + hhmm(n) + '.' : ''); }
    else if (sa > -10) msg = 'La nuit tombe : elle va apparaître d\'une minute à l\'autre.';
    else if (s.alt > 70) msg = 'Il fait nuit. Lève les yeux : elle est presque au-dessus de toi.';
    else if (s.alt < 15) msg = 'Il fait nuit. Elle est basse, vers le ' + DIRS[i] + ' : cherche un horizon dégagé.';
    else msg = 'Il fait nuit. Regarde vers le ' + DIRS[i] + ', à mi-hauteur dans le ciel.';
    $('status').textContent = msg;
    const days = Math.floor((t - START) / 864e5);
    $('days').textContent = days >= 0 ? days.toLocaleString('fr-FR') : '0';
    draw(t);
  }

  /* ---------- carte du ciel ---------- */
  const C = window.ETOILE_CIEL || { s: [], l: [], n: [] };
  function draw(t) {
    const cv = $('sky'), dpr = Math.min(window.devicePixelRatio || 1, 3), w = cv.clientWidth || 300;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr); }
    const g = cv.getContext('2d'), S = cv.width, c = S / 2, R = S * 0.44, k = S / 600;
    const proj = (alt, az) => { const r = R * (90 - alt) / 90; return [c - r * Math.sin(az * D), c - r * Math.cos(az * D)]; };
    g.clearRect(0, 0, S, S);
    const day = sunAlt(t, place) > -6;
    g.fillStyle = day ? '#1c3f73' : '#0b1428'; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill();
    g.strokeStyle = 'rgba(226,194,122,.18)'; g.lineWidth = k;
    for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.arc(c, c, R * f, 0, 7); g.stroke(); }
    const pos = C.s.map(s => { const q = precess(s[0], s[1], t); const a = altaz(q.ra, q.dec, t, place); return a.alt > 0 ? proj(a.alt, a.az) : null; });
    g.strokeStyle = 'rgba(226,194,122,.5)'; g.lineWidth = 1.4 * k; g.beginPath();
    for (const [a, b] of C.l) if (pos[a] && pos[b]) { g.moveTo(pos[a][0], pos[a][1]); g.lineTo(pos[b][0], pos[b][1]); }
    g.stroke();
    g.fillStyle = day ? 'rgba(244,241,232,.45)' : '#f4f1e8';
    C.s.forEach((s, i) => { const p = pos[i]; if (!p) return; g.beginPath(); g.arc(p[0], p[1], Math.max(0.7, 3.6 - 0.62 * s[2]) * k, 0, 7); g.fill(); });
    g.fillStyle = 'rgba(226,194,122,.8)'; g.font = `${11 * k}px -apple-system, sans-serif`; g.textAlign = 'left';
    for (const [name, i] of C.n) if (pos[i]) g.fillText(name.toUpperCase(), pos[i][0] + 8 * k, pos[i][1] + 14 * k);
    const sp = starPos(t, place);
    if (sp.alt > 0) {
      const [x, y] = proj(sp.alt, sp.az), pulse = 1 + 0.15 * Math.sin(Date.now() / 400);
      g.strokeStyle = '#e2c27a'; g.lineWidth = 2 * k; g.beginPath(); g.arc(x, y, 11 * k * pulse, 0, 7); g.stroke();
      g.globalAlpha = .45; g.beginPath(); g.arc(x, y, 18 * k * pulse, 0, 7); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(x, y, 3.6 * k, 0, 7); g.fill();
      g.fillStyle = '#e2c27a'; g.font = `italic ${16 * k}px Georgia, serif`; g.textAlign = 'center'; g.fillText('Morgane Cherigie', x, y - 24 * k);
    }
    g.strokeStyle = '#c9a55c'; g.lineWidth = 2 * k; g.beginPath(); g.arc(c, c, R, 0, 7); g.stroke();
    g.fillStyle = '#c9a55c'; g.font = `${14 * k}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', c, c - R - 16 * k); g.fillText('S', c, c + R + 16 * k); g.fillText('E', c - R - 16 * k, c); g.fillText('O', c + R + 16 * k, c);
    g.textBaseline = 'alphabetic';
  }

  /* ---------- position ---------- */
  $('geo').addEventListener('click', () => {
    if (!navigator.geolocation) return;
    $('geo').textContent = 'Localisation…';
    navigator.geolocation.getCurrentPosition(p => {
      place = { lat: p.coords.latitude, lon: p.coords.longitude, name: 'Depuis ta position' };
      $('where').textContent = place.name; $('geo').hidden = true; update();
    }, () => { $('geo').textContent = 'Position refusée'; }, { maximumAge: 6e5, timeout: 15000 });
  });

  /* ---------- viseur ---------- */
  let heading = null, pitch = null, found = false, absolute = false;
  function onOrient(e) {
    if (typeof e.webkitCompassHeading === 'number') heading = e.webkitCompassHeading;
    else if (e.absolute || absolute) { if (e.alpha == null) return; heading = norm(360 - e.alpha); }
    else return;
    if (e.beta == null) return;
    pitch = Math.max(-90, Math.min(90, e.beta - 90)); // téléphone vertical = horizon, incliné vers soi = vers le ciel
    aimFrame();
  }
  function aimFrame() {
    if (heading == null) return;
    const s = starPos(Date.now(), place);
    const dAz = ((s.az - heading + 540) % 360) - 180, dAlt = s.alt - pitch;
    const close = Math.abs(dAz) * Math.cos(Math.min(80, Math.abs(s.alt)) * D) < 8 && Math.abs(dAlt) < 8;
    $('arrow').style.transform = `rotate(${Math.atan2(dAz, dAlt) / D}deg)`;
    $('arrow').style.opacity = close ? 0 : 1; $('fdot').hidden = !close; $('ring').classList.toggle('on', close);
    let h;
    if (close) h = 'Elle est là, juste devant toi.';
    else if (Math.abs(dAz) > 20) h = dAz > 0 ? 'Tourne-toi vers la droite…' : 'Tourne-toi vers la gauche…';
    else h = dAlt > 0 ? 'Lève encore le téléphone…' : 'Baisse un peu le téléphone…';
    $('fhint').textContent = h;
    $('fnum').textContent = 'Elle est à ' + Math.round(s.alt) + '° de hauteur, vers le ' + DIRS[dirIdx(s.az)];
    if (close && !found && navigator.vibrate) navigator.vibrate([60, 60, 120]);
    found = close;
  }
  async function openFinder() {
    $('finder').hidden = false; $('fhint').textContent = 'Lève ton téléphone vers le ciel, dos vers les étoiles.';
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') throw 0; } }
    catch (e) { $('fhint').textContent = 'Sans accès à la boussole, utilise la carte : direction ' + $('dirsub').textContent.replace('direction ', '') + '.'; return; }
    if ('ondeviceorientationabsolute' in window) { absolute = true; window.addEventListener('deviceorientationabsolute', onOrient); }
    else window.addEventListener('deviceorientation', onOrient);
    setTimeout(() => { if (heading == null) $('fhint').textContent = 'Ce téléphone ne donne pas sa boussole au navigateur. Suis la carte : direction ' + DIRS[dirIdx(starPos(Date.now(), place).az)] + '.'; }, 2500);
    $('fnum').textContent = 'Si la flèche hésite, dessine un 8 dans l\'air avec le téléphone pour calibrer la boussole.';
  }
  function closeFinder() {
    $('finder').hidden = true; heading = null;
    window.removeEventListener('deviceorientationabsolute', onOrient); window.removeEventListener('deviceorientation', onOrient);
  }
  $('aim').addEventListener('click', openFinder);
  $('fclose').addEventListener('click', closeFinder);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('finder').hidden) closeFinder(); });

  update();
  setInterval(update, 30000);
  (function anim() { if (!document.hidden) draw(Date.now()); setTimeout(() => requestAnimationFrame(anim), 120); })();
  window.addEventListener('resize', () => draw(Date.now()));
  if (typeof module !== 'undefined') module.exports = { starPos, sunAlt };
})();
