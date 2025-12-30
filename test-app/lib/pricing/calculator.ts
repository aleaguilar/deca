import { supabase } from '../db/supabase';
import { getProduct } from '../db/products';
import { lookupHSCode } from '../db/hs-codes';
import { getBestRate } from '../db/carrier-rates';

export interface AllInPrice {
  product_id: string;
  base_price: number;
  duties: number;
  shipping: number;
  total: number;
  breakdown: {
    duty_rate: number;
    shipping_rate: number;
    weight_kg: number;
  };
}

export async function calculateAllInPrice(
  productId: string,
  destinationZone: string
): Promise<AllInPrice | null> {
  // Step 1: Get product details
  const product = await getProduct(productId);
  if (!product) return null;
  
  // Step 2: Lookup HS code for duty rates
  const hsCode = await lookupHSCode(product.hs_code);
  if (!hsCode) return null;
  
  // Step 3: Get shipping rate
  const carrierRate = await getBestRate(destinationZone, product.weight_kg);
  if (!carrierRate) return null;
  
  // Step 4: Calculate totals
  const duties = product.price * (hsCode.duty_rate / 100);
  const shipping = Math.max(
    carrierRate.price_per_kg * product.weight_kg,
    carrierRate.min_charge
  );
  const total = product.price + duties + shipping;
  
  // Step 5: Save calculation result
  await supabase
    .from('price_calculations')
    .insert({
      product_id: productId,
      base_price: product.price,
      duties: duties,
      shipping: shipping,
      total: total,
      calculated_at: new Date().toISOString()
    });
  
  return {
    product_id: productId,
    base_price: product.price,
    duties,
    shipping,
    total,
    breakdown: {
      duty_rate: hsCode.duty_rate,
      shipping_rate: carrierRate.price_per_kg,
      weight_kg: product.weight_kg
    }
  };
}

