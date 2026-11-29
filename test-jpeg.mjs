import assert from 'node:assert/strict';
import {encodeJpeg,decodeJpeg} from './jpeg-engine.mjs';
import {pack,unpack} from './codec.mjs';
const data=Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/2wBDAQICAgICAgUDAwUKBwYHCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8b/Bfwh+4Da/Q7a9b8F/CH7n+i8/SvSvBfwh+5/ovH0r1vwX8IfuA2v0O2jB4zzDw88Q/g98818F/CH7hFr/47Xrngv4Q/cItf/Ha9J8F/CH7n+i8/SvW/Bfwh+4Ra/8AjtfVYPGban91+HniH8Hvnifgv4Q/cItf/Ha9b8F/CH7n+i8fSvSfBfwh+4Ra/wDjteueC/hD9wi1/wDHa/K8HjNtT/Cnw88Q/g98818F/CH7gNr9Dtr1vwX8Ifuf6Lz9K9K8F/CH7n+i8fSvW/Bfwh+4Da/Q7a+qweM8z+6/DzxD+D3z/9k=','base64'));
const jxl=await encodeJpeg(data);assert.deepEqual(await decodeJpeg(jxl),data);
const archive=await pack('fixture.jpg',data);assert.deepEqual((await unpack(archive)).data,data);
const h=new DataView(archive.buffer,archive.byteOffset).getUint32(4,true);
const header=JSON.parse(new TextDecoder().decode(archive.slice(8,8+h)));
console.log('JPEG XL exact reconstruction passed', {input:data.length,jxl:jxl.length,archive:archive.length,mode:header.mode});
// Exercise archive mode 3 even if this tiny fixture is smaller with another codec.
const meta=new TextEncoder().encode(JSON.stringify({name:'fixture.jpg',size:data.length,mode:3,stride:0}));
const n=Buffer.alloc(4);n.writeUInt32LE(meta.length);
const forced=Uint8Array.from(Buffer.concat([Buffer.from('AXW1'),n,meta,new Uint8Array(await crypto.subtle.digest('SHA-256',data)),jxl]));
assert.deepEqual((await unpack(forced)).data,data);
forced[8+meta.length]^=1;await assert.rejects(()=>unpack(forced));
console.log('Mode 3 and integrity gate passed');
