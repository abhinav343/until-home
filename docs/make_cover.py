"""Draws docs/cover.png from one of the site's Wikimedia Commons photos."""
from PIL import Image,ImageDraw,ImageFont
W,H,BAR=1120,560,64; F='C:/Windows/Fonts/'; f=lambda n,s:ImageFont.truetype(F+n,s)
im=Image.new('RGB',(W,H),'#ff4a1c'); d=ImageDraw.Draw(im)
p=Image.open('web/photos/kopi.jpg').convert('RGB'); h=H-BAR; w=int(p.width*h/p.height); p=p.resize((w,h),Image.LANCZOS); im.paste(p.crop((60,0,60+W-520,h)),(520,0))
for y,t in ((205,'Feed Kopi'),(325,'until home.')): d.text((32,y),t,font=f('ARIALNB.TTF',107),fill='#15120f')
d.text((36,34),'Until Home',font=f('ARIALNB.TTF',44),fill='#15120f')
x=0
for share,c in zip((.0,.0,.0,.26,.74),('#0f8a5f','#5cbf5a','#ffffff','#ffc814','#15120f')): d.rectangle((x,H-BAR,x+share*W,H),fill=c); x+=share*W
d.text((24,H-50),'26% home by day 90',font=f('ARIALNB.TTF',30),fill='#15120f'); d.text((W*.26+24,H-50),'74% still waiting after 100 days',font=f('ARIALNB.TTF',30),fill='#ffffff')
c='Photo: Marek Ślusarczyk (Tupungato), CC BY 3.0, Wikimedia Commons, cropped'; g=f('arial.ttf',13); tw=d.textlength(c,font=g); d.rectangle((W-tw-16,h-24,W,h),fill='#15120f'); d.text((W-tw-8,h-20),c,font=g,fill='#fff')
im.save('docs/cover.png')
