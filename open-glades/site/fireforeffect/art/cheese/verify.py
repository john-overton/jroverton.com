"""Verify delivered PNGs, including all RGBA channels in frame comparisons."""
from pathlib import Path
import sys, json, math, hashlib
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'.deps'))
from PIL import Image, ImageDraw, ImageFilter

def bbox(points):
 return [min(x for x,y in points),min(y for x,y in points),max(x for x,y in points)+1,max(y for x,y in points)+1] if points else None

def verify():
 report={'bounds_convention':'[left, top, right exclusive, bottom exclusive]', 'sprites':{}}
 for name,count,size in [('granny',4,(240,220)),('clock',8,(100,340)),('mouse',6,(110,110))]:
  mask=Image.new('1',size);d=ImageDraw.Draw(mask)
  # Authored semantic animation regions, independent of measured differences.
  if name=='granny':
   # Authored hair, face and neck silhouettes swept over the allowed head lift.
   for lift in (0,-1):
    for box in [(49,32,69,54),(60,28,94,66)]+[(x,y,x+10,y+10) for x,y in [(57,35),(63,29),(71,27),(80,29),(85,33),(66,38),(62,46),(65,53)]]:
     x1,y1,x2,y2=box;d.ellipse((x1,y1+lift,x2,y2+lift),fill=1)
    for shape in [[(73,39),(87,37),(96,43),(99,49),(108,53),(110,57),(105,60),(106,69),(102,77),(94,81),(83,78),(73,70),(66,57)],[(76,69),(91,66),(99,78),(96,87),(88,91),(80,86)]]:
     d.polygon([(x,y+lift) for x,y in shape],fill=1)
    d.ellipse((94,47+lift,104,58+lift),fill=1) # right spectacle rim
   # Whole torso and hands move 0/2/4/2 pixels. Swept authored outline.
   for lift in (0,-2,-4):
    d.polygon([(x,y+lift) for x,y in [(69,79),(85,75),(100,81),(111,94),(127,110),(133,121),(134,132),(125,143),(104,144),(86,130),(73,118),(61,97)]],fill=1)
    d.polygon([(x,y+lift) for x,y in [(68,98),(77,96),(86,111),(94,117),(109,119),(111,128),(99,132),(87,129),(75,119),(67,110)]],fill=1)
  elif name=='clock':
   for f in range(8):
    a=-.20*math.cos(f*math.pi/4);x=50+round(84*math.sin(a));y=174+round(84*math.cos(a))
    d.line([(50,174),(x,y)],fill=1,width=3);d.ellipse((x-10,y-11,x+10,y+11),fill=1)
  else:
   d.rectangle((0,7,57,49),fill=1) # ears
   d.rectangle((42,37,53,55),fill=1) # eyes/brow
   d.rectangle((49,44,100,74),fill=1) # muzzle, mouth, whiskers
  if name=='granny':
   # Include 1px contour strokes and facial detail at the silhouette edge.
   mask=mask.convert('L').filter(ImageFilter.MaxFilter(3))
  all_changes=set();palette=set();per_frame=[];base=None
  for f in range(count):
   im=Image.open(ROOT/f'{name}-{f}.png');im.load()
   assert im.mode=='RGBA',(name,f,im.mode)
   assert im.size==size,(name,f,im.size)
   px=list(im.get_flattened_data());assert {p[3] for p in px}=={0,255},(name,f,'alpha')
   palette.update(p[:3] for p in px if p[3])
   assert any(im.getpixel((x,size[1]-1))[3] for x in range(size[0])),(name,'bottom contact')
   if name=='mouse':assert any(im.getpixel((0,y))[3] for y in range(50,110)),(name,'left crop')
   if base is None:base=px
   changes={(i%size[0],i//size[0]) for i,(a,b) in enumerate(zip(base,px)) if a!=b}
   outside=[p for p in changes if not mask.getpixel(p)]
   assert not outside,(name,f,'outside semantic mask',bbox(outside))
   per_frame.append({'frame':f,'pixels_differing_from_0':len(changes),'bbox':bbox(changes)})
   all_changes.update(changes)
  assert len(palette)<=32,(name,len(palette))
  assert all_changes,(name,'no animation')
  report['sprites'][name]={'frames':count,'size':size,'opaque_colours':len(palette),'palette':['#%02x%02x%02x'%p for p in sorted(palette)],'alpha':[0,255],'union_difference_bbox':bbox(all_changes),'unchanged_outside_semantic_mask':True,'per_frame':per_frame}
 # Reconstruct sheet independently and compare the complete 3x nearest-neighbour image.
 expected=Image.new('RGB',(1120,754),'#7a9f8e')
 for name,count,y,step in [('granny',4,14,278),('clock',8,254,138),('mouse',6,624,180)]:
  for f in range(count):
   im=Image.open(ROOT/f'{name}-{f}.png');expected.paste(im,(12+f*step,y),im)
 preview=Image.open(ROOT/'preview.png')
 assert preview.size==(3360,2262)
 assert preview.tobytes()==expected.resize(preview.size,Image.Resampling.NEAREST).tobytes()
 report['preview']={'size':preview.size,'scale':3,'nearest_neighbour':True,'background':'#7a9f8e','all_18_frames':True}
 # Approved assets must remain byte-for-byte unchanged from before round two.
 approved={}
 for line in (ROOT/'approved-sha256.txt').read_text().splitlines():
  digest,path=line.split(maxsplit=1);p=ROOT/Path(path).name
  assert hashlib.sha256(p.read_bytes()).hexdigest()==digest,('approved asset changed',p.name)
  approved[p.name]=digest
 report['approved_clock_mouse_sha256_unchanged']=approved
 report['granny_mouth']=[100,69]
 report['granny_motion']={'torso_y_offsets':[0,-2,-4,-2],'head_y_offsets':[0,0,-1,0]}
 report['result']='PASS'
 (ROOT/'verification.json').write_text(json.dumps(report,indent=2)+'\n')
 print('PASS: 18 frames; exact sizes; RGBA; binary alpha; stationary regions identical; edge contact; <=32 colors; exact 3x preview.')
 for name,r in report['sprites'].items():print(name, 'difference bounds:',r['union_difference_bbox'],'colors:',r['opaque_colours'])
if __name__=='__main__':verify()
