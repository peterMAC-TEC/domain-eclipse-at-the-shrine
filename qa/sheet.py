import sys,glob
from PIL import Image, ImageDraw
# usage: sheet.py out.png cols cellw pattern [crop x0 y0 x1 y1 as fractions]
out,cols,cw,pat=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
crop=[float(x) for x in sys.argv[5:9]] if len(sys.argv)>8 else None
fs=sorted(glob.glob(pat))
ims=[]
for f in fs:
    im=Image.open(f).convert('RGB')
    if crop:
        w,h=im.size; im=im.crop((int(crop[0]*w),int(crop[1]*h),int(crop[2]*w),int(crop[3]*h)))
    ch=int(im.size[1]*cw/im.size[0]); ims.append(im.resize((cw,ch)))
rows=(len(ims)+cols-1)//cols; ch=ims[0].size[1]
S=Image.new('RGB',(cw*cols,ch*rows))
d=ImageDraw.Draw(S)
for i,im in enumerate(ims):
    S.paste(im,((i%cols)*cw,(i//cols)*ch)); d.text(((i%cols)*cw+3,(i//cols)*ch+2),str(i)+' '+fs[i].split('-')[-1][:3],fill=(255,255,0))
S.save(out); print(S.size,len(ims))
