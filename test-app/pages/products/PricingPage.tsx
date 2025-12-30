import React, { useState } from 'react';
import { calculateAllInPrice, AllInPrice } from '../../lib/pricing/calculator';
import { getProducts } from '../../lib/db/products';

interface Product {
  id: string;
  name: string;
  price: number;
}

export default function PricingPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  const [zone, setZone] = useState<string>('US-WEST');
  const [result, setResult] = useState<AllInPrice | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Load products on mount
  React.useEffect(() => {
    async function loadProducts() {
      const data = await getProducts();
      setProducts(data);
    }
    loadProducts();
  }, []);
  
  async function handleCalculate() {
    if (!selectedProduct) return;
    
    setLoading(true);
    try {
      const price = await calculateAllInPrice(selectedProduct, zone);
      setResult(price);
    } finally {
      setLoading(false);
    }
  }
  
  return (
    <div className="pricing-page">
      <h1>All-In Pricing Calculator</h1>
      
      <div className="form">
        <select 
          value={selectedProduct}
          onChange={(e) => setSelectedProduct(e.target.value)}
        >
          <option value="">Select a product</option>
          {products.map(p => (
            <option key={p.id} value={p.id}>{p.name} (${p.price})</option>
          ))}
        </select>
        
        <select value={zone} onChange={(e) => setZone(e.target.value)}>
          <option value="US-WEST">US West</option>
          <option value="US-EAST">US East</option>
          <option value="EU">Europe</option>
          <option value="ASIA">Asia</option>
        </select>
        
        <button onClick={handleCalculate} disabled={loading || !selectedProduct}>
          {loading ? 'Calculating...' : 'Calculate All-In Price'}
        </button>
      </div>
      
      {result && (
        <div className="result">
          <h2>Price Breakdown</h2>
          <table>
            <tbody>
              <tr>
                <td>Base Price</td>
                <td>${result.base_price.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Duties ({result.breakdown.duty_rate}%)</td>
                <td>${result.duties.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Shipping ({result.breakdown.weight_kg}kg @ ${result.breakdown.shipping_rate}/kg)</td>
                <td>${result.shipping.toFixed(2)}</td>
              </tr>
              <tr className="total">
                <td><strong>Total</strong></td>
                <td><strong>${result.total.toFixed(2)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

