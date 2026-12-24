#!/usr/bin/env python3
"""Disposable-emulator-only exact signed APK SAF export round-trip."""
import hashlib
import pathlib
import re
import subprocess
import sys
import struct
import tempfile
import time
import xml.etree.ElementTree as ET

PKG = "com.somniel.axiom.android"
ACTIVITY = PKG + "/com.somniel.sur.axiom.MainActivity"
INPUT = "axiom-sur-input.bmp"
PACKED = INPUT + ".axm"
OUTPUT = "axiom-sur-restored.bmp"

def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, capture_output=True, text=True).stdout

def nodes():
    # Dumps are from a disposable device containing only synthetic test data.
    adb("shell", "uiautomator", "dump", "/sdcard/axiom-test-ui.xml")
    return list(ET.fromstring(adb("shell", "cat", "/sdcard/axiom-test-ui.xml")).iter("node"))

def center(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
    return str((x1+x2)//2), str((y1+y2)//2)

def click(label, timeout=25, required=True):
    until = time.monotonic()+timeout
    while time.monotonic()<until:
        try:
            for n in nodes():
                if label in (n.get("text"), n.get("content-desc")):
                    adb("shell", "input", "tap", *center(n))
                    return True
        except (subprocess.CalledProcessError, ET.ParseError, ValueError):
            pass
        time.sleep(.7)
    if required:
        raise AssertionError("UI control not found: " + label)
    return False

def downloads_if_needed(filename):
    if click(filename, timeout=5, required=False):
        return
    def observed(label):
        return click(label,timeout=2,required=False)
    def root_and_file():
        # A visible file is the only sufficient success, not a root label.
        if observed(filename):
            return True
        for label in ("Downloads","Download"):
            if observed(label) and click(filename,timeout=4,required=False):
                return True
        return False
    if root_and_file():
        return
    before=nodes()
    print("DocumentsUI before navigation:",[(n.get("text"),n.get("content-desc"),n.get("resource-id"),n.get("bounds")) for n in before if n.get("text") or n.get("content-desc") or n.get("class")=="android.widget.ImageButton"])
    # Avoid More options: it is Sort/Show hidden files, not storage roots.
    for label in ("Show roots","Open navigation drawer","Navigate up","Browse"):
        if observed(label) and root_and_file():
            return
    # Inspect actual DocumentsUI leading action, including new resource IDs.
    candidates=[]
    for n in nodes():
        if n.get("class") not in ("android.widget.ImageButton","android.widget.Button","android.widget.ImageView"):
            continue
        x,y=map(int,center(n))
        if x<250 and y<550 and n.get("package","").endswith("documentsui"):
            candidates.append(n)
    for n in candidates[:2]:
        adb("shell","input","tap",*center(n))
        if root_and_file():
            return
    adb("shell","input","swipe","10","900","650","900","350")
    if root_and_file():
        return
    print("DocumentsUI unresolved:",[(n.get("text"),n.get("content-desc"),n.get("resource-id"),n.get("bounds")) for n in nodes() if n.get("text") or n.get("content-desc")])
    raise AssertionError("Could not navigate file picker to "+filename)

def select_file(filename):
    click("Choose files")
    downloads_if_needed(filename)
    click("Open", timeout=2, required=False)
    click("Select", timeout=2, required=False)

def wait_file(name, should_exist=True):
    path="/sdcard/Download/"+name
    until=time.monotonic()+25
    while time.monotonic()<until:
        result=subprocess.run(["adb","shell","test","-s",path],capture_output=True)
        if (result.returncode==0)==should_exist:
            return
        time.sleep(.7)
    raise AssertionError("Unexpected file presence: "+path)

def set_restore_filename():
    for n in nodes():
        if n.get("class")=="android.widget.EditText":
            adb("shell","input","tap",*center(n))
            adb("shell","input","keyevent","KEYCODE_MOVE_END")
            old=n.get("text","")
            for _ in range(len(old)):
                adb("shell","input","keyevent","KEYCODE_DEL")
            adb("shell","input","text",OUTPUT)
            return
    raise AssertionError("Save-as filename field not found")

def sha(data):
    return hashlib.sha256(data).hexdigest()

if len(sys.argv) not in (2,3):
    raise SystemExit("usage: android-export-device.py SIGNED_CANDIDATE_APK [SIGNED_BASELINE_APK]")
baseline = sys.argv[2] if len(sys.argv)==3 else None
def install_time():
    match=re.search(r"firstInstallTime=([^\n]+)",adb("shell","dumpsys","package",PKG))
    assert match, "Cannot establish original install timestamp"
    return match.group(1).strip()
def save_dialog():
    if not click("Save", timeout=20, required=False): click("SAVE")
def verify_candidate_native_save():
    log=adb("logcat","-d","-s","AxiomSurExport:I","*:S")
    assert "SAF export complete" in log, "No candidate native writer completion evidence"

assert adb("get-serialno").strip().startswith("emulator-"), "Refusing physical or non-local device"
assert "package:" not in adb("shell","pm","path",PKG,check=False), "Need clean disposable emulator"
pixels = bytes([31, 91, 197]) * (32*32)
fixture = struct.pack("<2sIHHI",b"BM",54+len(pixels),0,0,54) + struct.pack("<IiiHHIIiiII",40,32,32,1,24,0,len(pixels),0,0,0,0) + pixels
try:
    with tempfile.TemporaryDirectory() as td:
        src=pathlib.Path(td)/INPUT
        src.write_bytes(fixture)
        assert "Success" in adb("install",baseline or sys.argv[1]), "Fresh install failed"
        original_install_time=install_time()
        adb("shell","mkdir","-p","/sdcard/Download")
        adb("push",str(src),"/sdcard/Download/"+INPUT)
        adb("shell","am","broadcast","-a","android.intent.action.MEDIA_SCANNER_SCAN_FILE","-d","file:///sdcard/Download/"+INPUT,check=False)
        adb("shell","am","start","-W","-n",PKG+"/com.somniel.axiom.preview.MainActivity" if baseline else ACTIVITY)
        select_file(INPUT)
        # Confirm actual create-document dialog before cancelling.
        until=time.monotonic()+30
        while time.monotonic()<until:
            try:
                if any(n.get("text") in ("Save","SAVE") for n in nodes()): break
            except (subprocess.CalledProcessError,ET.ParseError): pass
            time.sleep(.7)
        else: raise AssertionError("No native SAF create-document dialog")
        adb("shell","input","keyevent","4")
        wait_file(PACKED,False)
        click("Download "+PACKED)
        save_dialog()
        wait_file(PACKED)
        if baseline:
            # Baseline export already exists. Upgrade exact same package without uninstall.
            adb("shell","am","force-stop",PKG)
            assert "Success" in adb("install","-r",sys.argv[1]), "In-place candidate upgrade failed"
            assert install_time()==original_install_time, "Original app install timestamp changed"
            wait_file(PACKED)
            adb("logcat","-c")
            adb("shell","am","start","-W","-n",ACTIVITY)
        click("Decompress")
        select_file(PACKED)
        until=time.monotonic()+30
        while time.monotonic()<until:
            try:
                if any(n.get("class")=="android.widget.EditText" for n in nodes()): break
            except (subprocess.CalledProcessError,ET.ParseError): pass
            time.sleep(.7)
        else: raise AssertionError("Native restore save-as dialog did not open")
        set_restore_filename()
        if not click("Save",timeout=20,required=False): click("SAVE")
        wait_file(OUTPUT)
        restored=pathlib.Path(td)/OUTPUT
        adb("pull","/sdcard/Download/"+OUTPUT,str(restored))
        bytes_out=restored.read_bytes()
        assert bytes_out==fixture, "Restored bytes do not match"
        original=pathlib.Path(td)/"original-unchanged"
        adb("pull","/sdcard/Download/"+INPUT,str(original))
        assert original.read_bytes()==fixture, "Original input changed"
        verify_candidate_native_save()
        if baseline:
            # Also compress a new file after the in-place upgrade; use distinct names.
            next_name="axiom-sur-upgraded.bmp"
            next_path=pathlib.Path(td)/next_name
            next_path.write_bytes(fixture)
            adb("push",str(next_path),"/sdcard/Download/"+next_name)
            click("Compress")
            select_file(next_name)
            save_dialog()
            wait_file(next_name+".axm")
            print("PASS exact legacy-to-SUR in-place upgrade, original installation and exported bytes retained; new native export works")
        else:
            print("PASS exact signed APK fresh install, SAF cancellation, export, restore")
        print("expected_sha256="+sha(fixture),"actual_sha256="+sha(bytes_out))
except Exception:
    print("UI at failure:",adb("shell","cat","/sdcard/axiom-test-ui.xml",check=False))
    subprocess.run(["adb","exec-out","screencap","-p"],stdout=open("axiom-export-failure.png","wb"),check=False)
    raise
