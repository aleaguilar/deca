# 📦 Calculate All-In Pricing

> Computes total landed cost including duties and shipping

## Steps

| # | Step | Uses | Produces |
|---|------|------|----------|
| 1 | Validate Product | products.sku, products.hs_code, products.weight_kg... | ✓ ValidatedProduct |
| 2 | Lookup HS Classification | hs_codes.code, hs_codes.description, hs_codes.duty_rate... | ✓ HSCodeDetails |
| 3 | Get Carrier Rates | carrier_rates.zone_id, carrier_rates.price_per_kg, carrier_rates.min_charge... | ✓ CarrierQuote[] |
| 4 | Calculate Duties | tariff_rules.threshold, tariff_rules.percentage, tariff_rules.flat_fee | ✓ DutyBreakdown |
| 5 | **🎯 Compute All-In Price** | - | ✏️ price_calculations.product_id, price_calculations.total, price_calculations.breakdown, price_calculations.calculated_at |

## Data Flow

```mermaid
flowchart TD
    trigger["🖱️ onCalculateClick"]
    step1["<b>Step 1: Validate Product</b><br/>📖 products.sku, products.hs_code..."]
    step2["<b>Step 2: Lookup HS Classification</b><br/>📖 hs_codes.code, hs_codes.description..."]
    step3["<b>Step 3: Get Carrier Rates</b><br/>📖 carrier_rates.zone_id, carrier_rates.price_per_kg..."]
    step4["<b>Step 4: Calculate Duties</b><br/>📖 tariff_rules.threshold, tariff_rules.percentage..."]
    step5["🎯 <b>Step 5: Compute All-In Price</b><br/>✏️ price_calculations.product_id, price_calculations.total, price_calculations.breakdown, price_calculations.calculated_at"]
    result["✅ Result"]

    trigger --> step1
    step1 -->|"productId, hsCode"| step2
    step1 -->|"productId, hsCode"| step3
    step2 -->|"dutyRate, tariffRate"| step4
    step3 -->|"shippingCost, deliveryDays"| step5
    step4 -->|"dutyAmount, totalTaxes"| step5
    step5 --> result

    style step5 fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px
    style result fill:#2ecc71,stroke:#27ae60
```