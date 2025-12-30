# 📦 Pricing Page

**Route:** `/products/PricingPage`
**Type:** page

## Steps

| # | Step | Uses | Produces |
|---|------|------|----------|
| 1 | **🎯 Calculate All In Price** | - | ✏️ price_calculations.product_id, price_calculations.base_price... |
| 2 | Get Product | products.id, products.sku, products.name... | - |
| 3 | Get Products | products.id, products.sku, products.name... | - |
| 4 | **🎯 Create Product** | - | ✏️ products.sku, products.name... |
| 5 | Lookup H S Code | hs_codes.code, hs_codes.description, hs_codes.duty_rate... | - |
| 6 | Get H S Codes By Category | hs_codes.code, hs_codes.description, hs_codes.duty_rate | - |
| 7 | Get Carrier Rates | carrier_rates.carrier_id, carrier_rates.zone_id, carrier_rates.price_per_kg... | - |

## Tables

- **Reads:** products, hs_codes, carrier_rates
- **Writes:** price_calculations, products

## Data Flow

```mermaid
flowchart TD
    entry["🖱️ /products/PricingPage"]
    step1["🎯 <b>Calculate All In Price</b><br/>✏️ price_calculations.product_id, price_calculations.base_price"]
    step2["<b>Get Product</b><br/>📖 products.id, products.sku"]
    step3["<b>Get Products</b><br/>📖 products.id, products.sku"]
    step4["🎯 <b>Create Product</b><br/>✏️ products.sku, products.name"]
    step5["<b>Lookup H S Code</b><br/>📖 hs_codes.code, hs_codes.description"]
    step6["<b>Get H S Codes By Category</b><br/>📖 hs_codes.code, hs_codes.description"]
    step7["<b>Get Carrier Rates</b><br/>📖 carrier_rates.carrier_id, carrier_rates.zone_id"]
    result["✅ Complete"]

    entry --> step1
    step1 --> step2
    step2 --> step3
    step3 --> step4
    step4 --> step5
    step5 --> step6
    step6 --> step7
    step7 --> result

    style step1 fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px
    style step4 fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px
    style result fill:#2ecc71,stroke:#27ae60
```