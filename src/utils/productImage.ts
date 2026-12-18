import type { ImageSource } from 'expo-image';

const BUNDLED_PRODUCT_IMAGES: Readonly<Record<string, number>> = {
  'asset://combo-3-tacos': require('../../assets/images/products/combo-3-tacos.jpg') as number,
  'asset://taco-asada': require('../../assets/images/products/taco-asada.jpg') as number,
  'asset://orden-tacos': require('../../assets/images/products/orden-tacos.jpg') as number,
  'asset://quesadilla': require('../../assets/images/products/quesadilla.jpg') as number,
  'asset://caramelo': require('../../assets/images/products/caramelo.jpg') as number,
  'asset://vampiro': require('../../assets/images/products/vampiro.jpg') as number,
  'asset://burro-tradicional': require('../../assets/images/products/burro-tradicional.jpg') as number,
  'asset://burro-especial': require('../../assets/images/products/burro-especial.jpg') as number,
  'asset://papa-asada': require('../../assets/images/products/papa-asada.jpg') as number,
  'asset://papas-francesas': require('../../assets/images/products/papas-francesas.jpg') as number,
  'asset://papas-sazonadas': require('../../assets/images/products/papas-sazonadas.jpg') as number,
  'asset://hamburguesa': require('../../assets/images/products/hamburguesa.jpg') as number,
  'asset://hamburguesa-doble': require('../../assets/images/products/hamburguesa-doble.jpg') as number,
  'asset://nachos': require('../../assets/images/products/nachos.jpg') as number,
  'asset://boneless': require('../../assets/images/products/boneless.jpg') as number,
  'asset://frijoles': require('../../assets/images/products/frijoles.jpg') as number,
  'asset://extra-verdura': require('../../assets/images/products/extra-verdura.jpg') as number,
  'asset://agua-horchata': require('../../assets/images/products/agua-horchata.jpg') as number,
  'asset://refresco-600': require('../../assets/images/products/refresco-600.jpg') as number,
  'asset://refresco-lata': require('../../assets/images/products/refresco-lata.jpg') as number,
};

/**
 * Resolves a product/modifier `imageUrl` string into an `expo-image` / RN `Image` source.
 * Supports `asset://...` keys for bundled offline product photos as well as `data:`, `file:`, and `http(s):` URIs.
 */
export function resolveProductImageSource(
  imageUrl: string | null | undefined
): ImageSource | number | undefined {
  if (!imageUrl) return undefined;
  const trimmed = imageUrl.trim();
  if (!trimmed) return undefined;
  const bundled = BUNDLED_PRODUCT_IMAGES[trimmed];
  if (bundled !== undefined) return bundled;
  return { uri: trimmed };
}
