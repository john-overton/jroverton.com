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
    excav: '....................................nnnn....nnnnmmt......tmmmt........tmmt........tmmt........tmmmt......tmmmmmtt..ttmmmmmmmmttmmmmmkkkkkkkkkkkk',   // a plain round hole
    dirt: '.................................n..........nnn..........n.......mm.........mmmm.......mmtmmm.....mmmmmtmm...mmtmmmmmmm.mmmmmmtmmmmmkkkkkkkkkkkk',
    mover: '.................mm.........mmmm.......mmtmmm......mmmmmm.....mmmmtmmm....mtmmmmmm...mmmmmtmmmm..mmtmmmmmtm.mmmmmmmmmmmmmmmtmmmmtmmmkkkkkkkkkkkk',
    mother: '.....yy.........ymmy........mmmm.......mmtmmm.....mmmmmmmm....mtmmmtmm...mmmmmmmmmm..mmmtmmmmtm.mmmmmmmtmmmmmmtmmmmmmmmmmmmmmtmmmtmmkkkkkkkkkkkk',
    mud: '................tttt......tttttttt...ttmtttttmt..tttttttttt.tttttmtttttttttttttttttt.tt.ttt.ttt..tt..t..tt....t..t...t.......t..................',
    evap: '....w...w......w...w........w...w.....w..w...w.....w..w.w...............bbb......bbbbcbb....bbcbbbbbk..kbbbbbbbbbkkbbbbbbbcbbbbbbcbbbbbbbbbbbbbb',
    rain: '.b..w..w..b...b.bwwb.b..b...bwwb...b...bwccwb.......bwwb........bwwb........bcwb........bwcb......bbbwwbbb..mbbbbbbbbbbmmmmmmmmmmmmmkkkkkkkkkkkk',   // a geyser: a jet of water out of the ground
    tracer: '................y.y.......y.....y....y.......y..y.........y...........y......................ryr..........r...........k..........kkk............',
    sh_light: '................c.cc.c....c........c.c....................c.c................kk....cc...kggk......kkkkkk..c.c.kggggk......kkkkkk...cc.c.c..c.c..',   // forcefield: a dotted bubble
    sh_med: '.............................kk.........kggk......kkkkkkkk...kgdgdgdgdk..kdgdgdgdgk..kkkkkkkkkk..kggggggggk..kddddddddk...kkkkkkkk..............',   // reactive armour: tiles on the hull
    sh_spring: '................nnnn......nn....nn...n..w..w..n..n.w.ww.w.n.n....kk....nn...kggk...nn..kkkkkk..nn..kggggk..nn..kkkkkk..n........................',
    sh_heavy: '....yyyy......yywwwwyy...ywww..wwwy.yww......wwyyw........wyyw...kk...wyyw..kggk..wyyw.kkkkkk.wyyw.kggggk.wyyw.kkkkkk.wyyyyyyyyyyyyy............',   // energy shield: a glowing dome
    canopy: '........................ggggggggggggwwwwwwwwwwww.d........d..d........d..d...kk...d..d..kggk..d..d.kkkkkk.d..d.kggggk.d..d.kkkkkk.d.mmmmmmmmmmmm',
    chute: '...wwwwww.....wrrwwrrw...wrrrwwrrrw.wrrrrwwrrrrww..w.ww.w..w.w..w..w..w...w.w..w.w.....ww..ww.......kkkk.......kggggk......kkkkkk...............',
    health: '.............kkkkkkkkkk..kwwwwwwwwk..kwwwrrwwwk..kwwwrrwwwk..kwrrrrrrwk..kwrrrrrrwk..kwwwrrwwwk..kwwwrrwwwk..kwwwwwwwwk..kkkkkkkkkk.............',
    fuel: '..............kkkk..kk....krrk.kk....kkkkkkkk....krrrrrrk....krwrrwrk....krrwwrrk....krrwwrrk....krwrrwrk....krrrrrrk....kkkkkkkk...............',
    rsalvo: '..........r.......r..kwk..r..kwk.kgk.kwk.kgk.kgk.kgk.kgk.kdk.kgk.kdk..y..kdk..y...o...y...o.......o...................o.......o.......o.........',
    rbarr: '.........r..........krk....r....kwk...krk...kgk...kwk...kgk...kgk..kkgkk..kgk..k.y.k.kkgkk...o...k.y.k...y.....o...........y....................',
    pcannon: '.....................pp.........pwwp........pwwp....pp...pp....pwwp........pwwp.....kk..pp......kgkk........kggggk......kgggggk.....kkkkkkk.....',
    buck: '.g...g...g.....g...g...g.g..g.g..g......kkkk.......krrrrk......krwrrk......krwrrk......krrrrk......krrrrk......kyyyyk.....kyoyyyyk....kkkkkkkk..',
    flech: '.............d..........ddggggggw....d..............d..........ddggggggw....d........d..........ddggggggw....d..................................',
    blaster: '..........r..........rwr........rwr........rwr..........r...............kkkkkkkkkk..kdgdgdddddk.kkkkddkkkkk....kddk........kddk........kkkk.....',
    hog: '...............kk..kk.....kmmkkmmk....kmmmmmmk...kmkmmmmkmk..kmmmwwmmmk..kmmmdwmmmk.nnnmmwwmmnnnmmmmmmmmmmmmmmtmmmmmtmmmmmmmmtmmmmmtkkkkkkkkkkkk',
    quake: '.................y..........y.y.....yy.y...y.yy...y.....y..y............nnnnn.nnnnnnmmmmmk.mmmmmmmmmk.kmmmmmmtmmmk.kmmtmmmmmk.kmmmmmkkkkkkkkkkkk',
    tomahawk: '..........................k..........kgk.........kgkkkkkkk..okgwwwwwwgk.yogggggggggrokddddddddk....kkdk.........kdk..........k..................',
    lgb: '.kkk.......r.kdk......r.kgggk....r..kwggk...r...kwggk..r....kwggk.r......kgk.r........k.r..........rrr.........rrr......mmmmmmmmmmmmkkkkkkkkkkkk',
    ac130: '.k...........kk......k..kgkkkkkkkkk.kggggggggwgk.kkkkdgkkkk......kdk.........y..........o.y........y..o.......o..y.......y..o..........y........',
    mion: '..............................................c..kkk.....cwckgggkc.ccwwckgcgkwwwwwwwkgggkc.ccwwc.kkk.....cwc..dd......c..dddd...................',   // a small gun throwing a straight ion beam
    emp: '....cccc......cc....cc...c....yy..c..c...yy...c.c...yy.....cc..yyyyyy..cc.....yy...cc....yy....c.c..yy....c..c..y.....c...cc....cc......cccc....',
    excav2: 'nnnn....nnnnmmmmt..tmmmmmmmmt..tmmmmmtmmt..tmmmmmmmmt..tmmtmmmmmt..tmmmmmmmmt..tmmmmmmmmmkkmmmmmmmmmkrrkmmmmmmmmmkkmmmtmmtmmmmmmmmmmkkkkkkkkkkkk',   // a small charge, a narrow shaft cleared upward
    excav3: 'n..........nmt........tmmmt......tmmmmmt....tmmmmmmmt..tmmmmmmmkkkkkkmmmmmkrrrrrrkmmmmkrrwrrrkmmmmkrrrrrrkmmmmmkkkkkkmmmmtmmmmmmmmtmkkkkkkkkkkkk',   // a bigger charge, a wide cone cleared upward
    tunnel: 'nnnnnnnnnnnnmmmmmmmmmtmmmtmmmmmmmmmmtttttttkkmmm......kgdkkm......kdgwwk......kgdkkmtttttttkkmmmmmmmmmmmmmmmmmmtmmmmmmtmmmmmmmmmmmmmkkkkkkkkkkkk',
    gnull: '..y......y...yyy....yyy.y.y.y..y.y.y..y.uuuu.y....yuppppu......upwwppu.....uppwppu.....upppppu......uppuu........uu.......u.u..u.u.....u....u...',
    tcloud: '....gggg......ggwwwwgg...gwwwwwwwgg.gggwwwggggggkddddddddddk.kkkkkkkkkk...b..yy..b......yy....b..b.yyyy..........yy..b....b.yy..........y...b...',
    portal: '...w.w.w......w......w...w........w..bbb....ooo.bcccb..oyyyobc.cb..oy.yobc.cb..oy.yobc.cb..oy.yobc.cb..oy.yobcccb..oyyyo.bbb....ooo.............',
    pdef: '.........o..........oyo........y.o........y..........gd........kgd........kgggk......kgwggdk.....kgggggk......kdddk......kkkkkkk....kdddddddk...',   // point defence: a little turret shooting down a shell
    frag: 'd....k.....d.g..kg...gd..........g....kk.kk.kk....kgyoyykg..kg.yowwoy.gk.g.oywwyo.d...kgyooykg....kk.kk.kk....g..........dg...gk..d.d.....k....g',   // a shell bursting, fragments flying out
    sabot: '..........yw..........wy.........wg...kkk...wg....kggk.wg......kk.wg.........wg.kk......wg.kggk....wg...kkk..ddg.........ddd.........d..........',   // a long-rod dart shedding its petals
    candle: '.......pp..........pp.........y..........nn..........nn..........o..........kkkk........krrk........kwwk........krrk........kwwk........kkkk....',   // a tube throwing coloured balls
    shmirv: '..g..gg..g.....g.ww.g....ggwwwwwwgg....g.ww.g.....g..gg..g...............g.....g.....w.....w........g.....g.....w.....w...g.....g.....w.....w...',   // a firework break raining white bomblets
    shnap: '..o..oo..o.....o.yy.o....ooyywwyyoo....o.yy.o.....o..oo..o...............r.....r.....o.....o........r.....r.....o.....o...r.....r.....o.....o...',   // a break raining flame drops
    shshock: '..b..bb..b.....b.cc.b....bbccwwccbb....b.cc.b.....b..bb..b...............c.....c....c.....c......w..c..w..c....c.....c......w.c...w......c......',   // a break raining sparks
    finale: '.p.p....u.u...w..y.y.w...p.p..w..u.u.....y.y......o...........o...o..o........o..o....o.......o..kkk.kkk.kkk.krk.kbk.knk.kwk.kwk.kwk.kkk.kkk.kkk',   // three tubes, three bursts
    prod: '.....................y.....................kgggw.......k..c.kkkkk..k.w..ktttkddk..c.kkkkk..k.w.........k..c........kgggw.........y..............',   // a two-pronged prod, a spark between the prongs
    lrod: '....yy.........yy.........yyyyy..........yy.......y...w.y.........grrr........grr.........gr..........g...........g.........kkkkk...mmmmmmmmmmmm',   // a pole with a flag, struck by a bolt
    snet: '...y....c....c..........kgggwgggwggk.g..g..cg.g..g..g..g..g..wgggwgggggw..g..cw..g....g..g...g....wggggwggw....g..g..g.....kgggggk...y.......c..',   // a wide net with sparks
    sbomb: '.........yoy........kk......kkkk.......kddcck.....kgdccddk...kgdcwddddk..kdccwccddk..kddddcdddk..kdddccdddk...kdccdddk.....kcdddk.......kkkk....',   // a round bomb with a bolt on it
    smoke: '.....gggg......ggwwwgg....gwwwgwwgg..gwwggggwgd...ggggddgd.....gddd.......kkkk........kyyk........knnk........knnk........knnk........kkkk......',   // a smoke canister
    show: '..y..p..c...y..p.w.c..u..p..www..u....wwwywww....c..www..y..c..u.w.p..y...u..o..p........o.......rk.bk.rk.bk.mk.mk.mk.mk.mk.mk.mk.mkdddddddddddd'   // a rack of tubes, a burst over it
  };
  const ICON = {};
  (function () {
    const c = document.createElement('canvas'); c.width = c.height = 12; const k = c.getContext('2d');
    for (const id in ICON_ART) { k.clearRect(0, 0, 12, 12); const a = ICON_ART[id]; for (let i = 0; i < 144; i++) if (a[i] !== '.') { k.fillStyle = ICON_PAL[a[i]]; k.fillRect(i % 12, i / 12 | 0, 1, 1); } ICON[id] = c.toDataURL(); }
  })();
  document.getElementById('i-icon').style.backgroundImage = 'url(' + ICON.sh_med + ')';
  function iconTag(w) { return '<i class="wi" style="background-image:url(' + ICON[w.id] + ')"></i>'; }

