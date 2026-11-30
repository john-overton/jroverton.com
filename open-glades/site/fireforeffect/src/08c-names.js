  // ---------- player names ----------
  // A player may type a name (the menu, beside the online controls). It shows instead of the colour's name wherever that names a
  // player: banners, the scoreboard, the shop, the lobby. On one device it is the human's when there is exactly one human in the
  // setup; online each seat has its own (the joiner sends it to the host, the host keeps `names` per colour and sends them round
  // with the lobby, the start and every snapshot). Only A-Z 0-9 space - _ . ! and at most 10 of them, here and from the network.
  const NAME_MAX = 10;
  function cleanName(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9 \-_.!]/g, '').replace(/ +/g, ' ').trim().slice(0, NAME_MAX).trim(); }
  let myName = cleanName(store('ffe-name')), names = [null, null, null, null, null, null, null, null];   // this device's player's name; online, the name in each seat
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }   // names are clean already; this is belt and braces for innerHTML
  function pName(p) { return (p && p.name) || p.col.name; }               // a player as the game calls them
  function tName(t) { return t.pl && t.pl.name ? t.pl.name : t.team.name; }
  function soloHuman() { let n = 0; for (let i = 0; i < 8; i++) if (setup[i] === 1) n++; return n === 1; }   // one device, one human: the name is theirs
  function slotName(i) { return NET.on ? names[i] || null : setup[i] === 1 && soloHuman() ? myName || null : null; }   // who drives colour i, as the lobby shows it
  function namesIn(list) { const out = [null, null, null, null, null, null, null, null]; if (Array.isArray(list)) for (let i = 0; i < 8; i++) out[i] = cleanName(list[i]) || null; return out; }
  function setMyName(v) {                                                 // the name box has been changed
    myName = cleanName(v); store('ffe-name', myName);
    if (NET.on) { if (NET.host) { const i = seats.indexOf(NET.me); if (i >= 0) names[i] = myName || null; netLobby(); } else netSend({ k: 'name', name: myName }, 1); }
    drawSetup();
  }
