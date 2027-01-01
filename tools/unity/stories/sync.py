# sync.py <film>: when it flashes and when it bangs.
import subprocess,sys,array
f=sys.argv[1];r=lambda *a:subprocess.run(['./ffmpeg','-loglevel','error','-i',f,*a,'-'],capture_output=True).stdout
v=r('-vf','fps=60,scale=16:9,format=gray','-f','rawvideo');b=[sum(v[i:i+144])/144 for i in range(0,len(v),144)]
print('flash',[round(i/60,2) for i in range(1,len(b)) if b[i]-b[i-1]>25])
a=array.array('h',r('-ac','1','-ar','48000','-f','s16le'));w=480;e=[max(map(abs,a[i:i+w])) for i in range(0,len(a)-w,w)]
print('bang',[round(i/100,2) for i in range(5,len(e)) if e[i]>7000 and max(e[i-4:i])<e[i]*.72])
