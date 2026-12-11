#!/usr/bin/env bash
# Reproducible Android setup for Xcard.
# Capacitor plugins and core packages are pinned in package.json.
set -euo pipefail

echo "Installing pinned Xcard dependencies..."
npm install --no-audit --no-fund

echo "Building Xcard web assets..."
npm run build

if [ ! -d android ]; then
  echo "Creating Android project..."
  npx cap add android
fi

echo "Syncing Capacitor plugins with Android..."
npx cap sync android

# Make XCard immersive: hide Android status and navigation bars while app is open.
python3 - <<'PY'
from pathlib import Path
import re
files = list(Path("android/app/src/main/java").rglob("MainActivity.java"))
if not files:
    raise SystemExit("Capacitor MainActivity.java not found")
p = files[0]
src = p.read_text()
if "hideXCardSystemBars" not in src:
    src = re.sub(r"(package [^;]+;)", r"\1\n\nimport android.os.Build;\nimport android.os.Bundle;\nimport android.view.View;\nimport android.view.WindowInsets;\n", src, count=1)
    methods = """
    private void hideXCardSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            android.view.WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideXCardSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideXCardSystemBars();
    }
"""
    src = re.sub(r"(public class MainActivity extends BridgeActivity\s*\{)", r"\1" + methods, src, count=1)
    p.write_text(src)
PY

# Install the approved monochrome X CARDS launcher icon on every Android density.
python3 - <<'PY'
import struct, zlib
W=H=512
pixels=bytearray([0,0,0])*(W*H)
def put(x,y,c=(255,255,255)):
    if 0<=x<W and 0<=y<H:
        i=(y*W+x)*3; pixels[i:i+3]=bytes(c)
def line(x0,y0,x1,y1,width):
    import math
    dx=x1-x0;dy=y1-y0;steps=max(abs(dx),abs(dy),1)
    r=width/2
    for k in range(steps+1):
        x=x0+dx*k/steps;y=y0+dy*k/steps
        for yy in range(int(y-r),int(y+r)+1):
            for xx in range(int(x-r),int(x+r)+1):
                if (xx-x)**2+(yy-y)**2<=r*r: put(xx,yy)
# Large, bold X mark
line(120,105,390,365,78)
line(392,105,120,365,78)
# small curved-like slash under the X
line(105,382,410,295,12)
# Compact 5x7 bitmap lettering for CARDS
glyph={
'C':["01110","10001","10000","10000","10000","10001","01110"],
'A':["01110","10001","10001","11111","10001","10001","10001"],
'R':["11110","10001","10001","11110","10100","10010","10001"],
'D':["11110","10001","10001","10001","10001","10001","11110"],
'S':["01111","10000","10000","01110","00001","00001","11110"]}
scale=6; gap=12; word="CARDS"
wordw=len(word)*5*scale+(len(word)-1)*gap
x0=(W-wordw)//2;y0=420
for ch in word:
    for yy,row in enumerate(glyph[ch]):
        for xx,v in enumerate(row):
            if v=="1":
                for sy in range(scale):
                    for sx in range(scale):put(x0+xx*scale+sx,y0+yy*scale+sy)
    x0+=5*scale+gap
raw=b''.join(b'\\x00'+bytes(pixels[y*W*3:(y+1)*W*3]) for y in range(H))
def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
png=b'\\x89PNG\\r\\n\\x1a\\n'+chunk(b'IHDR',struct.pack('>2I5B',W,H,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
open('/tmp/xcard-icon.png','wb').write(png)
PY
file /tmp/xcard-icon.png
for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  RES="android/app/src/main/res/mipmap-${density}"
  mkdir -p "$RES"
  cp /tmp/xcard-icon.png "$RES/ic_launcher.png"
  cp /tmp/xcard-icon.png "$RES/ic_launcher_round.png"
  cp /tmp/xcard-icon.png "$RES/ic_launcher_foreground.png"
done

# Enable Google sign-in in the Firebase authentication plugin.
if [ -f android/variables.gradle ] && ! grep -q 'rgcfaIncludeGoogle' android/variables.gradle; then
  sed -i '/^ext {/a\    rgcfaIncludeGoogle = true' android/variables.gradle
fi

echo "Android project ready."
