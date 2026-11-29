// Exact coefficient-domain JPEG XL adapter. Never use a pixel-lossless fallback.
import {transcodeJpegToJpegXl,reconstructJpegFromJpegXl} from 'purejsimage/jpegxl';
export async function encodeJpeg(a){const result=await transcodeJpegToJpegXl(a,{reconstruction:'required',onlyIfSmaller:false,maxDecodedBytes:256*1024*1024,maxOutputBytes:128*1024*1024});if(!(result.data instanceof Uint8Array))throw Error('Missing JPEG XL payload');return result.data}
export async function decodeJpeg(a){const b=await reconstructJpegFromJpegXl(a,{maxDecodedBytes:256*1024*1024,maxOutputBytes:256*1024*1024});if(!(b instanceof Uint8Array))throw Error('Missing reconstructed JPEG');return b}
