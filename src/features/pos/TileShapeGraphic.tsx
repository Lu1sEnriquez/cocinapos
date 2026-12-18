import Svg, { Circle, Polygon, Rect } from 'react-native-svg';
import type { ProductTileForm } from '@/data/seed/taqueriaSeed';

interface TileShapeGraphicProps {
  form: ProductTileForm;
  color: string;
  size: number;
  strokeColor?: string;
  strokeWidth?: number;
}

/**
 * Renders a crisp Loyverse-style geometric shape (square, circle, hexagon, or star)
 * for products displayed without a photo.
 */
export function TileShapeGraphic({
  form,
  color,
  size,
  strokeColor,
  strokeWidth = 0,
}: TileShapeGraphicProps) {
  const stroke = strokeColor ?? 'none';
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {form === 'CIRCLE' ? (
        <Circle
          cx="50"
          cy="50"
          r="46"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      ) : form === 'HEXAGON' ? (
        <Polygon
          points="50,4 92,27 92,73 50,96 8,73 8,27"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      ) : form === 'STAR' ? (
        <Polygon
          points="50,4 63,34 96,38 71,60 78,92 50,75 22,92 29,60 4,38 37,34"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      ) : (
        <Rect
          x="6"
          y="6"
          width="88"
          height="88"
          rx="14"
          ry="14"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
    </Svg>
  );
}
