#!/bin/bash
# Rebuild hithub.apk without Gradle. Requires the preinstalled Android tools in
# /opt/android-bt and the android-34 platform jar.
set -euo pipefail
cd "$(dirname "$0")"

# The bundled aapt2/zipalign are x86_64, so use the system ARM64 tools and
# the Java wrappers in /opt/android-bt for dexing and signing.
AAPT2=/usr/bin/aapt2
ZIPALIGN=/usr/bin/zipalign
D8=/opt/android-bt/android-14/d8
APKSIGNER=/opt/android-bt/android-14/apksigner
ANDROID_JAR=/opt/android-platform/android-34/android.jar
KS=key/hithub.jks
ALIAS=hithub
PASS=hithub2026

if [ ! -f "$KS" ]; then
  mkdir -p key
  keytool -genkeypair -keystore "$KS" -alias "$ALIAS" -storepass "$PASS" -keypass "$PASS" \
    -keyalg RSA -keysize 2048 -validity 10000 -noprompt \
    -dname "CN=hithub, OU=Hithub, O=Hithub, L=Local, ST=Local, C=CN"
fi

rm -rf build
mkdir -p build/classes build/dex build/flat build/gen

echo "[1/6] compile resources"
"$AAPT2" compile --dir res -o build/res.zip
python3 - <<'PY'
import zipfile
zipfile.ZipFile('build/res.zip').extractall('build/flat')
PY

echo "[2/6] link resources and assets"
"$AAPT2" link -o build/base.apk -I "$ANDROID_JAR" \
  --manifest AndroidManifest.xml --java build/gen \
  --min-sdk-version 26 --target-sdk-version 34 \
  -A assets \
  $(find build/flat -name '*.flat')

echo "[3/6] compile Java"
javac -source 8 -target 8 -Xlint:-options -bootclasspath "$ANDROID_JAR" -cp "$ANDROID_JAR" \
  -d build/classes $(find src -name '*.java') $(find build/gen -name '*.java')

echo "[4/6] dex"
"$D8" --min-api 26 --lib "$ANDROID_JAR" --output build/dex $(find build/classes -name '*.class')

echo "[5/6] assemble and align"
python3 - <<'PY'
import zipfile
base = zipfile.ZipFile('build/base.apk')
out = zipfile.ZipFile('build/unsigned.apk', 'w', zipfile.ZIP_STORED)
seen = set()
for name in base.namelist():
    if name.startswith('META-INF/') or name == 'classes.dex' or name in seen:
        continue
    seen.add(name)
    out.writestr(name, base.read(name))
out.write('build/dex/classes.dex', 'classes.dex', zipfile.ZIP_STORED)
out.close()
print('  entries:', len(zipfile.ZipFile('build/unsigned.apk').namelist()))
PY
"$ZIPALIGN" -f -p 4 build/unsigned.apk build/aligned.apk

echo "[6/6] sign and verify"
"$APKSIGNER" sign --ks "$KS" --ks-key-alias "$ALIAS" --ks-pass "pass:$PASS" \
  --key-pass "pass:$PASS" --min-sdk-version 26 --max-sdk-version 34 \
  --out build/hithub.apk build/aligned.apk
"$APKSIGNER" verify --verbose build/hithub.apk
"$AAPT2" dump badging build/hithub.apk | sed -n '1,6p'
ls -lh build/hithub.apk

# Optional convenience for the DSH phone environment: copy the APK to the
# phone's Download folder when HITHUB_COPY_TO_PHONE=1.
if [ "${HITHUB_COPY_TO_PHONE:-0}" = "1" ] && [ -d /sdcard/Download ]; then
  mkdir -p /sdcard/Download/DSH-Go
  cp -f build/hithub.apk /sdcard/Download/DSH-Go/hithub.apk
  chmod 644 /sdcard/Download/DSH-Go/hithub.apk
  echo "copied to /sdcard/Download/DSH-Go/hithub.apk"
fi
