// Tipos mínimos de heic-decode (el paquete no trae los suyos). Lo usa lib/subidas.ts (D120).
declare module "heic-decode" {
  interface ImagenDecodificada {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  }
  function decodificar(opciones: { buffer: Buffer | ArrayBuffer | Uint8Array }): Promise<ImagenDecodificada>;
  export default decodificar;
}
