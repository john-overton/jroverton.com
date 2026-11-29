"""Native-resolution, layered pixel artwork. Requires Pillow (no smoothing)."""
from pathlib import Path
import sys, math
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / '.deps'))
from PIL import Image, ImageDraw
P = ['#302735','#51343f','#713e50','#954c62','#b7697b','#d58b96',
     '#f2d9b0','#d9b490','#b98170','#915d5c','#555363','#797987',
     '#a5a5ad','#ccc9c3','#f3e9cf','#625575','#88729b','#b49ac0',
     '#d4bfd5','#344a49','#53736b','#83988a','#c49a48','#f0cc70',
     '#483027','#6b4430','#94613d','#ba8450','#dca36a','#bc5261',
     '#e993a0','#f8bdc0']
C=lambda i:P[i] if isinstance(i,int) else i
class Canvas:
 def __init__(self,size): self.im=Image.new('RGBA',size); self.d=ImageDraw.Draw(self.im)
 def poly(self,pts,c,outline=None): self.d.polygon(pts,fill=C(c),outline=C(outline) if outline is not None else None)
 def box(self,b,c): self.d.rectangle(b,fill=C(c))
 def ell(self,b,c,o=None,w=1): self.d.ellipse(b,fill=C(c),outline=C(o) if o is not None else None,width=w)
 def line(self,p,c,w=1): self.d.line(p,fill=C(c),width=w)
 def arc(self,b,a,z,c,w=1):self.d.arc(b,a,z,fill=C(c),width=w)
 def save(self,name):self.im.save(ROOT/name)
def granny():
 s=Canvas((260,190))
 # deep upholstered silhouette; lower furniture deliberately occluded by table
 s.poly([(3,190),(3,69),(7,48),(19,40),(36,40),(48,49),(100,112),(143,132),(187,125),(220,119),(242,129),(252,153),(259,166),(259,190)],1)
 s.poly([(6,190),(6,70),(10,51),(19,44),(34,44),(45,53),(94,117),(130,145),(161,146),(184,132),(220,124),(239,133),(249,155),(255,170),(255,190)],2)
 s.poly([(11,72),(14,54),(24,48),(35,51),(84,111),(88,128),(77,143),(58,139),(19,91)],3)
 s.line([(16,69),(19,56),(28,54),(39,63),(76,109)],4,3)
 s.poly([(22,86),(45,113),(63,136),(77,140),(82,130),(63,102),(39,72)],4)
 s.line([(11,100),(36,130),(47,154)],1,2)
 # lace headrest draped over upholstery
 s.poly([(14,54),(28,48),(56,75),(56,86),(47,93),(24,71)],13)
 for x,y in [(17,56),(23,61),(29,67),(35,73),(41,79),(47,85)]:
  s.ell((x,y,x+5,y+5),14);s.box((x+2,y+2,x+3,y+3),12)
 # dress below torso
 s.poly([(88,97),(113,101),(154,120),(180,135),(171,160),(127,159),(99,138)],15,0)
 s.poly([(97,106),(118,111),(160,132),(162,148),(133,152),(111,135)],16)
 for x,y in [(110,116),(128,126),(140,141),(117,138),(155,134)]:
  for dx,dy in [(-2,0),(2,0),(0,-2),(0,2)]:s.ell((x+dx,y+dy,x+dx+2,y+dy+2),18)
  s.box((x,y,x+1,y+1),22)
 # footrest; thick padded cushion with no struts
 s.poly([(174,154),(182,137),(221,130),(246,142),(250,164),(242,175),(189,181),(174,171)],1)
 s.poly([(179,153),(187,141),(221,135),(240,144),(244,158),(237,168),(193,174),(181,168)],3)
 s.line([(188,143),(221,138),(237,145)],5,2)
 s.line([(186,167),(220,162),(241,154)],2,2)
 # slippers, ankle cuffs
 for x,y in [(215,118),(232,127)]:
  s.poly([(x-14,y+1),(x-4,y-5),(x+2,y),(x+3,y+12),(x-9,y+17),(x-19,y+12)],17,0)
  s.ell((x-8,y-2,x+15,y+17),29,0)
  s.ell((x-5,y-3,x+13,y+11),30)
  for dx,dy in [(0,0),(5,-2),(9,1),(12,4)]:s.ell((x+dx,y+dy,x+dx+3,y+dy+3),31)
  s.line([(x-4,y+13),(x+9,y+13)],9)
 # plaid lap blanket, rising over knees
 s.poly([(122,110),(150,107),(177,113),(205,111),(221,123),(215,144),(192,155),(159,151),(137,139)],19,0)
 s.poly([(126,113),(149,111),(179,118),(204,115),(216,125),(211,140),(191,150),(160,147),(140,135)],20)
 for pts in [[(139,113),(150,139),(159,147)],[(157,114),(170,146)],[(180,118),(188,150)],[(201,117),(207,142)]]:s.line(pts,21,4)
 s.line([(135,123),(158,126),(184,131),(214,128)],21,3)
 s.line([(145,137),(168,138),(190,143),(211,137)],21,3)
 s.line([(129,116),(152,118),(180,123),(211,121)],22)
 s.line([(146,112),(157,139),(163,148)],22)
 for x,y in [(164,151),(173,152),(183,153),(193,155),(203,150),(211,146)]:s.line([(x,y-2),(x+1,y+4)],21)
 # head: grey bun, curls and face in profile
 s.ell((23,38,48,62),10,0);s.ell((25,39,43,54),12)
 s.ell((37,36,72,72),11,0)
 s.poly([(50,48),(67,49),(73,57),(73,62),(82,67),(82,71),(76,73),(78,81),(73,88),(62,90),(50,79),(44,63)],7,0)
 s.poly([(57,51),(66,53),(68,63),(77,68),(74,71),(71,70),(73,79),(66,84),(57,77),(51,63)],6)
 s.ell((46,65,56,77),7);s.line([(50,69),(53,69),(53,73)],8)
 for x,y in [(35,43),(40,38),(48,36),(56,38),(61,42),(43,48),(38,55),(43,61)]:
  s.ell((x,y,x+10,y+10),11,0);s.arc((x+2,y+1,x+9,y+8),160,330,13,2)
 s.line([(43,65),(62,62)],0)
 s.ell((61,57,72,68),7,0)
 s.ell((63,59,70,66),6);s.line([(65,63),(69,64)],9)
 s.line([(72,62),(76,63)],0)
 # neck and stationary cardigan shoulders
 s.poly([(61,86),(72,84),(83,93),(76,103),(62,97)],7,0)
 s.poly([(57,85),(65,86),(71,96),(82,91),(101,102),(121,126),(111,141),(92,135),(70,117),(54,99)],15,0)
 s.poly([(58,89),(64,90),(67,101),(85,98),(96,105),(106,128),(95,132),(77,116),(60,101)],17)
 s.line([(68,99),(79,110),(93,132)],18,2)
 # rear rolled arm, foreground cushion and sculpted seams
 s.ell((32,125,95,166),1)
 s.ell((35,124,92,160),4)
 s.ell((39,127,70,154),5)
 s.ell((44,133,65,151),3)
 s.arc((44,133,65,151),220,80,2,2)
 s.poly([(46,155),(66,150),(94,154),(115,165),(155,167),(179,163),(184,190),(41,190)],2)
 s.poly([(65,156),(91,158),(111,170),(155,172),(177,168),(179,181),(71,182)],3)
 s.line([(70,185),(178,185)],1,2)
 # red knitting and yarn (stationary, below animated hand)
 s.poly([(116,136),(133,129),(145,134),(141,146),(120,149)],29,1)
 for x in range(120,140,4):s.line([(x,138),(x+2,142),(x,146)],5)
 s.line([(124,143),(149,121)],13);s.line([(120,122),(144,145)],14)
 s.ell((147,141,165,158),29,1)
 s.arc((149,143,162,155),50,310,30)
 s.arc((151,143,165,157),70,290,2)
 s.line([(158,158),(159,163),(148,165),(141,159),(131,160)],29)
 # Small exposed hem flowers remain visible below the cardigan and knitting.
 for x,y in [(112,144),(125,153),(138,150)]:
  for dx,dy in [(-2,0),(2,0),(0,-2),(0,2)]:s.box((x+dx,y+dy,x+dx+1,y+dy+1),18)
  s.box((x,y,x+1,y+1),22)
 return s

def animate_granny():
 base=granny()
 for f,dy in enumerate([0,-1,-3,-1]):
  s=Canvas(base.im.size);s.im=base.im.copy();s.d=ImageDraw.Draw(s.im)
  # chest/tummy and its resting hand, fully contained in semantic mask
  s.poly([(86,105),(97,102+dy),(107,106+dy),(117,117+dy),(120,129),(112,136),(100,132),(95,121)],16,15)
  s.line([(95,107+dy),(104,109+dy),(113,119+dy)],17,2)
  for x,y in [(105,117),(109,124),(112,130)]:s.box((x,y+dy,x+1,y+dy+1),14)
  s.poly([(81,112),(87,108),(97,116+dy),(104,118+dy),(109,123+dy),(105,128+dy),(96,127+dy),(86,121)],17,15)
  s.poly([(96,116+dy),(103,115+dy),(111,119+dy),(113,122+dy),(109,125+dy),(101,123+dy),(97,124+dy)],7,9)
  s.line([(102,117+dy),(109,120+dy)],6,2)
  s.line([(103,120+dy),(109,122+dy)],8)
  s.ell((71,75,77,80+(2 if f==2 else 1 if f in (1,3) else 0)),0)
  s.box((73,79,75,79+(1 if f==2 else 0)),29)
  s.save(f'granny-{f}.png')

def clock_base():
 s=Canvas((100,340))
 # carved swan-neck crown with central and side finials
 s.poly([(7,74),(7,46),(14,33),(25,24),(36,24),(44,31),(44,38),(38,43),(29,39),(30,34),(36,35),(35,31),(28,30),(20,36),(17,47),(83,47),(80,36),(72,30),(65,31),(64,35),(70,34),(71,39),(62,43),(56,38),(56,31),(64,24),(75,24),(86,33),(93,46),(93,74)],24,0)
 s.line([(11,49),(15,36),(25,28),(35,27),(40,32),(40,37),(35,39)],27,2)
 s.line([(60,37),(60,32),(66,27),(75,28),(85,38),(89,49)],26,2)
 for x,y in [(10,30),(50,8),(90,30)]:
  s.box((x-3,y+9,x+3,y+19),26);s.ell((x-4,y+2,x+4,y+11),22,24);s.box((x-1,y-2,x+1,y+3),23)
 s.poly([(45,44),(46,25),(50,18),(54,25),(55,44)],26,24)
 s.box((8,49,92,141),24);s.box((12,52,88,137),26)
 s.box((19,56,81,132),22);s.box((21,58,79,130),25)
 # moon dial in arch
 s.ell((27,57,73,98),22,24);s.ell((30,60,70,95),19)
 s.ell((44,62,56,74),23);s.ell((49,60,59,71),19)
 for x,y in [(37,67),(60,69),(33,75),(65,77)]:s.box((x,y,x+1,y+1),14)
 s.ell((24,76,76,128),22,24,2);s.ell((27,79,73,125),14)
 s.ell((31,83,69,121),6)
 # tiny hand-lettered roman numerals, intentionally part of dial only
 glyph={'I':['1','1','1','1','1'],'V':['101','101','101','101','010'],'X':['101','101','010','101','101']}
 romans=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']
 for n,roman in enumerate(romans):
  a=n*math.pi/6;cx=50+int(20*math.sin(a));cy=102-int(20*math.cos(a));wid=sum(len(glyph[c][0])+1 for c in roman)-1;x=cx-wid//2
  for ch in roman:
   for yy,row in enumerate(glyph[ch]):
    for xx,v in enumerate(row):
     if v=='1':s.box((x+xx,cy-2+yy,x+xx,cy-2+yy),24)
   x+=len(glyph[ch][0])+1
 s.line([(50,102),(40,96)],0,2);s.line([(50,102),(57,89)],0)
 s.ell((48,100,52,104),22)
 for x in [13,83]:
  s.box((x,63,x+4,129),25);s.line([(x,64),(x,128)],28)
  for y in [62,130]:s.box((x-2,y,x+6,y+3),22)
 for y in [139,145]:s.box((5,y,95,y+4),24);s.line([(6,y),(94,y)],27)
 s.box((13,150,87,299),24);s.box((17,153,83,296),26)
 s.box((24,156,76,291),22);s.box((27,159,73,288),0)
 s.box((29,160,71,286),19)
 # restrained glass reflections, fixed behind the movement
 s.poly([(30,166),(33,163),(33,239),(30,245)],20)
 s.line([(68,163),(68,276)],20)
 # stationary brass weight chains and weights
 for x,endy in [(37,225),(62,212)]:
  for y in range(163,endy,4):s.box((x,y,x+1,y+2),22);s.box((x+1,y+2,x+2,y+3),23)
  s.ell((x-4,endy-3,x+6,endy+5),23,24)
  s.box((x-4,endy+1,x+6,endy+24),22);s.box((x-2,endy+1,x,endy+23),23)
  s.line([(x+5,endy+2),(x+5,endy+23)],26)
  s.ell((x-4,endy+20,x+6,endy+26),22,24)
 for x in [18,79]:
  s.line([(x,156),(x,291)],28)
  s.line([(x+2,157),(x+2,292)],25)
 s.ell((77,232,80,236),23)
 s.box((10,299,90,306),24);s.line([(11,300),(89,300)],28,2)
 s.box((7,307,93,334),25);s.box((14,310,86,331),27);s.box((18,314,82,328),24);s.box((20,316,80,327),26)
 s.poly([(28,323),(35,319),(65,319),(72,323),(65,325),(35,325)],27)
 s.box((4,335,96,339),24);s.line([(5,335),(95,335)],28)
 return s

def animate_clock():
 base=clock_base()
 for f in range(8):
  s=Canvas(base.im.size);s.im=base.im.copy();s.d=ImageDraw.Draw(s.im)
  a=-0.20*math.cos(f*math.pi/4);x=50+round(84*math.sin(a));y=174+round(84*math.cos(a))
  s.line([(50,174),(x,y)],24,3);s.line([(50,174),(x,y)],23)
  s.ell((x-10,y-11,x+10,y+11),24);s.ell((x-9,y-10,x+9,y+10),22)
  s.ell((x-7,y-8,x+6,y+7),23);s.arc((x-5,y-6,x+5,y+6),40,250,27)
  s.ell((x-4,y-6,x,y-2),14)
  s.ell((48,171,52,175),22,24)
  s.save(f'clock-{f}.png')

def mouse_base():
 s=Canvas((110,110))
 s.poly([(0,55),(12,50),(28,54),(39,65),(43,84),(39,99),(45,104),(46,109),(0,109)],0)
 s.ell((-26,51,39,120),10)
 s.ell((-22,53,32,112),11)
 s.ell((-13,58,24,106),12)
 s.poly([(20,65),(32,67),(39,78),(37,95),(27,103),(12,100),(17,91)],13)
 s.line([(25,74),(29,78),(28,88)],14,2)
 # fixed forearms and tiny pink hands
 s.poly([(24,69),(34,70),(42,62),(48,63),(49,68),(40,79),(30,81)],10,0)
 s.poly([(26,70),(33,73),(42,65),(45,67),(37,76),(29,77)],12)
 s.ell((42,60,52,68),30,9);s.line([(47,62),(47,65)],31);s.line([(50,62),(50,65)],9)
 s.poly([(26,83),(35,85),(44,78),(51,77),(53,81),(46,88),(36,92),(29,90)],11,0)
 s.ell((45,75,56,82),30,9);s.line([(49,77),(50,80)],31);s.line([(53,77),(53,80)],9)
 s.ell((7,97,31,114),10,0);s.ell((14,100,41,113),30,0);s.ell((16,101,37,109),31)
 for x in [28,33,38]:s.line([(x,106),(x+1,109)],9)
 return s

def animate_mouse():
 base=mouse_base()
 for f in range(6):
  s=Canvas(base.im.size);s.im=base.im.copy();s.d=ImageDraw.Draw(s.im)
  ear= -2 if f in [3,4] else 1 if f==1 else 0
  # head silhouette stays fixed; ears, eyes, muzzle animate above neck
  s.ell((23+ear,7,56+ear,42),10,0)
  s.ell((27+ear,11,52+ear,38),29);s.ell((30+ear,13,51+ear,33),30)
  s.ell((1+ear,10,38+ear,49),11,0)
  s.ell((5+ear,14,34+ear,44),30);s.ell((8+ear,17,30+ear,39),31)
  s.poly([(10,33),(27,25),(44,30),(57,39),(63,47),(78,51),(83,57),(77,64),(63,68),(53,75),(35,73),(19,63),(10,49)],0)
  s.poly([(12,34),(27,28),(43,33),(54,41),(61,51),(77,54),(79,59),(72,64),(61,64),(51,71),(35,69),(22,59),(13,48)],11)
  s.poly([(16,34),(28,30),(42,35),(48,42),(37,43),(28,50),(20,49)],12)
  s.poly([(35,54),(45,51),(57,54),(68,57),(77,57),(74,62),(60,62),(51,68),(40,66)],13)
  s.line([(18,51),(22,55),(24,54)],10)
  eye_y=43-(2 if f==5 else 0)
  if f==2:s.line([(43,eye_y+4),(47,eye_y+6),(52,eye_y+3)],0,2)
  else:
   s.ell((43,eye_y,53,eye_y+12),0);s.ell((44,eye_y+1,47,eye_y+5),14);s.box((50,eye_y+9,51,eye_y+10),10)
  s.line([(42,eye_y-3),(48,eye_y-4)],10)
  ny=54+(-2 if f==5 else -1 if f==1 else 0)
  s.ell((76,ny,85,ny+6),29,9);s.box((78,ny+1,81,ny+2),31)
  if f in [3,4]:
   s.ell((62,63,73,69+(4 if f==4 else 0)),0);s.ell((65,67,71,70+(2 if f==4 else 0)),29);s.box((65,63,68,65),14)
  else:s.line([(63,65),(69,66),(73,63)],9)
  spread=4 if f==4 else 1 if f==5 else 0
  for pts in [[(69,58),(91,48-spread)],[(71,60),(100,59)],[(69,62),(93,70+spread)],[(61,59),(49,54-spread)]]:s.line(pts,10)
  s.box((63,57,64,58),10);s.box((66,60,67,61),10)
  s.save(f'mouse-{f}.png')

def preview():
 # All frames at native size first, then exactly 3x nearest-neighbour.
 out=Image.new('RGB',(1120,724),'#7a9f8e')
 for name,count,y,step in [('granny',4,14,278),('clock',8,224,138),('mouse',6,594,180)]:
  for i in range(count):
   im=Image.open(ROOT/f'{name}-{i}.png');out.paste(im,(12+i*step,y),im)
 out.resize((3360,2172),Image.Resampling.NEAREST).save(ROOT/'preview.png')
if __name__=='__main__':
 # Approved clock/mouse stay untouched. Round-two granny is now canonical.
 from remake_granny import build
 build()
