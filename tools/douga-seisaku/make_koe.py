import json,subprocess,os,shutil,sys,math,wave,array
from PIL import Image,ImageDraw,ImageFont
MODE=sys.argv[1] if len(sys.argv)>1 and sys.argv[1] in ('simple','detail') else 'simple'; DET=MODE=='detail'; SHOTS='shots-detail' if DET else 'shots' # 使い方：python3 make_koe.py simple|detail [record など]
B=json.load(open(SHOTS+'/box.json'))
OUT='out'; os.makedirs(OUT,exist_ok=True)
FB=os.path.expanduser(os.environ.get('FONT','~/.fonts/BIZUDPGothic-Bold.ttf'))
F=lambda n:ImageFont.truetype(FB,n,index=0)
W,H,TOP=720,960,220
NAVY=(23,50,77);RED=(216,27,96);WHITE=(255,255,255);BG=(238,243,241)
NO_HEAD=set('、。」）？！ゃゅょっー')
def wrap(d,t,f,mw):
    out=[]
    for part in t.split('\n'):
        l=''
        for ch in part:
            if d.textlength(l+ch,font=f)>mw and ch not in NO_HEAD: out.append(l); l=''
            l+=ch
        out.append(l)
    return out
def bal(d,t,f,mw):
    out=[]
    for part in t.split('\n'):
        n=len(wrap(d,part,f,mw)); lo,hi=mw//3,mw
        while lo<hi:
            m=(lo+hi)//2
            if len(wrap(d,part,f,m))<=n: hi=m
            else: lo=m+1
        out+=wrap(d,part,f,lo)
    return out
def center(d,y,t,f,fill): d.text(((W-d.textlength(t,font=f))/2,y),t,font=f,fill=fill)
def card(a,b,c=None):
    im=Image.new('RGB',(W,H),NAVY); d=ImageDraw.Draw(im)
    center(d,250,a,F(34),(170,220,210))
    y=350
    for l in bal(d,b,F(56),W-80): center(d,y,l,F(56),WHITE); y+=82
    if c:
        y=H-230
        for l in c.split('\n'): center(d,y,l,F(24),(190,205,220)); y+=38
    return im
def dur(t): return round(max(3.8,2.0+len(t)*0.14),1)

B['ato']=[190,74,190,56]
MET=B['met']; AWAY=[B['aptres'][0]+B['aptres'][2]/2+6,B['aptres'][1],B['aptres'][2]/2-6,B['aptres'][3]]
def S(text,shot,box=None,act=None,after=None,y=None,**kw): return dict(text=text,shot=shot,box=box,act=act,after=after,y=y,**kw)
def A(shot,trans='fade',box=None,y=None): return dict(shot=shot,trans=trans,box=box,y=y)
V={
 'record':('家を記録する\n（会えた・留守・尊重）',[
  S('訪問した家の丸を押します','r1','house','tap',A('r2','up',y=443)),
  S('会えたら「会えた」\n留守なら「留守」を押します','r2','both','tap',A('r3','down',box='house3',y=150),press='met'),
  S('これで記録できました\n地図に印が付き、\n「あと何軒」が減ります','r3','house3','pan',A('r3','fade',box='ato',y=0)),
  S('「もう来ないで」と\n言われたときは、\n「会えた」を長く押します','k1','kmet','long',A('k1b','fade',box='son')),
  S('下に出る\n「尊重」を押します','k1b','son','tap',A('k2','fade',box='sonrec')),
  S('「尊重として記録する」を\n押します','k2','sonrec','tap',A('k3','down',y=200)),
  S('赤い「尊」の印が付きます\n次からは訪問しません','k4','khouse',y=200)]),
 'fix':('まちがえた記録を直す',[
  S('押しまちがえても大丈夫です\n（ここでは「会えた」を押します）','r2','both','tap',A('r3','down',box='undo',y=443),press='met'),
  S('記録した直後は、\n下に出る「取り消す」を\n消える前に押します','r3','undo','tap',A('r1','fade',box='house'),y=443),
  S('あとから直すときは、\n下の「区域カード」を押します','n0','tabcards','tap',A('n1','fade',box='nbtn'),y=443),
  S('上の\n「今日の記録を見る・直す」\nを押します','n1','nbtn','tap',A('n2','up',box='nfix'),y=0),
  S('直したい記録の\n「直す」を押します','n2','nfix','tap',A('n4','up',box='nchg')),
  S('直し方をえらんで押します','n4','nchg','tap',A('n5b','down',y=380)),
  S('地図の家の丸を押しても、\n直せます','n6','nhouse','tap',A('n7','up',box='nline')),
  S('「直す」を押します\n直せるのは記録した日のうちで、\n区域を返す前までです','n7','nline','tap',A('n8','fade',y=443))]),
 'apt':('アパートを記録する',[
  S('地図の「集」の印を押します','a1','apt','tap',A('a2','up',y=200)),
  S('訪ねた部屋の番号を押します','a2','room','tap',A('a2b','fade',y=200),y=200),
  S('「会えた」か「留守」を押します','a2b','aptres','tap',A('a3','fade',y=200),press=AWAY),
  S('記録した部屋に「済」が付き、\n次の部屋に進みます','a3','sumi',y=200),
  S('訪ねない部屋は\n「とばして次へ」を押します','a3','skip','tap',A('a4','fade'))]),
 'take':('区域カードを\n受け取る・返す',[
  S('下の「区域カード」を押します','home','tabcards','tap',A('cards','fade',y=300),y=443),
  S('「個人の区域をもらう」を\n押します','cards','morau','tap',A('request','up',y=150),y=300),
  S('ほしい区域の\n「えらぶ」を押します','request','erabu','tap',A('request1','fade',y=443)),
  S('右下の「決める」を押します','request1','kime','tap',A('request2','fade',y=443),y=443),
  S('「1区域を受け取る」を押します\n「係に頼む」のときは、\n係の返事を待ちます','request2','uketoru','tap',A('cards2','down',y=300),y=443),
  S('返すときは、\n区域カードの\n「返す」を押します','cards3','kaesu','tap',A('return','up',y=443),y=150),
  S('確かめて、下のボタンで返します\n回り終える前のボタンは\n「途中で返す」です','return','kaesu2','tap',A('returned','down',y=0),y=443)]),
 'map':('地図の見かた',[
  S('緑の太い線の中が、\n自分の区域です','map',y=150),
  S('指2本で広げると大きく、\nつまむと広い範囲が見えます','m1',act='pinch',after=A('m2'),y=130),
  S('丸の一つ一つが家です\n緑のチェックは訪ねた家、\n青いチェックは最近会えた家です','map',y=150),
  S('印の意味が\n分からないときは、\n右上の「ヘルプ」を押します','m2','hatena','tap',A('m3','up',y=330),y=0),
  S('いちばん上の\n「印の見かた」を押します','m3','marksrow','tap',A('m4','fade',y=None,box='legend')),
  S('区域のようすと、\n印の説明が出ます','m4','legend'),
  S('右下の丸いボタンを押すと、\n今いる場所が出ます','m2','gps','tap',A('m5','fade',y=365),y=365)]),
 'follow':('再訪問を使う',[
  S('はじめに、\n右上の歯車を押します','home','gear','tap',A('f00','up',box='kmore'),y=0),
  S('「機能をふやす」を押します','f00','kmore','tap',A('f0a','fade',box='use')),
  S('再訪問の「使う」を押します','f0a','use','tap',A('f0','fade')),
  S('家の画面で\n「会えた」か「留守」を\n長く押します','f1','fmet','long',A('f2','fade',box='saihou')),
  S('また訪ねるときは「再訪問する」、\nそうでなければ\n「今回は記録だけ」を押します','f2','saihou','tap',A('f3','up',y=None)),
  S('メモや次の約束を入れて\n「記録する」を押します\n（入れなくても大丈夫です）','f3','memosave','tap',A('f3b','down',box='ftab',y=443)),
  S('下の「再訪問」で、\nいつでも見られます','f3b','ftab','tap',A('f4','fade',y=200),y=443)]),
}
ids={k:k+'-'+MODE for k in V}
VN={k:list(range(len(v[1])+2)) for k,v in V.items()} # 場面ごとの声の番号

def Td(key,i,text): V[key][1][i-1]['text']=text
if DET: # くわしい表示：ボタンの名前や場所がちがう所
    Td('record',3,'これで記録できました\n地図に印が付きます')
    V['record'][1][2]=dict(V['record'][1][2],act=None,after=None,box='house3',y=150)
    Td('apt',4,'記録した部屋に緑のチェックが付き、\n次の部屋に進みます')
    Td('take',3,'ほしい区域を押します')
    V['map'][1].insert(3,S('オレンジの数字は、\n訪ねるとよい家の\nおすすめ順です','map',y=150)); VN['map'].insert(4,'3b')
    V['follow'][1][0]=S('はじめに、\n右上の歯車を押します','home','gear','tap',A('fui','up',y=0),y=0)
    V['follow'][1][1]=S('下に動かして、\n「使う機能」をさがします','fui',None,'pan',A('f0a','fade',box='feath'),y=0)

FPS=30; K=W/390; SH=H-TOP; CH=SH/K
FULL={}
def full(n):
    if n not in FULL: FULL[n]=Image.open(f'{SHOTS}/{n}.png').convert('RGB').resize((W,round(844*K)),Image.LANCZOS)
    return FULL[n]
def bx(b): return B[b] if isinstance(b,str) else b
def autoy(box,y):
    if y is None: y=bx(box)[1]+bx(box)[3]/2-CH*0.62 if box else 0
    return max(0,min(y,844-CH))
if DET: # 見せる高さは、押す所が入るように決め、前の場面の終わりと次の場面の始まりをそろえる
    for key,(t,sc) in V.items():
        for x in sc:
            if x['box']: x['y']=autoy(x['box'],None)
        for a,b in zip(sc,sc[1:]):
            if a['after'] and a['after']['shot']==b['shot'] and a['act']!='pan': a['after']['y']=autoy(b['box'],b['y'])
CRED='© OpenStreetMap contributors'
MAPS={'r1','r2','r3','k1','k1b','k2','k3','k4','n0','n6','n7','n8','a1','a2','a2b','a3','a4','map','m1','m2','m3','m4','m5','f1','f2','f3','f3b'} # 地図が映る場面：切り取っても出典が読めるように、隅に書く
def view(im,y,shot=None):
    t=round(y*K); return im.crop((0,t,W,t+SH))
def head(title,i,n,text):
    im=Image.new('RGB',(W,TOP),NAVY); d=ImageDraw.Draw(im)
    d.text((24,12),f'{title}　{i}/{n}',font=F(26),fill=(170,220,210))
    size=44; L=text.split('\n')
    while True:
        f=F(size)
        if all(d.textlength(l,font=f)<=W-40 for l in L) and len(L)*size*1.3<=TOP-58: break
        size-=2
    assert len(L)<=3
    yy=56+(TOP-56-len(L)*size*1.3)/2-6
    for l in L: center(d,yy,l,f,WHITE); yy+=size*1.3
    return im
CUR=''; LOW=False # LOW＝下のタブまで見える場面（出典は、ボタンに重ならない上の隅に書く）
def frame(hd,scr):
    im=Image.new('RGB',(W,H),BG); im.paste(scr,(0,TOP)); im.paste(hd,(0,0))
    if CUR in MAPS:
        d=ImageDraw.Draw(im); w=d.textlength(CRED,font=F(17)); b=TOP+26 if LOW else H; d.rectangle([0,b-26,w+14,b],fill=WHITE); d.text((7,b-23),CRED,font=F(17),fill=(60,60,60))
    return im
def rect(box,y):
    x,by,w,h=bx(box); return [x*K,TOP+(by-y)*K,(x+w)*K,TOP+(by+h-y)*K]
def highlight(im,box,y,phase=0.0):
    d=ImageDraw.Draw(im); r=rect(box,y); g=6+6*(0.5-0.5*math.cos(phase*2*math.pi/1.1))
    r=[max(r[0]-g,5),max(r[1]-g,TOP+5),min(r[2]+g,W-5),min(r[3]+g,H-5)]
    if r[3]-r[1]<20: return
    d.rounded_rectangle(r,24,outline=WHITE,width=12); d.rounded_rectangle([r[0]+3,r[1]+3,r[2]-3,r[3]-3],21,outline=RED,width=7)
# 指（指先が画像の中央）
def make_hand(mirror=False):
    S_=3; C=420
    def shapes(d,g,col):
        def rr(a,r): d.rounded_rectangle([(C+a[0]-g)*S_,(C+a[1]-g)*S_,(C+a[2]+g)*S_,(C+a[3]+g)*S_],(r+g)*S_,fill=col)
        rr((-28,-6,28,170),28)      # 人さし指
        rr((-28,105,120,250),48)    # 手のひら
        rr((34,82,78,190),22); rr((76,92,118,190),21)  # ほかの指
        rr((-76,140,0,192),26)      # 親指
        rr((-4,225,104,330),34)     # 手首
    im=Image.new('RGBA',(2*C*S_,2*C*S_),(0,0,0,0)); d=ImageDraw.Draw(im)
    shapes(d,6,(74,50,38,255)); shapes(d,0,(246,205,172,255))
    d.line([((C+34)*S_,(C+112)*S_),((C+34)*S_,(C+165)*S_)],fill=(190,140,110,255),width=4*S_)
    d.line([((C+76)*S_,(C+116)*S_),((C+76)*S_,(C+165)*S_)],fill=(190,140,110,255),width=4*S_)
    d.rounded_rectangle([(C-17)*S_,(C+4)*S_,(C+17)*S_,(C+40)*S_],16*S_,fill=(255,230,214,255))
    im=im.resize((2*C,2*C),Image.LANCZOS)
    if mirror: im=im.transpose(Image.FLIP_LEFT_RIGHT)
    return im.rotate(-28 if mirror else 28,resample=Image.BICUBIC,center=(C,C))
HAND=make_hand(); HANDL=make_hand(True)
def put_hand(im,x,y,alpha=1.0,down=0.0,hand=None):
    h=hand or HAND; s=1-0.08*down
    if down: h=h.resize((round(h.width*s),)*2,Image.BICUBIC)
    if alpha<1: h=h.copy(); h.putalpha(h.getchannel('A').point(lambda a:int(a*alpha)))
    layer=Image.new('RGBA',(W,H-TOP),(0,0,0,0))
    layer.paste(h,(round(x-h.width/2),round(y-TOP-h.height/2)),h)
    part=im.crop((0,TOP,W,H)).convert('RGBA'); part.alpha_composite(layer); im.paste(part.convert('RGB'),(0,TOP))
def overlay(im,draw):
    o=Image.new('RGBA',(W,H),(0,0,0,0)); draw(ImageDraw.Draw(o)); o.paste((0,0,0,0),(0,0,W,TOP))
    base=im.convert('RGBA'); base.alpha_composite(o); im.paste(base.convert('RGB'))
def dot(d,x,y,r,a): d.ellipse([x-r,y-r,x+r,y+r],fill=(216,27,96,a))
def ripple(d,x,y,p):
    for q in (p,p-0.25):
        if 0<q<1:
            r=20+90*q; d.ellipse([x-r,y-r,x+r,y+r],outline=(216,27,96,int(255*(1-q))),width=8)
def ease(p): p=max(0,min(1,p)); return p*p*(3-2*p)
def sheet_top(n):
    im=full(n); px=im.load(); y=im.height-4
    while y>0 and min(px[6,y])>225: y-=2
    return y
def transition(a,y0,b,y1,kind,p):
    e=ease(p); y=y0+(y1-y0)*e
    if kind=='up':
        t=sheet_top(b); c=Image.blend(full(a),full(b),e)
        base=Image.blend(full(a),full(b).point(lambda v:v),e)
        c.paste(full(a).crop((0,t,W,full(a).height)).point(lambda v:int(v*(1-0.45*e))),(0,t))
        dy=round((full(b).height-t)*(1-e))
        c.paste(full(b).crop((0,t,W,full(b).height)),(0,t+dy))
    elif kind=='down':
        t=sheet_top(a); c=Image.blend(full(a),full(b),e)
        c.paste(full(b).crop((0,t,W,full(b).height)),(0,t))
        dy=round((full(a).height-t)*e)
        c.paste(full(a).crop((0,t,W,full(a).height)),(0,t+dy))
    else: c=Image.blend(full(a),full(b),e)
    return view(c,y)
def secs(n): return range(round(n*FPS))
KOE='koe'
def koe(key,i):
    f=f'{KOE}/{key}-{i}-detail.wav' if DET and os.path.exists(f'{KOE}/{key}-{i}-detail.wav') else f'{KOE}/{key}-{i}.wav'
    with wave.open(f) as w: assert (w.getframerate(),w.getnchannels(),w.getsampwidth())==(24000,1,2); return array.array('h',w.readframes(w.getnframes()))
AT=0.3  # 場面が始まってから声が出るまで（秒）
def render(sc,title,i,n,voice):  # voice＝声の長さ（秒）。声が終わるころに指が押す
    global CUR,LOW; CUR=sc['shot']; LOW=autoy(sc['box'],sc['y'])>=375
    hd=head(title,i,n,sc['text']); box=sc['box']; act=sc['act']; af=sc['after']; shot=sc['shot']
    y=autoy(box,sc['y']); base=view(full(shot),y); clock=0
    def still(scr=None,hl=True):
        nonlocal clock
        im=frame(hd,scr or base)
        if box and hl: highlight(im,box,y,clock/FPS)
        clock+=1; return im
    v=voice+AT
    read=max(1.6,0.09*len(sc['text']) if act!='pinch' else 1.6,v-(4.5 if act=='pinch' else 1.0 if act=='pan' else 1.1))
    if act is None:
        for f in secs(max(dur(sc['text']),v+0.8)): yield still()
        return
    for f in secs(read): yield still()
    if act=='pan':
        y1=autoy(af['box'],af['y']); N=round(0.8*FPS)
        for f in range(N+1): yield frame(hd,transition(shot,y,af['shot'],y1,'fade',f/N))
        scr=view(full(af['shot']),y1)
        for f in secs(1.8):
            im=frame(hd,scr); highlight(im,af['box'],y1,f/FPS); yield im
        return
    if act=='pinch':
        cx,cy=158*K,TOP+(430-y)*K
        def zoom(img,s):
            w,h=W/s,SH/s; ox=cx-cx/s; oy=(cy-TOP)-(cy-TOP)/s
            return img.crop((round(ox),round(oy),round(ox+w),round(oy+h))).resize((W,SH),Image.BILINEAR)
        wide=base; near=view(full(af['shot']),autoy(None,150))
        def fingers(im,dist,alpha,down):
            put_hand(im,cx-dist*0.62,cy+dist*0.45,alpha,down,HANDL); put_hand(im,cx+dist*0.62,cy-dist*0.45,alpha,down)
            overlay(im,lambda d:[dot(d,cx-dist*0.62,cy+dist*0.45,26,int(120*alpha)),dot(d,cx+dist*0.62,cy-dist*0.45,26,int(120*alpha))])
        for out in (True,False):
            for f in secs(0.5):
                p=ease(f/(0.5*FPS)); im=frame(hd,wide if out else near); fingers(im,50 if out else 230,p,0); yield im
            N=round(1.5*FPS)
            for f in range(N+1):
                p=ease(f/N); q=p if out else 1-p
                scr=zoom(wide,1+2.2*q)
                if q>0.6: scr=Image.blend(scr,near,(q-0.6)/0.4)
                im=frame(hd,scr); fingers(im,50+180*q,1,1); yield im
            for f in secs(1.0): yield frame(hd,near if out else wide)
        return
    press=sc.get('press')
    pb=press if press else box
    if isinstance(pb,str) and pb=='met': pb=MET
    r=rect(pb,y); tx,ty=(r[0]+r[2])/2,(r[1]+r[3])/2
    tx=min(tx,W-40); ty=max(TOP+30,min(ty,H-24))
    for f in secs(0.8):   # 指が近づく
        p=ease(f/(0.8*FPS)); im=still()
        put_hand(im,tx+190*(1-p),ty+230*(1-p),min(1,p*2.5)); yield im
    for f in secs(0.25): im=still(); put_hand(im,tx,ty); yield im
    if act=='long':
        N=round(1.8*FPS)
        for f in range(N):
            im=still(hl=False); put_hand(im,tx,ty,1,1)
            def dr(d,f=f):
                dot(d,tx,ty,30,110)
                d.arc([tx-74,ty-74,tx+74,ty+74],-90,-90+360*f/N,fill=(216,27,96,255),width=14)
                d.rounded_rectangle([tx-122,ty-150,tx+122,ty-92],18,fill=(216,27,96,255))
                d.text((tx-d.textlength('長く押す',font=F(34))/2,ty-143),'長く押す',font=F(34),fill=(255,255,255,255))
            overlay(im,dr); yield im
    else:
        for f in secs(0.35):
            im=still(); put_hand(im,tx,ty,1,1); overlay(im,lambda d,f=f:[dot(d,tx,ty,30,130),ripple(d,tx,ty,f/(0.7*FPS))]); yield im
    if not af:
        for f in secs(0.35):
            im=still(); put_hand(im,tx,ty); overlay(im,lambda d,f=f:ripple(d,tx,ty,0.5+f/(0.7*FPS))); yield im
        for f in secs(1.4): yield still()
        return
    abox=af['box']; y1=autoy(abox,af['y']) if (abox or af['y'] is not None) else y
    N=round(0.55*FPS)
    for f in range(N+1):   # 指が離れて画面が変わる
        p=f/N; im=frame(hd,transition(shot,y,af['shot'],y1,af['trans'],p))
        put_hand(im,tx+60*p,ty+80*p,1-p); overlay(im,lambda d:ripple(d,tx,ty,0.5+p*0.5)); yield im
    scr=view(full(af['shot']),y1)
    for f in secs(1.8):
        im=frame(hd,scr)
        if abox: highlight(im,abox,y1,f/FPS)
        yield im

for key,(title,scenes) in V.items():
    if [x for x in sys.argv[1:] if x!=MODE] and key not in sys.argv[1:]: continue
    name=ids[key]; t1=title.replace('\n','')
    out=f'{OUT}/{name}-ja.mp4'; tmp=f'{OUT}/{name}-tmp.mp4'; V_=[koe(key,i) for i in VN[key]]; cues=[(0.35,0)]
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-profile:v','main','-pix_fmt','yuv420p','-crf','25','-movflags','+faststart',tmp],stdin=subprocess.PIPE)
    n=0; samples=[]; last=None
    def emit(im):
        global n
        p.stdin.write(im.tobytes()); n+=1
    c=card('使い方',title)
    for f in secs(max(2.0,len(V_[0])/24000+0.8)): emit(c)
    last=c; shot_frames=[]
    for i,sc in enumerate(scenes):
        cues.append((n/FPS+AT,i+1)); frames=render(sc,t1,i+1,len(scenes),len(V_[i+1])/24000); first=next(frames)
        for f in range(1,9):
            m=Image.blend(last,first,f/9); m.paste(first.crop((0,0,W,TOP)),(0,0)); emit(m)
        emit(first); k=0
        for im in frames:
            emit(im); last=im
    end=card('おわり',title,'画面はすべて見本です\n地図：© OpenStreetMap contributors\nopenstreetmap.org/copyright\n声：VOICEVOX:WhiteCUL')
    cues.append((n/FPS+0.4,len(scenes)+1))
    for f in range(1,9): emit(Image.blend(last,end,f/9))
    for f in secs(3.0): emit(end)
    p.stdin.close(); assert p.wait()==0
    snd=array.array('h',bytes(2*round(n/FPS*24000))); prev=0
    for t,i in cues:
        a=round(t*24000); assert a>=prev,('声が重なる',key,i); snd[a:a+len(V_[i])]=V_[i]; prev=a+len(V_[i]); assert prev<=round(n/FPS*24000)
    with wave.open(f'{OUT}/{name}.wav','wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(snd.tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',tmp,'-i',f'{OUT}/{name}.wav','-c:v','copy','-af','loudnorm=I=-16:TP=-1.5','-c:a','aac','-b:a','64k','-ar','44100','-ac','1','-movflags','+faststart',out],check=True); os.remove(tmp); os.remove(f'{OUT}/{name}.wav')
    json.dump(cues,open(f'{OUT}/{name}.cues.json','w'))
    s0=scenes[0]; im=frame(head(t1,1,len(scenes),s0['text']),view(full(s0['shot']),autoy(s0['box'],s0['y'])))
    if s0['box']: highlight(im,s0['box'],autoy(s0['box'],s0['y']))
    im.crop((0,TOP+150,W,TOP+555)).resize((480,270),Image.LANCZOS).save(f'{OUT}/{name}.jpg',quality=85)
    print(name,round(n/FPS),'sec',os.path.getsize(out)//1024,'KB')
