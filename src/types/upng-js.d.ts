declare module 'upng-js' {
  export interface DecodedPng {
    width: number;
    height: number;
    depth: number;
    ctype: number;
    frames: unknown[];
    data: Uint8Array;
  }

  export function decode(buffer: ArrayBuffer | Uint8Array): DecodedPng;
  export function toRGBA8(image: DecodedPng): ArrayBuffer[];
  export function encode(
    images: ArrayBufferLike[],
    width: number,
    height: number,
    cnum: number,
    dels?: number[],
    forbidPlte?: boolean
  ): ArrayBuffer;
}
