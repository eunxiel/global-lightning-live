import type maplibregl from 'maplibre-gl';

/**
 * Custom SVG Lightning Bolt Sprite Generator for MapLibre GL JS.
 *
 * STRICT VISUAL SPEC:
 * - Pure individual lightning bolt silhouettes ONLY (transparent background).
 * - ZERO circles, ZERO dots, ZERO badges, ZERO enclosing shapes.
 * - Sharp jagged meteorological edges with subtle outer glow.
 * - Exact polarity colors:
 *     - Positive: Electric yellow (#FFD43B)
 *     - Negative: Electric blue   (#38BDF8)
 *     - Unknown:  Pure white      (#FFFFFF)
 */

interface BoltSpriteSpec {
  id: string;
  fill: string;
  stroke: string;
  glowColor: string;
  glowBlur: number;
  innerHighlight: string;
  brightCore?: boolean;
}

const BOLT_SPECS: BoltSpriteSpec[] = [
  {
    id: 'bolt-positive',
    fill: '#FFBE0B',
    stroke: '#FFF3B0',
    glowColor: '#F59E0B',
    glowBlur: 6,
    innerHighlight: '#FFFBEB',
  },
  {
    id: 'bolt-positive-fresh',
    fill: '#FFD84D',
    stroke: '#FFFFFF',
    glowColor: '#FFAE00',
    glowBlur: 11,
    innerHighlight: '#FFFFFF',
    brightCore: true,
  },
  {
    id: 'bolt-negative',
    fill: '#FFD43B',
    stroke: '#FFF7CC',
    glowColor: '#F59E0B',
    glowBlur: 5.5,
    innerHighlight: '#FFFBEB',
  },
  {
    id: 'bolt-negative-fresh',
    fill: '#FFE566',
    stroke: '#FFFFFF',
    glowColor: '#FFB703',
    glowBlur: 11,
    innerHighlight: '#FFFFFF',
    brightCore: true,
  },
  {
    id: 'bolt-unknown',
    fill: '#FDE68A',
    stroke: '#FEF9C3',
    glowColor: '#EAB308',
    glowBlur: 5,
    innerHighlight: '#FFFBEB',
  },
  {
    id: 'bolt-unknown-fresh',
    fill: '#FEF08A',
    stroke: '#FFFFFF',
    glowColor: '#FACC15',
    glowBlur: 10,
    innerHighlight: '#FFFFFF',
    brightCore: true,
  },
  {
    id: 'bolt-selected',
    fill: '#FFFBEB',
    stroke: '#FFD43B',
    glowColor: '#FFB703',
    glowBlur: 13,
    innerHighlight: '#FFFFFF',
    brightCore: true,
  },
];

function buildBoltSvg(spec: BoltSpriteSpec): string {
  // Iconic razor-sharp high-voltage lightning bolt path (transparent canvas, no enclosing shape)
  const mainPath = 'M37 4 L14 35 L29.5 35 L24 60 L50 27.5 L34 27.5 Z';
  const corePath = 'M35.5 10 L20.5 32 L31.5 32 L27.5 52 L43.5 30 L32.5 30 Z';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <filter id="g" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${(spec.glowBlur * 0.45).toFixed(2)}" result="b1" />
      <feGaussianBlur stdDeviation="${(spec.glowBlur * 0.9).toFixed(2)}" result="b2" />
      <feMerge>
        <feMergeNode in="b2" />
        <feMergeNode in="b1" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <g filter="url(#g)">
    <path d="${mainPath}" fill="${spec.glowColor}" opacity="${spec.brightCore ? '0.72' : '0.42'}" />
    <path d="${mainPath}" fill="${spec.fill}" stroke="${spec.stroke}" stroke-width="1.5" stroke-linejoin="miter" />
    <path d="${corePath}" fill="${spec.innerHighlight}" opacity="${spec.brightCore ? '0.9' : '0.36'}" />
  </g>
</svg>`;
}

function rasterizeSvgToImageData(svgMarkup: string, size = 64): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        resolve(ctx.getImageData(0, 0, size, size));
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = (err) => reject(err);
    img.src = encoded;
  });
}

let cachedImageData: Map<string, ImageData> | null = null;

function buildUserBeaconSvg(): string {
  // Crisp GPS crosshair target beacon (distinct from lightning bolt markers)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <filter id="ug" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <g filter="url(#ug)">
    <circle cx="32" cy="32" r="18" fill="none" stroke="#34D399" stroke-width="2.5" stroke-dasharray="6 4" opacity="0.9" />
    <line x1="32" y1="7" x2="32" y2="17" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" />
    <line x1="32" y1="47" x2="32" y2="57" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" />
    <line x1="7" y1="32" x2="17" y2="32" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" />
    <line x1="47" y1="32" x2="57" y2="32" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" />
    <circle cx="32" cy="32" r="6.5" fill="#10B981" stroke="#FFFFFF" stroke-width="2.5" />
  </g>
</svg>`;
}

async function ensureSpritesRasterized(): Promise<Map<string, ImageData>> {
  if (cachedImageData) return cachedImageData;
  const map = new Map<string, ImageData>();
  await Promise.all([
    ...BOLT_SPECS.map(async (spec) => {
      const data = await rasterizeSvgToImageData(buildBoltSvg(spec), 64);
      map.set(spec.id, data);
    }),
    (async () => {
      const data = await rasterizeSvgToImageData(buildUserBeaconSvg(), 64);
      map.set('user-location-beacon', data);
    })(),
  ]);
  cachedImageData = map;
  return map;
}

export async function registerBoltSprites(map: maplibregl.Map): Promise<void> {
  const sprites = await ensureSpritesRasterized();
  for (const [id, imageData] of sprites.entries()) {
    if (!map.hasImage(id)) {
      map.addImage(id, imageData, { pixelRatio: 2 });
    }
  }
}
