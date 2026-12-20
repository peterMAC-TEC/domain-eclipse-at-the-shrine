import sys,glob,os
from PIL import Image, ImageDraw
d,out=sys.argv[1],sys.argv[2]; cols=int(sys.argv[3]) if len(sys.argv)>3 else 3
fs=sorted(glob.glob(d+'/*.png'))
if len(sys.argv)>5: fs=fs[int(sys.argv[4]):int(sys.argv[5])]
w,h=640,360; rows=(len(fs)+cols-1)//cols
S=Image.new('RGB',(cols*w,rows*h))
for i,f in enumerate(fs):
    im=Image.open(f).convert('RGB').resize((w,h)); dr=ImageDraw.Draw(im); dr.text((6,4),os.path.basename(f)[:3]+' '+os.path.basename(f)[4:40],fill=(255,255,0))
    S.paste(im,((i%cols)*w,(i//cols)*h))
S.save(out)
