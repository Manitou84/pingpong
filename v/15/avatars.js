// Avatar «mosse speciali» a tema ping pong (disegni originali). Ognuno sceglie il suo nel profilo (scheda Gruppo).
// Ogni disegno è un SVG quadrato 64×64; gli id interni hanno il prefisso del codice, così non si scontrano tra loro.
(function () {
  const svg = (k, c1, c2, body, defs = "") => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
    <radialGradient id="${k}bg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>
    <radialGradient id="${k}ball" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="#F1F3F8"/><stop offset="1" stop-color="#C9CFDC"/></radialGradient>
    <filter id="${k}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>${defs}</defs>
    <circle cx="32" cy="32" r="32" fill="url(#${k}bg)"/><g>${body}</g></svg>`;
  const ball = (k, cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${k}ball)"/><circle cx="${cx - r * .35}" cy="${cy - r * .4}" r="${r * .22}" fill="#FFFFFF" opacity=".95"/>`;
  const paddle = (fill, rot, x = 32, y = 30, s = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="-4" y="9" width="8" height="19" rx="3.5" fill="#B9773A"/><rect x="-4" y="9" width="8" height="4" fill="#8E5626"/><rect x="-1" y="15" width="2" height="11" rx="1" fill="#D79A5C" opacity=".7"/>
    <circle r="15" fill="${fill}"/><circle r="15" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2"/><ellipse cx="-5" cy="-6" rx="6" ry="4" fill="#FFFFFF" opacity=".22" transform="rotate(-30 -5 -6)"/></g>`;
  const flame = (k, d, c1 = "#FFD166", c2 = "#F77F00") => `<path d="${d}" fill="url(#${k}fl)"/>`;
  const flDef = (k, c1 = "#FFE08A", c2 = "#F3722C", c3 = "#D00000") => `<linearGradient id="${k}fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c3}"/><stop offset=".5" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
  const stars = (pts, col = "#FFFFFF") => pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`).join("");
  const bolt = (d, fill = "#FFE45E") => `<path d="${d}" fill="${fill}" stroke="#FFFFFF" stroke-width="1" stroke-linejoin="round"/>`;
  const A = {};
  const add = (k, n, make) => { A[k] = { n, svg: make(k) }; };

  add("a01", "Racchetta di fuoco", k => svg(k, "#7A1F00", "#2B0A00",
    `<g filter="url(#${k}glow)" opacity=".7">${flame(k, "M32 62c-16 0-24-12-19-27 2 6 6 9 9 7-5-11 2-20 9-27 0 9 4 12 7 9 0-7 4-11 9-14-2 11 6 16 4 27 3-2 6-6 6-10 5 14-3 35-25 35z")}</g>` + flame(k, "M32 60c-14 0-21-11-17-24 2 5 5 8 8 6-4-10 2-18 8-24 0 8 4 10 6 8 0-6 4-10 8-12-2 10 6 14 4 24 3-2 5-5 5-9 4 12-3 31-22 31z") + paddle("#E63946", -20, 33, 30) + `<circle cx="33" cy="22" r="7" fill="#FFD166" opacity=".35" filter="url(#${k}glow)"/>`, flDef(k)));
  add("a02", "Tiro del fulmine", k => svg(k, "#2B4CFF", "#0A1240",
    `<path d="M10 14l10 6M8 30h10M12 46l9-6" stroke="#8FD3FF" stroke-width="2" stroke-linecap="round" opacity=".8"/>` +
    `<g filter="url(#${k}glow)">${bolt("M36 6L22 34h10l-6 24 20-32H35l7-20z", "#FFF07A")}</g>` + bolt("M36 6L22 34h10l-6 24 20-32H35l7-20z") + ball(k, 46, 44, 8)));
  add("a03", "Top spin del demone", k => svg(k, "#8B0000", "#1A0005",
    `<path d="M20 20c-4-6-4-12 0-16 0 6 3 9 7 10zM44 20c4-6 4-12 0-16 0 6-3 9-7 10z" fill="#2B0A0A" stroke="#FF4D4D" stroke-width="1.2"/>` +
    `<circle cx="32" cy="34" r="16" fill="url(#${k}ball)"/><path d="M22 30l7 3M42 30l-7 3" stroke="#B00000" stroke-width="2.6" stroke-linecap="round"/>` +
    `<circle cx="27" cy="35" r="2.4" fill="#FF2E2E"/><circle cx="37" cy="35" r="2.4" fill="#FF2E2E"/><path d="M25 42q7 4 14 0" fill="none" stroke="#3A0000" stroke-width="2.2" stroke-linecap="round"/><path d="M28 42.5l1.5 3 1.5-2.6M34 42.5l1.5 2.6 1.5-3" fill="#FFFFFF"/>` +
    `<path d="M10 40a23 23 0 0 0 44 0M12 26a21 21 0 0 1 40-2" fill="none" stroke="#FF4D4D" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round"/>`));
  add("a04", "Artiglio del drago", k => svg(k, "#1E8E3E", "#062B12",
    `<g filter="url(#${k}glow)" opacity=".8"><path d="M14 12l22 40M24 8l20 40M34 6l18 36" stroke="#7CFF9E" stroke-width="4" stroke-linecap="round"/></g>` +
    `<path d="M14 12l22 40M24 8l20 40M34 6l18 36" stroke="#E9FFE9" stroke-width="2.2" stroke-linecap="round"/>` + ball(k, 20, 44, 9)));
  add("a05", "Servizio di ghiaccio", k => svg(k, "#7FDBFF", "#0B4F7A",
    `<g stroke="#E6FBFF" stroke-width="2.4" stroke-linecap="round">${[0, 60, 120].map(a => `<path d="M32 10v44M28 14l4 4 4-4M28 50l4-4 4 4" transform="rotate(${a} 32 32)"/>`).join("")}</g>` +
    `<circle cx="32" cy="32" r="12" fill="url(#${k}ball)" stroke="#BDEFFF" stroke-width="2"/><path d="M26 28l4 2-3 3 4 1" fill="none" stroke="#8ECFEA" stroke-width="1.4"/>`));
  add("a06", "Tornado di rovescio", k => svg(k, "#6C7A89", "#1E2630",
    `<g fill="none" stroke="#E9EEF5" stroke-linecap="round"><path d="M12 14h40" stroke-width="4"/><path d="M16 24h32" stroke-width="3.6" opacity=".9"/><path d="M20 33h24" stroke-width="3.2" opacity=".8"/><path d="M24 42h16" stroke-width="2.8" opacity=".7"/><path d="M28 50h8" stroke-width="2.4" opacity=".6"/></g>` + ball(k, 46, 46, 7)));
  add("a07", "Pozione esplosiva", k => svg(k, "#2D6A4F", "#071A12",
    `<path d="M27 10h10v9c8 3 13 10 13 19a18 18 0 0 1-36 0c0-9 5-16 13-19z" fill="#D8F3DC" opacity=".25" stroke="#B7E4C7" stroke-width="2"/><rect x="25" y="7" width="14" height="5" rx="2" fill="#8B5A2B"/>` +
    `<path d="M16 38a16 16 0 0 0 32 0c0-3-1-6-2-8H18c-1 2-2 5-2 8z" fill="#52FF8F" opacity=".85"/><circle cx="32" cy="38" r="16" fill="#52FF8F" opacity=".35" filter="url(#${k}glow)"/>` +
    ball(k, 32, 41, 6) + `<circle cx="24" cy="34" r="2" fill="#FFFFFF" opacity=".8"/><circle cx="40" cy="44" r="1.6" fill="#FFFFFF" opacity=".8"/><circle cx="36" cy="30" r="1.3" fill="#FFFFFF" opacity=".8"/>`));
  add("a08", "Racchetta dell'ombra", k => svg(k, "#4B1D6B", "#0B0514",
    `<circle cx="32" cy="28" r="20" fill="#B266FF" opacity=".45" filter="url(#${k}glow)"/>` + paddle("#140A1F", 0, 32, 26) +
    `<path d="M24 24l5 2M40 24l-5 2" stroke="#D9A6FF" stroke-width="2" stroke-linecap="round"/><ellipse cx="26.5" cy="28" rx="2.6" ry="1.6" fill="#E9C8FF"/><ellipse cx="37.5" cy="28" rx="2.6" ry="1.6" fill="#E9C8FF"/>`));
  add("a09", "Colpo vulcanico", k => svg(k, "#FF6B35", "#3D0C02",
    `<path d="M8 58l16-26h16l16 26z" fill="#2B1A14"/><path d="M24 32h16l-3 5H27z" fill="#FF4500"/>` +
    flame(k, "M26 34c-4-8 2-12 2-18 3 4 4 2 4-2 3 4 6 6 4 12 3-2 4-4 4-6 2 6 0 12-4 14z") + `<path d="M20 44l-3 8M30 40l-1 10M42 44l3 8" stroke="#FF8C42" stroke-width="2" stroke-linecap="round"/>` + ball(k, 32, 12, 7), flDef(k)));
  add("a10", "Muro d'acciaio", k => svg(k, "#9AA5B1", "#323A45",
    `<path d="M32 8l20 7v15c0 13-9 21-20 26-11-5-20-13-20-26V15z" fill="#D6DCE4" stroke="#FFFFFF" stroke-width="2"/><path d="M32 12l16 6v12c0 10-7 17-16 21z" fill="#AAB4C0"/>` + ball(k, 32, 30, 8)));
  add("a11", "Re del tavolo", k => svg(k, "#F9C74F", "#9C5A00",
    `<path d="M14 26l8 9 10-15 10 15 8-9-3 18H17z" fill="#FFE08A" stroke="#7A4A00" stroke-width="1.6" stroke-linejoin="round"/>${stars([[14, 25, 2.6], [32, 19, 2.6], [50, 25, 2.6]], "#FFFFFF")}<rect x="17" y="44" width="30" height="6" rx="2" fill="#E0A82E"/>` + ball(k, 32, 36, 5.5)));
  add("a12", "Sfera della strega", k => svg(k, "#6A0572", "#12001A",
    `<path d="M18 52h28l-4-6H22z" fill="#3B2314"/><path d="M14 56h36" stroke="#5C3A21" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="32" cy="30" r="18" fill="#C77DFF" opacity=".5" filter="url(#${k}glow)"/><circle cx="32" cy="30" r="16" fill="#7B2CBF" opacity=".6" stroke="#E0AAFF" stroke-width="2"/>` +
    `<path d="M22 26q10-8 20 0q-10 8-20 0z" fill="#E0AAFF" opacity=".5"/>` + ball(k, 32, 30, 6) + `<ellipse cx="25" cy="22" rx="4" ry="2.4" fill="#FFFFFF" opacity=".35" transform="rotate(-30 25 22)"/>`));
  add("a13", "Taglio del samurai", k => svg(k, "#F4F1E8", "#BFB49A",
    `<circle cx="32" cy="32" r="17" fill="#D62828"/><path d="M8 52L56 12" stroke="#1F2430" stroke-width="3" stroke-linecap="round"/><path d="M10 50L54 14" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>` +
    `<path d="M8 52l-3 3M12 49l-4 2" stroke="#1F2430" stroke-width="3" stroke-linecap="round"/>` + ball(k, 44, 44, 6) + ball(k, 20, 22, 6)));
  add("a14", "Occhio del falco", k => svg(k, "#E9C46A", "#6B4E16",
    `<path d="M6 32q26-24 52 0q-26 24-52 0z" fill="#FFFFFF"/><circle cx="32" cy="32" r="11" fill="#2A9D8F"/><circle cx="32" cy="32" r="5.5" fill="#0B1F1C"/>` + ball(k, 35, 29, 2.6) +
    `<path d="M6 32q26-24 52 0" fill="none" stroke="#3D2B00" stroke-width="2.4"/>`));
  add("a15", "Colpo del ninja", k => svg(k, "#2D2D2D", "#050505",
    `<circle cx="32" cy="32" r="18" fill="url(#${k}ball)"/><path d="M14 28h36v9H14z" fill="#1F1F1F"/><path d="M50 30l8-5M50 34l9 1" stroke="#D62828" stroke-width="3" stroke-linecap="round"/><rect x="14" y="28" width="36" height="2" fill="#D62828"/>` +
    `<path d="M23 32l6 1.5M41 32l-6 1.5" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>`));
  add("a16", "Pallina fantasma", k => svg(k, "#6A5ACD", "#1B1440",
    `<path d="M16 34a16 16 0 0 1 32 0v18l-5-4-5 4-6-4-5 4-6-4-5 4z" fill="#FFFFFF" opacity=".95"/><ellipse cx="26" cy="33" rx="2.6" ry="3.6" fill="#1B1440"/><ellipse cx="38" cy="33" rx="2.6" ry="3.6" fill="#1B1440"/><ellipse cx="32" cy="41" rx="3" ry="2.4" fill="#1B1440"/>` +
    `<circle cx="32" cy="34" r="20" fill="#B7A8FF" opacity=".25" filter="url(#${k}glow)"/>`));
  add("a17", "Rune del negromante", k => svg(k, "#1B4332", "#020A06",
    `<circle cx="32" cy="32" r="24" fill="none" stroke="#74F2A8" stroke-width="2" opacity=".9"/><circle cx="32" cy="32" r="18" fill="none" stroke="#74F2A8" stroke-width="1.2" stroke-dasharray="3 3"/>` +
    `<g stroke="#B7FFD3" stroke-width="2" stroke-linecap="round" fill="none">${[0, 72, 144, 216, 288].map(a => `<path d="M32 4l3 5-3 3-3-3z" transform="rotate(${a} 32 32)"/>`).join("")}</g>` +
    `<path d="M32 10L45 50 12 25h40L19 50z" fill="none" stroke="#74F2A8" stroke-width="1.4" opacity=".7"/><circle cx="32" cy="32" r="12" fill="#74F2A8" opacity=".3" filter="url(#${k}glow)"/>` + ball(k, 32, 32, 7)));
  add("a18", "Racchetta runica", k => svg(k, "#3A2A1A", "#0E0805",
    `<circle cx="32" cy="27" r="18" fill="#4CC9F0" opacity=".35" filter="url(#${k}glow)"/>` + paddle("#2B2D42", 0, 32, 27) +
    `<g fill="none" stroke="#8EE6FF" stroke-width="1.8" stroke-linecap="round"><path d="M26 15v9l4-4M34 17l4 6h-6M24 30h6l-3 5M36 29v7M33 33h6"/></g>`));
  add("a19", "Rovescio del vento", k => svg(k, "#A8E6CF", "#2E7D6B",
    `<g fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"><path d="M8 22h30a6 6 0 1 0-6-6"/><path d="M8 32h40a6 6 0 1 1-6 6"/><path d="M8 42h22a5 5 0 1 1-5 5"/></g>` + ball(k, 50, 22, 7)));
  add("a20", "Servizio del vampiro", k => svg(k, "#7B0828", "#14010A",
    `<path d="M6 30c6-8 12-8 14-2 2-6 6-6 8-2M58 30c-6-8-12-8-14-2-2-6-6-6-8-2" fill="#1A0008" stroke="#1A0008" stroke-width="2"/><path d="M4 32q8-14 18-4q-6-2-8 6q-4-4-10-2zM60 32q-8-14-18-4q6-2 8 6q4-4 10-2z" fill="#2A0010"/>` +
    `<circle cx="32" cy="32" r="14" fill="url(#${k}ball)"/><circle cx="27" cy="30" r="2.2" fill="#B00020"/><circle cx="37" cy="30" r="2.2" fill="#B00020"/><path d="M26 37q6 3 12 0" fill="none" stroke="#3A0010" stroke-width="2"/><path d="M28 37.6l1.4 3.6 1.4-3.2M33.2 37.8l1.4 3.2 1.4-3.6" fill="#FFFFFF"/>`));
  add("a21", "Tentacolo del mostro marino", k => svg(k, "#0077B6", "#012A4A",
    `<path d="M4 50q7-5 14 0t14 0 14 0 14 0v14H4z" fill="#00B4D8" opacity=".7"/>` +
    `<path d="M24 54C18 44 20 34 30 30c8-3 14-9 12-17-1-5-6-6-8-3 4-1 5 4 1 7-6 5-16 6-20 16-3 8 0 16 9 21z" fill="#7B2CBF" stroke="#3C096C" stroke-width="1.4"/>` +
    `<path d="M24 54C20 46 21 38 28 34" fill="none" stroke="#C77DFF" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>` +
    [[22, 48], [21, 41], [25, 35], [31, 31], [37, 26], [40, 19]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${2.2 - i * .18}" fill="#E0AAFF" stroke="#5A189A" stroke-width=".8"/>`).join("") +
    `<path d="M4 56q7-5 14 0t14 0 14 0 14 0" fill="none" stroke="#CAF0F8" stroke-width="2"/>` + ball(k, 46, 12, 5.5)));
  add("a22", "Pallina bomba", k => svg(k, "#FCA311", "#7A3E00",
    `<circle cx="30" cy="36" r="17" fill="#1F2430"/><circle cx="24" cy="30" r="4" fill="#FFFFFF" opacity=".25"/><rect x="34" y="16" width="8" height="7" rx="1.5" fill="#3A3F4B" transform="rotate(35 38 19)"/>` +
    `<path d="M42 16q4-6 10-4" fill="none" stroke="#C9A36A" stroke-width="2"/><g filter="url(#${k}glow)">${stars([[53, 11, 4]], "#FFE45E")}</g>${stars([[53, 11, 2]], "#FFFFFF")}` +
    `<path d="M23 38l5 1M33 38l5-1" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><path d="M25 44q5 3 10 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>`));
  add("a23", "Ali della fenice", k => svg(k, "#FF9F1C", "#7A1E00",
    `<path d="M32 36C20 20 8 22 4 14c2 14 10 20 20 24-8 0-14-2-18-6 4 10 14 12 22 10z" fill="url(#${k}fl)"/><path d="M32 36c12-16 24-14 28-22-2 14-10 20-20 24 8 0 14-2 18-6-4 10-14 12-22 10z" fill="url(#${k}fl)"/>` +
    flame(k, "M28 54c-6-6-2-12 0-16 2 4 3 2 4-2 2 4 6 8 4 12 2-1 3-3 3-5 2 6-1 10-5 11z") + ball(k, 32, 34, 8), flDef(k, "#FFF3B0", "#FF9F1C", "#C1121F")));
  add("a24", "Campione leggendario", k => svg(k, "#FFD166", "#8A5A00",
    `<g fill="#2D6A4F">${[0, 1, 2, 3, 4].map(i => `<ellipse cx="${13 + i * 1.2}" cy="${46 - i * 7}" rx="5" ry="2.4" transform="rotate(${-50 + i * 12} ${13 + i * 1.2} ${46 - i * 7})"/><ellipse cx="${51 - i * 1.2}" cy="${46 - i * 7}" rx="5" ry="2.4" transform="rotate(${50 - i * 12} ${51 - i * 1.2} ${46 - i * 7})"/>`).join("")}</g>` +
    `<path d="M22 14h20v10a10 10 0 0 1-20 0z" fill="#FFF0B3" stroke="#7A4A00" stroke-width="1.6"/><path d="M22 17h-5a5 5 0 0 0 5 8M42 17h5a5 5 0 0 1-5 8" fill="none" stroke="#7A4A00" stroke-width="2"/>` +
    `<rect x="29" y="33" width="6" height="7" fill="#E0A82E"/><rect x="23" y="40" width="18" height="6" rx="1.5" fill="#B8860B"/>` + ball(k, 32, 21, 4.5) + stars([[10, 12, 1.6], [54, 12, 1.6], [32, 6, 1.2]], "#FFFFFF")));

  add("a25", "Servizio del ciclone", k => svg(k, "#7B2FF7", "#160440",
    `<g fill="none" stroke-linecap="round"><path d="M32 32m-4 0a4 4 0 1 1 8 0a8 8 0 1 1-16 0a12 12 0 1 1 24 0a16 16 0 1 1-32 0a20 20 0 1 1 40 0" stroke="#D9B8FF" stroke-width="2.6" opacity=".9"/></g>` +
    `<path d="M32 32m-4 0a4 4 0 1 1 8 0a8 8 0 1 1-16 0a12 12 0 1 1 24 0a16 16 0 1 1-32 0a20 20 0 1 1 40 0" fill="none" stroke="#B266FF" stroke-width="6" opacity=".35" filter="url(#${k}glow)"/>` + ball(k, 52, 33, 6)));
  add("a26", "Schiacciata del titano", k => svg(k, "#FFC300", "#7A3E00",
    `<g stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" opacity=".9">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M32 44l0 -9" transform="rotate(${a} 32 44) translate(0 -8)"/>`).join("")}</g>` +
    `<circle cx="32" cy="44" r="9" fill="#FFF3B0" opacity=".6" filter="url(#${k}glow)"/>` + ball(k, 32, 44, 6) + paddle("#7A1E1E", 150, 30, 22, .85) +
    `<path d="M8 58h48" stroke="#5A2E00" stroke-width="3" stroke-linecap="round"/>`));
  // ---------- mosse speciali: si sbloccano con le imprese (bordo dorato) ----------
  const oro = (k, body) => body + `<circle cx="32" cy="32" r="30.5" fill="none" stroke="#F5C542" stroke-width="3"/><circle cx="32" cy="32" r="28" fill="none" stroke="#FFF3B0" stroke-width=".8" opacity=".7"/>`;
  add("a27", "Drago d'oro", k => svg(k, "#FFB703", "#6B2A00", oro(k,
    `<path d="M14 40c4-14 16-22 30-20-6 2-10 6-11 10 6-3 13-2 17 3-7-1-12 1-15 5 4 0 8 2 10 6-9-3-19-1-31 6z" fill="#FFE08A" stroke="#8A4B00" stroke-width="1.4"/>` +
    `<circle cx="40" cy="24" r="1.8" fill="#8A0000"/><path d="M44 20l6-6M40 18l2-8" stroke="#FFE08A" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M48 42c4 0 8-3 9-7" stroke="#FF6B00" stroke-width="3" stroke-linecap="round" filter="url(#${k}glow)"/>` + ball(k, 50, 46, 5))));
  add("a28", "Martello del colosso", k => svg(k, "#9AA6B2", "#1F2933", oro(k,
    `<rect x="29" y="22" width="6" height="34" rx="2.5" fill="#8E5626"/><rect x="16" y="12" width="32" height="14" rx="3" fill="#D9E2EC" stroke="#52606D" stroke-width="1.5"/>` +
    `<path d="M20 15h24" stroke="#FFFFFF" stroke-width="1.5" opacity=".7"/><path d="M10 34l6-3M54 34l-6-3M12 44l6-1M52 44l-6-1" stroke="#FFF3B0" stroke-width="2.2" stroke-linecap="round"/>` + ball(k, 32, 46, 5))));
  add("a29", "Lama del re", k => svg(k, "#4C6FFF", "#0B1B4D", oro(k,
    `<path d="M32 8l4 6v28h-8V14z" fill="#E6ECF5" stroke="#9AA9BF" stroke-width="1"/><path d="M32 10v31" stroke="#9AA9BF" stroke-width="1.2"/>` +
    `<rect x="20" y="41" width="24" height="5" rx="2.5" fill="#F5C542"/><rect x="29.5" y="46" width="5" height="10" rx="2" fill="#6B3A12"/><circle cx="32" cy="58" r="3" fill="#F5C542"/>` +
    `<circle cx="32" cy="22" r="10" fill="#9FC5FF" opacity=".35" filter="url(#${k}glow)"/>`)));
  add("a30", "Corona dei mille regni", k => svg(k, "#B5179E", "#2B0A3D", oro(k,
    `<path d="M14 42l3-18 9 9 6-14 6 14 9-9 3 18z" fill="#F5C542" stroke="#8A5A00" stroke-width="1.5"/><rect x="14" y="42" width="36" height="6" rx="2" fill="#E0A82E"/>` +
    `<circle cx="32" cy="35" r="3.2" fill="#E63946"/><circle cx="22" cy="38" r="2.4" fill="#4CC9F0"/><circle cx="42" cy="38" r="2.4" fill="#4CC9F0"/>` +
    `<circle cx="17" cy="23" r="2" fill="#FFF3B0"/><circle cx="32" cy="18" r="2" fill="#FFF3B0"/><circle cx="47" cy="23" r="2" fill="#FFF3B0"/>` + ball(k, 32, 55, 4))));
  add("a31", "Occhio del cacciatore", k => svg(k, "#2D6A4F", "#081C15", oro(k,
    `<circle cx="32" cy="32" r="16" fill="none" stroke="#FFD166" stroke-width="2.5"/><circle cx="32" cy="32" r="9" fill="none" stroke="#FFD166" stroke-width="2"/>` +
    `<path d="M32 10v10M32 44v10M10 32h10M44 32h10" stroke="#FFD166" stroke-width="2.5" stroke-linecap="round"/>` + ball(k, 32, 32, 5) +
    `<path d="M46 14l-8 8M46 14v5M46 14h-5" stroke="#E63946" stroke-width="2.4" stroke-linecap="round"/>`)));
  add("a32", "Fenice nera", k => svg(k, "#3A0CA3", "#05010F", oro(k,
    `<path d="M32 44c-10-2-18-10-20-22 6 5 11 7 16 7-3-5-3-11 0-17 2 6 4 10 4 14 0-4 2-8 4-14 3 6 3 12 0 17 5 0 10-2 16-7-2 12-10 20-20 22z" fill="#1B1B2F" stroke="#9D4EDD" stroke-width="1.5"/>` +
    `<path d="M24 46c2 6 6 9 8 12 2-3 6-6 8-12" fill="#FF6B00" opacity=".85" filter="url(#${k}glow)"/>` + ball(k, 32, 34, 4))));
  add("a33", "Scudo dell'imbattuto", k => svg(k, "#0077B6", "#03045E", oro(k,
    `<path d="M32 10l16 6v12c0 12-7 20-16 25-9-5-16-13-16-25V16z" fill="#CAF0F8" stroke="#F5C542" stroke-width="2.5"/>` +
    `<path d="M32 16v32M20 26h24" stroke="#0077B6" stroke-width="3"/>` + ball(k, 32, 30, 4.5))));
  add("a34", "Ascia del boia", k => svg(k, "#9B2226", "#2B0506", oro(k,
    `<rect x="30" y="16" width="5" height="40" rx="2" fill="#6B3A12" transform="rotate(25 32 36)"/>` +
    `<path d="M22 12c10-2 18 2 20 10-6 0-12 3-16 8-4-6-6-12-4-18z" fill="#D9E2EC" stroke="#52606D" stroke-width="1.5" transform="rotate(25 32 36)"/>` +
    `<text x="44" y="54" font-size="11" font-weight="900" fill="#FFF3B0" font-family="sans-serif">11-0</text>`)));
  add("a35", "Stendardo del campione", k => svg(k, "#7B2CBF", "#10002B", oro(k,
    `<rect x="17" y="10" width="3.5" height="46" rx="1.6" fill="#E0A82E"/><circle cx="18.7" cy="10" r="3" fill="#F5C542"/>` +
    `<path d="M21 14h27l-5 9 5 9H21z" fill="#C1121F" stroke="#F5C542" stroke-width="1.8" stroke-linejoin="round"/>` +
    `<path d="M29 18h10v4c0 4-2 6-5 6s-5-2-5-6z" fill="#F5C542"/><path d="M29 19.5h-2.5c0 3 1.2 4 2.8 4M39 19.5h2.5c0 3-1.2 4-2.8 4" fill="none" stroke="#F5C542" stroke-width="1.3"/>` +
    `<rect x="32.8" y="27.5" width="2.4" height="2.5" fill="#F5C542"/><rect x="30.5" y="29.5" width="7" height="2" rx=".8" fill="#E0A82E"/>` + ball(k, 42, 47, 6))));
  // quali imprese sbloccano le mosse speciali
  window.AVATAR_SPECIALI = { a27: "leggenda", a28: "v100", a29: "giganti", a30: "v200", a31: "taglia", a32: "rimonta", a33: "imbattuto", a34: "cappotto", a35: "torneo" };
  // la leggenda di ogni mossa, letta nella scheda del giocatore
  window.AVATAR_BIO = { "a01": "Forgiata nella brace di una fucina dimenticata, questa racchetta non ha mai conosciuto il freddo. Ogni colpo lascia una scia di fiamme e un avversario con le sopracciglia bruciacchiate.", "a02": "Rubato a una tempesta sulle montagne del nord, il tiro del fulmine arriva prima del tuono. Chi l'ha visto partire giura di non averlo visto arrivare.", "a03": "Si dice che il primo top spin sia nato da un patto stretto a mezzanotte in una taverna maledetta. La pallina gira così forte che persino il demone si fa il segno della croce.", "a04": "Gli antichi draghi affilavano gli artigli sulle rocce; il suo padrone li affila sul tavolo. Ogni colpo è uno squarcio che nessuna difesa ricuce.", "a05": "Nato tra i ghiacci eterni, questo servizio congela il tempo per un istante. Quando l'avversario si muove, la pallina è già passata.", "a06": "Un vento impetuoso si avvolge attorno al braccio e si scatena nel rovescio. Dove passa il tornado restano solo racchette a terra e capelli spettinati.", "a07": "Una goccia di questa pozione ha fatto saltare il tetto di tre laboratori alchemici. Ora si beve prima del match, e il tavolo trema.", "a08": "Chi impugna la racchetta dell'ombra non si vede arrivare. Gioca nei coni d'ombra della sala e colpisce quando gli altri guardano altrove.", "a09": "Sgorgato dal cuore di un vulcano in collera, il colpo vulcanico erutta senza preavviso. Lascia sul tavolo lava, cenere e un avversario sconsolato.", "a10": "Mille assalti si sono infranti contro questo muro. Non attacca: aspetta, respinge, logora. E alla fine vince.", "a11": "Il trono del tavolo ha un solo padrone. Si siede, osserva la sua corte di sfidanti e concede udienza a colpi di schiacciata.", "a12": "In una sfera di cristallo la strega vide ogni colpo prima che fosse tirato. Chi ha questa mossa sa già dove andrà la pallina.", "a13": "Un solo fendente, preciso come la lama di un maestro. Il samurai non spreca colpi: ogni taglio è l'ultimo.", "a14": "Dall'alto delle torri il falco vede tutto: l'angolo scoperto, il piede in ritardo, la paura negli occhi. Poi piomba.", "a15": "Nessuno l'ha mai visto entrare in sala. Un sussurro, un lampo, e il punto è già suo. Il ninja non lascia tracce, solo sconfitte.", "a16": "Narra la leggenda di una pallina che attraversa la rete come fosse nebbia. L'avversario la colpisce… ma non c'è più.", "a17": "Il negromante incide rune proibite sul legno della racchetta. Le sconfitte degli avversari, si dice, ne alimentano il potere.", "a18": "Rune antiche brillano sulla gomma di questa racchetta, scolpite da un fabbro dei popoli del nord. Ogni simbolo è un colpo che nessuno ha mai saputo leggere.", "a19": "Il rovescio del vento non si annuncia: sfiora la pallina come una brezza e la spinge dove nessuno arriva. Leggero, imprendibile, beffardo.", "a20": "Gioca solo dopo il tramonto e ha sete di punti. Il servizio del vampiro succhia via la fiducia dell'avversario, un punto alla volta.", "a21": "Dagli abissi più neri sale un tentacolo che non molla la presa. Ogni pallina viene avvolta, trascinata giù e restituita come un'onda in tempesta.", "a22": "Miccia accesa e un sorriso storto: questa pallina esplode all'impatto. Il tavolo resiste, l'avversario un po' meno.", "a23": "La fenice brucia, cade e rinasce dalle sue ceneri. Chi ha questa mossa non è mai battuto davvero: anche sotto di un set, risorge.", "a24": "I bardi cantano di un campione che non conobbe sconfitta per cento lune. Il suo nome è inciso sulle mura della taverna e la sua mossa passa di mano in mano solo ai degni.", "a25": "Un vortice che parte dal polso e si ingoia l'intero tavolo. Il servizio del ciclone gira, sale, scende e non torna mai uguale.", "a26": "Figlio dei giganti di pietra, il titano non conosce misura: alza il braccio e il cielo si oscura. Quando la schiacciata scende, trema la terra.", "a27": "Solo chi vince otto duelli di fila può svegliare il drago d'oro dal suo tesoro. Il suo soffio dorato acceca chiunque osi guardarlo.", "a28": "Cento vittorie forgiano il martello del colosso. Ogni colpo risuona nella sala come una campana di guerra.", "a29": "Spetta a chi abbatte il primo della classifica, come un usurpatore sul trono. La lama del re non si eredita: si conquista.", "a30": "Duecento vittorie, mille regni piegati. Chi porta questa corona non deve più dimostrare niente: entra in sala e gli altri si inchinano.", "a31": "Il cacciatore di taglie non dimentica mai un volto. Fiuta chi è in serie, lo segue nell'ombra e incassa la ricompensa.", "a32": "Nera come la notte, la fenice nera nasce dalle rimonte impossibili. Quando tutto sembra perduto, spiega le ali.", "a33": "Uno scudo che nessuna lama ha mai scalfito per un mese intero. Chi lo porta ha giocato, ha vinto, e non ha mai abbassato la guardia.", "a34": "L'ascia del boia spetta a chi ha chiuso un set senza pietà: 11 a niente, o quasi. Dove cala, non cresce più l'erba.", "a35": "Lo stendardo sventola sopra la sala dopo ogni giostra vinta. Chi lo innalza ha battuto tutti, uno dopo l'altro, fino all'ultimo duello." };
  window.AVATARS = A;
})();
