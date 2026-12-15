import { useEffect, useState } from "react";

let cachedBezelMap: string | null = null;

/**
 * 生成圆角玻璃倒角的二维法线/位移贴图（128x128 一次性缓存在内存中）。
 * 中心区域保持中性灰 (128, 128)，确保主体排版与文字不发生扭曲；
 * 仅在边缘 16% 倒角区域产生连续的曲率折射，模拟物理液态玻璃的边缘光弯折。
 */
function createRoundedBezelDisplacementMap(): string | null {
  if (cachedBezelMap) return cachedBezelMap;
  if (typeof document === "undefined") return null;

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = 0.5;
  const cornerRadius = 0.14;
  const innerHalf = half - cornerRadius;
  const bezelWidth = 0.17;

  for (let y = 0; y < size; y++) {
    const py = y / (size - 1) - 0.5;
    const ay = Math.abs(py);
    const dy = ay - innerHalf;

    for (let x = 0; x < size; x++) {
      const px = x / (size - 1) - 0.5;
      const ax = Math.abs(px);
      const dx = ax - innerHalf;

      // 圆角矩形有向距离函数（SDF）及解析梯度
      let distToEdge: number;
      let nx = 0;
      let ny = 0;

      if (dx > 0 && dy > 0) {
        const len = Math.hypot(dx, dy) || 1;
        distToEdge = cornerRadius - len;
        nx = (Math.sign(px) * dx) / len;
        ny = (Math.sign(py) * dy) / len;
      } else if (dx >= dy) {
        distToEdge = cornerRadius - dx;
        nx = Math.sign(px);
      } else {
        distToEdge = cornerRadius - dy;
        ny = Math.sign(py);
      }

      let r = 128;
      let g = 128;

      if (distToEdge < bezelWidth) {
        const clamped = Math.max(0, distToEdge);
        const t = 1 - clamped / bezelWidth;
        // 凸面液态倒角曲线：内平缓、外收敛折射
        const strength = Math.pow(Math.sin(t * Math.PI * 0.5), 1.35);
        r = Math.round(128 - nx * strength * 124);
        g = Math.round(128 - ny * strength * 124);
      }

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedBezelMap = canvas.toDataURL("image/png");
  return cachedBezelMap;
}

/**
 * 注入全局 SVG 液态玻璃边缘光学折射滤镜（零布局占位）。
 * CSS 通过 `backdrop-filter: blur(...) saturate(...) url(#sg-liquid-refract)` 引用。
 */
export const LiquidGlassDefs = () => {
  const [dispMap, setDispMap] = useState<string | null>(() => cachedBezelMap);

  useEffect(() => {
    if (!dispMap) {
      const next = createRoundedBezelDisplacementMap();
      if (next) setDispMap(next);
    }
  }, [dispMap]);

  if (!dispMap) return null;

  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden opacity-0"
    >
      <defs>
        <filter
          id="sg-liquid-refract"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={dispMap}
            x="0"
            y="0"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="bezelMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="bezelMap"
            scale="12"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          <feGaussianBlur in="refracted" stdDeviation="0.25" />
        </filter>
        <filter
          id="sg-liquid-refract-soft"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={dispMap}
            x="0"
            y="0"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="bezelMapSoft"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="bezelMapSoft"
            scale="7"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refractedSoft"
          />
        </filter>
      </defs>
    </svg>
  );
};
