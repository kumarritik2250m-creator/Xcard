#!/usr/bin/env bash
# Reproducible Android setup for Xcard.
# Capacitor plugins and core packages are pinned in package.json.
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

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

# Register Gmail OAuth return link in the generated Android launcher activity.
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
p = Path("android/app/src/main/AndroidManifest.xml")
ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
tree = ET.parse(p)
root = tree.getroot()
android = "{http://schemas.android.com/apk/res/android}"
activity = None
for candidate in root.findall(".//activity"):
    actions = [node.get(android + "name") for node in candidate.findall("./intent-filter/action")]
    categories = [node.get(android + "name") for node in candidate.findall("./intent-filter/category")]
    if "android.intent.action.MAIN" in actions and "android.intent.category.LAUNCHER" in categories:
        activity = candidate
        break
if activity is None:
    raise SystemExit("Android launcher activity not found in AndroidManifest.xml")
already = any(
    data.get(android + "scheme") == "xcard" and data.get(android + "host") == "gmail-connected"
    for intent in activity.findall("./intent-filter")
    for data in intent.findall("./data")
)
if not already:
    intent = ET.SubElement(activity, "intent-filter")
    ET.SubElement(intent, "action", {android + "name": "android.intent.action.VIEW"})
    ET.SubElement(intent, "category", {android + "name": "android.intent.category.DEFAULT"})
    ET.SubElement(intent, "category", {android + "name": "android.intent.category.BROWSABLE"})
    ET.SubElement(intent, "data", {android + "scheme": "xcard", android + "host": "gmail-connected"})
    tree.write(p, encoding="utf-8", xml_declaration=True)
PY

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

# Generate a safe-zone adaptive launcher icon. Keep the full X + CARDS artwork
# inside Android's central adaptive-icon safe area so launcher masks cannot crop it.
if [ -f android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png ] && [ -f android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png ]; then
  echo "Keeping existing committed XCard launcher icons."
else
PROJECT_DIR="$PROJECT_DIR" python3 - <<'PY'
import struct, os, zlib, math
W=H=512
px=bytearray(W*H*4)
def put(x,y,c=(255,255,255,255)):
    if 0<=x<W and 0<=y<H:
        i=(y*W+x)*4; px[i:i+4]=bytes(c)
def thick_line(x0,y0,x1,y1,width):
    dx=x1-x0; dy=y1-y0; steps=max(abs(dx),abs(dy),1); r=width/2
    for k in range(steps+1):
        x=x0+dx*k/steps; y=y0+dy*k/steps
        for yy in range(max(0,int(y-r-1)),min(H,int(y+r+2))):
            for xx in range(max(0,int(x-r-1)),min(W,int(x+r+2))):
                if (xx-x)**2+(yy-y)**2<=r*r: put(xx,yy)
# Stylized X and crossing swoosh, reduced to fit the adaptive safe zone.
thick_line(142,112,370,292,54)
thick_line(370,112,142,292,54)
thick_line(126,321,390,244,9)
# CARDS wordmark, centered beneath the X and safely away from the mask edge.
glyph={
'C':["01110","10001","10000","10000","10000","10001","01110"],
'A':["01110","10001","10001","11111","10001","10001","10001"],
'R':["11110","10001","10001","11110","10100","10010","10001"],
'D':["11110","10001","10001","10001","10001","10001","11110"],
'S':["01111","10000","10000","01110","00001","00001","11110"]}
scale=7; gap=12; word="CARDS"
wordw=len(word)*5*scale+(len(word)-1)*gap
x0=(W-wordw)//2; y0=354
for ch in word:
    for yy,row in enumerate(glyph[ch]):
        for xx,v in enumerate(row):
            if v=="1":
                for sy in range(scale):
                    for sx in range(scale): put(x0+xx*scale+sx,y0+yy*scale+sy)
    x0+=5*scale+gap
def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
raw=b''.join(b'\x00'+bytes(px[y*W*4:(y+1)*W*4]) for y in range(H))
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',W,H,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
open(os.path.join(os.environ['PROJECT_DIR'], 'xcard-foreground.png'),'wb').write(png)
# Legacy launcher icon: black canvas with foreground artwork composited at center.
rgb=bytearray(W*H*3)
for i in range(W*H):
    a=px[i*4+3]/255
    for k in range(3): rgb[i*3+k]=int(px[i*4+k]*a)
rawrgb=b''.join(b'\x00'+bytes(rgb[y*W*3:(y+1)*W*3]) for y in range(H))
legacy=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',W,H,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(rawrgb,9))+chunk(b'IEND',b'')
open(os.path.join(os.environ['PROJECT_DIR'], 'xcard-legacy.png'),'wb').write(legacy)
PY
file "$PROJECT_DIR"/xcard-foreground.png "$PROJECT_DIR"/xcard-legacy.png
for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  RES="android/app/src/main/res/mipmap-${density}"
  mkdir -p "$RES"
  cp "$PROJECT_DIR"/xcard-legacy.png "$RES/ic_launcher.png"
  cp "$PROJECT_DIR"/xcard-legacy.png "$RES/ic_launcher_round.png"
  cp "$PROJECT_DIR"/xcard-foreground.png "$RES/ic_launcher_foreground.png"
done
mkdir -p android/app/src/main/res/mipmap-anydpi-v26
cat > android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/xcard_icon_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
XML
cp android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml
mkdir -p android/app/src/main/res/values
cat > android/app/src/main/res/values/xcard_icon.xml <<'XML'
<resources>
    <color name="xcard_icon_background">#000000</color>
</resources>
XML
fi

# Enable Google sign-in in the Firebase authentication plugin.
if [ -f android/variables.gradle ] && ! grep -q 'rgcfaIncludeGoogle' android/variables.gradle; then
  sed -i '/^ext {/a\    rgcfaIncludeGoogle = true' android/variables.gradle
fi

echo "Android project ready."
