  // ---------- the line on the ribbon under the title: a different one each visit, and each time the menu comes back ----------
  const TAGLINES = ['BIG GUNS. BAD MATH.', 'ADJUST FIRE. LOWER EXPECTATIONS.', 'EVERY HILL IS TEMPORARY.', 'AIM HIGH. DUCK LOW.', 'POOR AIM. GREAT EXPLOSIONS.', 'MAKING MOUNTAINS INTO CRATERS.', 'TURN-BASED. TERRAIN-OPTIONAL.', 'A GAME OF ANGLES AND REGRETS.', 'DIPLOMACY HAS LEFT THE BATTLEFIELD.', 'CLOSE ENOUGH IS A BLAST RADIUS.',
    'YOUR TURN. THEIR PROBLEM.', 'WIND HAPPENS. ADJUST ACCORDINGLY.', 'SOME ASSEMBLY REQUIRED AFTER IMPACT.', 'FRIENDSHIP ENDS AT MAXIMUM ELEVATION.', 'ALL SALES FINAL. ALL HILLS NEGOTIABLE.', 'CALCULATE TWICE. EXPLODE ONCE.', 'THE FORECAST CALLS FOR SHELLS.', 'ONE SHELL CAN CHANGE THE LANDSCAPE.', 'GOOD FRIENDS. QUESTIONABLE COORDINATES.', 'MISS SMALL. EXPLODE BIG.'];
  let tagLast = -1;
  function rollTagline() {                                                // looks only: Math.random, not the game's dice
    let n = (Math.random() * TAGLINES.length) | 0; if (n === tagLast) n = (n + 1) % TAGLINES.length; tagLast = n;
    const s = TAGLINES[n], sp = s.length > 32 ? '.04em' : s.length > 26 ? '.12em' : '.28em';   // the long ones are set tighter so the ribbon still fits a phone held upright
    document.querySelectorAll('.tagline').forEach(function (d) {
      for (let i = 0; i < d.childNodes.length; i++) if (d.childNodes[i].nodeType === 3) { d.childNodes[i].nodeValue = s; break; }
      d.style.letterSpacing = sp; d.style.maxWidth = '100%'; d.style.boxSizing = 'border-box'; d.style.whiteSpace = 'nowrap';
    });
  }
  rollTagline();
