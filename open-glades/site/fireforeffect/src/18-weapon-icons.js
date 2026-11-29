  // ---------- weapon icons: 12 x 12 pixel art, one character per pixel ----------
  const ICON_PAL = { k: '#6c7494', w: '#f7eedd', g: '#b4bcd2', d: '#474d6c', r: '#e0524a', o: '#ff9a3c', y: '#ffe27a', b: '#4a8fe0', c: '#4ff0ff', n: '#5cb850', m: '#b0763f', t: '#6e5038', p: '#ff4fd8', u: '#b06bff' };
  const ICON_ART = {
    shell: '...................kkk........kwggk......kwgggk.....kwgggdk....kwgggdk....kogggdk....kyogddk.....kyyokk.......kkk...............................',
    heavy: '.....kk.........kwgk.......kwgggk......kwgggk.....kwggggdk....kwggggdk....kwggggdk....krrrrrrk....kwggggdk....kwggggdk....kddddddk.....kkkkkk...',
    bnuke: '............................kkkk.......koyyok.....koywwyok....kroyyork.....kkoykk.......koyk........koyk.......kroork.....kkkkkkkk..............',
    nuke: '...kkkkkk.....kooyyook...koyyyyyyok..koyywwyyok..kroyyyyork...krrookrk.....kkoykk.......koyk........koyk.......kroyrk.....kroooork...kkkkkkkkkk.',
    cluster: '................kk.........kggk..kk....kggk.kggk.kk.kk..kggkkggk.....kk.kggk.kk......kk.kggk.kk.....kggkkggk.....kk.kggk.........kk.............',
    mirv: '.k...kk...k.kgk.kggk.kgkkgk.kggk.kgkkgk.kggk.kgkkyk.kyyk.kyk.k..kyyk..k......kk...................o......o.......oo........oyyyyo.....kkkkkkkk..',
    area: '.kk......kk.kggk.kk.kggkkggkkggkkggk.kk.kggk.kk......kk......................r...........k..........kdk........kdddk....kkkkkkkkkkkkmmmmmmmmmmmm',
    layer: '.................................................r...r...r...k...k...k..kdk.kdk.kdk.dddkdddkdddkkkkkkkkkkkkkmmmmmmmmmmmmmmmmmmmmmmmm............',
    barrage: '.........kk.........kwgk.....kk.kgk.....kwgk.k...kk.kgk.....kwgk.k......kgk.....kk...k.....kwgk....kk..kgk....kwgk..k.....kgk..........k........',
    scatter: 'r..........r.o........o...y......y......kkkk.......kwgggk...roykggggkyorroykgggdkyor...kgggdk.......kkkk......y......y...o........o.r..........r',
    disco: '.....kk..........kk........kkkkkk.....kwcwpwck...kcwpwcwuwk..kwpwcwuwck..kpwcwuwcwk..kwcwuwcwpk...kwuwcwpk.....kkkkkk....y........p....c....y...',
    skipper: '.........................ww.........w..w..ww........ww..w.kk........wkwg.........kgg..........kkbbbbbbbbbbbbbcbbbcbbbcbbbbbbbbbbbbbb............',
    roller: '............................kkkk.......kggggk.....kgwkkggk....kgkggkgk....kgkggkgk....kggkkdgk.....kggdgk...m...kkkk....mmmm........mmmmmmmmmmmm',
    digger: '...kkkkkk......kggggk......kgwgdk......kkkkkk...mmkwgggdkmmmmmmkddddkmmmmmmkwggdkmmmmmmmkddkmmmmmmmmkwdkmmmmmmmmmkkmmmmmmmmmmmmmmmmmmmmmmmmmmmmm',
    buster: '...dk..kd......dkkkkd.......kggk........kwgk........kwgk....ggggkwgkgggggdggkwgkggdgggggkrrkgggggggdgkkgggggggggykkygggggggggyyggdgggggggggggggg',
    drone: '............kkkk....kkkk.kk......kk..kkkkkkkkkk...kdgggggk....kdgrrgdk.....kkkkkk.......k..k.......y....y.................y......y..............',
    guided: 'kk..........kdk..........kgk..........kgk..........kwk..........kwk..........krk.r........k..r.........rr.rr.........r...........r..............',
    air: '........................k...........kk......k...kgkkkkkkgkk.kggggggggwck.kkkkgggkkk.....kgk.........kk........r...r...r...r...r...r.............',
    rod: '.....ww..........gg..........gg.........kggk........kwgk........kwgk........kwgk........kwgk.......okwgko.....oykwgkyo...oyy.kk.yyo.oy........yo',
    ion: '....cwwc........cwwc........cwwc........cwwc........cwwc.......ccwwcc......ccwwcc.....cccwwccc...c.ccwwcc.c.c.cwwwwwwc.c.ccwwwwwwcc....cccccc...',
    broken: 'kkkkkkkk.......kk.....k..kkggkkkkkk..kgcgggk......kkkkk.................r.y..u..y.r.r.y.uuu.y.r...o.uuu.o...ooo..u..ooo.oyo..k..oyo.mmmmmmmmmmmm',
    plasma: '.........ppu.......ppwpu.....ppwwppukkk.ppwwwwpukgkppwwwwwpukgkppwwwwwpukkk.ppwwwwpu.....ppwwppu.......ppwpu.........ppu........................',
    minigun: '........................kkkkkkkkk..ykggggggggkyokkkkkkkkk.y.kddddddddkyykkkkkkkkk.y.kggggggggkyokkkkkkkkk..y.kdk.........kdk.........kkk........',
    lance: '..........rw.........rwr........rwr........rwr........rwr........rwr........rwr........rwr........rwr........kkr........kgkk........kkk.........',
    inferno: '.....r..........rr..........ror........roor..r.....royor.r....rroyorrr....royyyoor...rroywyyor...royywwyor...royywwyor....royyyor......rrrrr....',
    excav: '.........kk.........kmmk.......kmmk.......kmmk.......kmmk.......kmmk.....kkkmmk.....kgggkk......kgwggk......kgggdk.......kgdk.........kk........',
    dirt: '.................................n..........nnn..........n.......mm.........mmmm.......mmtmmm.....mmmmmtmm...mmtmmmmmmm.mmmmmmtmmmmmkkkkkkkkkkkk',
    mover: '.................mm.........mmmm.......mmtmmm......mmmmmm.....mmmmtmmm....mtmmmmmm...mmmmmtmmmm..mmtmmmmmtm.mmmmmmmmmmmmmmmtmmmmtmmmkkkkkkkkkkkk',
    mother: '.....yy.........ymmy........mmmm.......mmtmmm.....mmmmmmmm....mtmmmtmm...mmmmmmmmmm..mmmtmmmmtm.mmmmmmmtmmmmmmtmmmmmmmmmmmmmmtmmmtmmkkkkkkkkkkkk',
    mud: '................tttt......tttttttt...ttmtttttmt..tttttttttt.tttttmtttttttttttttttttt.tt.ttt.ttt..tt..t..tt....t..t...t.......t..................',
    rain: '................www.......wwwwwww....wwwwwwwwww.wwwwwwwwwwww.gggggggggg..............b..b..b..b.b..b..b..b................b..b..b....b..b..b....',
    tracer: '................y.y.......y.....y....y.......y..y.........y...........y......................ryr..........r...........k..........kkk............',
    sh_light: '................cccc......cc....cc...c........c..c........c.c....kk....cc...kggk...cc..kkkkkk..cc..kggggk..cc..kkkkkk..c........................',
    sh_med: '................bbbb......bbbbbbbb...bb......bb..b........b.bb...kk...bbb...kggk...bb..kkkkkk..bb..kggggk..bb..kkkkkk..b........................',
    sh_spring: '................nnnn......nn....nn...n..w..w..n..n.w.ww.w.n.n....kk....nn...kggk...nn..kkkkkk..nn..kggggk..nn..kkkkkk..n........................',
    sh_heavy: '....yyyy......yyyyyyyy...yyy....yyy.yy........yyyy........yyyy...kk...yyyy..kggk..yyyy.kkkkkk.yyyy.kggggk.yyyy.kkkkkk.yy........................',
    canopy: '........................ggggggggggggwwwwwwwwwwww.d........d..d........d..d...kk...d..d..kggk..d..d.kkkkkk.d..d.kggggk.d..d.kkkkkk.d.mmmmmmmmmmmm',
    chute: '...wwwwww.....wrrwwrrw...wrrrwwrrrw.wrrrrwwrrrrww..w.ww.w..w.w..w..w..w...w.w..w.w.....ww..ww.......kkkk.......kggggk......kkkkkk...............',
    health: '.............kkkkkkkkkk..kwwwwwwwwk..kwwwrrwwwk..kwwwrrwwwk..kwrrrrrrwk..kwrrrrrrwk..kwwwrrwwwk..kwwwrrwwwk..kwwwwwwwwk..kkkkkkkkkk.............',
    fuel: '..............kkkk..kk....krrk.kk....kkkkkkkk....krrrrrrk....krwrrwrk....krrwwrrk....krrwwrrk....krwrrwrk....krrrrrrk....kkkkkkkk...............'
  };
  const ICON = {};
  (function () {
    const c = document.createElement('canvas'); c.width = c.height = 12; const k = c.getContext('2d');
    for (const id in ICON_ART) { k.clearRect(0, 0, 12, 12); const a = ICON_ART[id]; for (let i = 0; i < 144; i++) if (a[i] !== '.') { k.fillStyle = ICON_PAL[a[i]]; k.fillRect(i % 12, i / 12 | 0, 1, 1); } ICON[id] = c.toDataURL(); }
  })();
  document.getElementById('i-icon').style.backgroundImage = 'url(' + ICON.sh_med + ')';
  function iconTag(w) { return '<i class="wi" style="background-image:url(' + ICON[w.id] + ')"></i>'; }

