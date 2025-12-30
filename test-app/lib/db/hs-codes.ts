import { supabase } from './supabase';

export interface HSCode {
  code: string;
  description: string;
  duty_rate: number;
  category: string;
}

export async function lookupHSCode(code: string): Promise<HSCode | null> {
  const { data, error } = await supabase
    .from('hs_codes')
    .select('code, description, duty_rate, category')
    .eq('code', code)
    .single();
  
  if (error) return null;
  return data as HSCode;
}

export async function getHSCodesByCategory(category: string): Promise<HSCode[]> {
  const { data } = await supabase
    .from('hs_codes')
    .select('code, description, duty_rate')
    .eq('category', category);
  
  return (data || []) as HSCode[];
}

