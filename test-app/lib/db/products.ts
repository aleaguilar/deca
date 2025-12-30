import { supabase } from './supabase';

export interface Product {
  id: string;
  sku: string;
  name: string;
  price: number;
  hs_code: string;
  weight_kg: number;
}

export async function getProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select('id, sku, name, price, hs_code, weight_kg')
    .eq('id', id)
    .single();
  
  if (error) return null;
  return data as Product;
}

export async function getProducts(): Promise<Product[]> {
  const { data } = await supabase
    .from('products')
    .select('id, sku, name, price');
  
  return (data || []) as Product[];
}

export async function createProduct(product: Omit<Product, 'id'>): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .insert({ 
      sku: product.sku,
      name: product.name,
      price: product.price,
      hs_code: product.hs_code,
      weight_kg: product.weight_kg
    });
  
  if (error) return null;
  return data as Product;
}

