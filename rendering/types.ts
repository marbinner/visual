export type Context2D = CanvasRenderingContext2D;
export interface Canvas<M = unknown> {
  model: M;
  canvas: HTMLCanvasElement;
  ctx: Context2D;
}
export interface GL<M = unknown> extends Canvas<M> {
  gl: WebGL2RenderingContext;
  program: (vertex: string, fragment: string) => WebGLProgram;
}
export interface GPU<M = unknown> extends Canvas<M> {
  device: GPUDevice;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
}

export type Pointer = { x: number; y: number; type: string };
export interface Hit {
  cursor?: string;
  tap?(): void;
  drag?(at: Pointer): void;
}
