import { supabase } from './supabase';

export interface CarrierRate {
  carrier_id: string;
  zone_id: string;
  price_per_kg: number;
  min_charge: number;
}

export async function getCarrierRates(zoneId: string): Promise<CarrierRate[]> {
  const { data } = await supabase
    .from('carrier_rates')
    .select('carrier_id, zone_id, price_per_kg, min_charge')
    .eq('zone_id', zoneId);
  
  return (data || []) as CarrierRate[];
}

export async function getBestRate(zoneId: string, weightKg: number): Promise<CarrierRate | null> {
  const rates = await getCarrierRates(zoneId);
  
  // Find cheapest rate for this weight
  let best: CarrierRate | null = null;
  let lowestCost = Infinity;
  
  for (const rate of rates) {
    const cost = Math.max(rate.price_per_kg * weightKg, rate.min_charge);
    if (cost < lowestCost) {
      lowestCost = cost;
      best = rate;
    }
  }
  
  return best;
}

