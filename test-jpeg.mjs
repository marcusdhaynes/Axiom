import assert from 'node:assert/strict';
import {encodeJpeg,decodeJpeg} from './jpeg-engine.mjs';
import {pack,unpack} from './codec.mjs';
// Valid 48×32 baseline JPEG fixture; the parser must preserve the original bytes.
const data=Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAgADADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5d0Gz+7xXf6DZ/d4rB0Gz+7xXoGg2f3eKzxmFMqsTd0Gz+7xXoGg2f3eKwdBs/u8V3+g2f3eK+UxmFPOqxN7QbP7vFeDfFbUH1z4mak2ZDDYv9hhV0UFRGSHHHUGTzCCecEdOg+gNc1BPDfg/UtbYxq9rbs0XmIzK0p+WNSF5wXKjt16jrXzToNn93ivV4RyjmnVxTW3ur56v9PvPv/DvLeapVxslt7q9Xq/uVvvOU0Gz+7xXoGg2f3eKwdBs/u8V3+g2f3eK+4xmFPmKsTe0Gz+7xXf6DZ/d4rC0Gz+7xXf6DZ/d4r5TGYU82rE8z/aK1L7Poel+HYJMSXkpubgJNgiNOFVkHVWZsgnjMXcjjzXRbZIo/MkZURBuZmOAAOpJrd+K2oPrnxM1JsyeTYv9hhV0UFRGSHHHUGTzCCecEdOg4XxVqnmP/Ylm0bRDBuXHJ3A52e2MAnHfjjBB/TOHuH5QwdKilq1zP56/grI/XKWLocK8OQrVviaul1lKWqXyVk30S69f/9k=','base64'));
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
