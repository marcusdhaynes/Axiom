#!/usr/bin/env python3
"""Disposable-emulator-only exact signed APK SAF export round-trip."""
import hashlib
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

PKG = "com.somniel.axiom.android"
ACTIVITY = PKG + "/com.somniel.sur.axiom.MainActivity"
INPUT = "axiom-sur-input.txt"
PACKED = INPUT + ".axm"
OUTPUT = "axiom-sur-restored.txt"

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
    if click(filename, timeout=3, required=False):
        return
    if not click("Show roots", timeout=3, required=False):
        click("More options", timeout=3, required=False)
    click("Downloads", timeout=10)
    click(filename)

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

if len(sys.argv)!=2:
    raise SystemExit("usage: android-export-device.py SIGNED_APK")
assert adb("get-serialno").strip().startswith("emulator-"), "Refusing physical or non-local device"
assert "package:" not in adb("shell","pm","path",PKG,check=False), "Need clean disposable emulator"
fixture = b"Axiom exact native export fixture.\n"*128
try:
    with tempfile.TemporaryDirectory() as td:
        src=pathlib.Path(td)/INPUT
        src.write_bytes(fixture)
        assert "Success" in adb("install",sys.argv[1]), "Fresh install failed"
        adb("shell","mkdir","-p","/sdcard/Download")
        adb("push",str(src),"/sdcard/Download/"+INPUT)
        adb("shell","am","start","-W","-n",ACTIVITY)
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
        if not click("Save", timeout=20, required=False): click("SAVE")
        wait_file(PACKED)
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
        print("PASS exact signed APK fresh install, SAF cancellation, export, restore")
        print("expected_sha256="+sha(fixture),"actual_sha256="+sha(bytes_out))
except Exception:
    print("UI at failure:",adb("shell","cat","/sdcard/axiom-test-ui.xml",check=False))
    subprocess.run(["adb","exec-out","screencap","-p"],stdout=open("axiom-export-failure.png","wb"),check=False)
    raise
