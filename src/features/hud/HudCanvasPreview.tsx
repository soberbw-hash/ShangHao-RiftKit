import { useEffect, useRef } from "react";

/**
 * 把 hudBadge 真实绘制函数产出的 base64 pixels 还原到可见 canvas 上。
 * 预览走的是产品同一套绘制代码，不是另画一张示意图。
 */
export const HudCanvasPreview = ({ spec }: { spec: { x: number; y: number; w: number; h: number; pixels: string } }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = spec.w;
    canvas.height = spec.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const raw = atob(spec.pixels);
    const bytes = new Uint8ClampedArray(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    ctx.putImageData(new ImageData(bytes, spec.w, spec.h), 0, 0);
  }, [spec]);

  return (
    <canvas
      ref={ref}
      className="block w-full"
      style={{ height: "auto", imageRendering: "auto" }}
    />
  );
};
