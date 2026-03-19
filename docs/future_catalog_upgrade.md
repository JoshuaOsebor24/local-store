# Future Architecture Upgrade: Product Catalog Layer

## Overview

The current backend structure allows stores to create their own products directly.
While this works well for the MVP, it can lead to duplicated products when many stores sell the same item.

For example:

- Store A sells **Fanta**
- Store B sells **Fanta**
- Store C sells **Fanta**

Each store currently creates its own product entry, which means the database may contain many duplicate product records.

To solve this problem in the future, we plan to introduce a **Product Catalog Layer**.

This architecture separates:

1. **Global product identity**
2. **Store-specific listings of that product**

This is a common architecture used by large marketplaces like **Amazon, Instacart, and Uber Eats**.

---

# Current Architecture (MVP)

Current database tables:

```
stores
products
product_variants
saved_stores
users
```

Relationship structure:

```
Store
 ↓
Product
 ↓
Product Variant
```

Example:

```
Store: Joshua Tech Hub

Product: Phone Charger

Variants:
- USB-C Charger → ₦4500
- Lightning Charger → ₦5000
```

### Advantages

- Simple
- Fast to build
- Easy to query
- Good for MVP development

### Limitations

If many stores sell the same product, duplicates appear:

```
Fanta
Fanta
Fanta
Fanta
Fanta
```

Problems this causes:

- Duplicate product data
- Harder analytics
- Messy search results
- Harder product standardization

---

# Future Architecture (Catalog Layer)

Future database structure:

```
stores
catalog_products
store_products
store_product_variants
saved_stores
users
```

Relationship structure:

```
Catalog Product
       ↓
   Store Product
       ↓
Store Product Variant
```

This means:

- A product exists **once globally**
- Stores attach themselves to that product

---

# New Tables

## catalog_products

Stores the **global definition of a product**.

Example fields:

```
id
name
category
brand
description
created_at
```

Example rows:

```
1 | Fanta | drinks | Coca-Cola
2 | Phone Charger | electronics | Generic
3 | Bread | groceries | null
```

This means **Fanta exists only once in the entire system**.

---

## store_products

Links a **store to a catalog product**.

Example fields:

```
id
store_id
catalog_product_id
custom_description
created_at
```

Example meaning:

```
Kalumus Supermarket sells Fanta
Joshua Tech Hub sells Phone Charger
```

This creates the store listing.

---

## store_product_variants

Stores **store-specific pricing and stock information**.

Example fields:

```
id
store_product_id
variant_name
price
stock_quantity
in_stock
```

Example:

```
Variant: 500ml
Price: ₦350
Stock: 25
```

Each store can price their product differently.

---

# Benefits of Catalog Architecture

## Reduced Duplication

Instead of:

```
Fanta
Fanta
Fanta
Fanta
```

The system stores it once.

---

## Better Search

Search works like this:

```
Search: "Fanta"
```

System flow:

1. Find **catalog product**
2. Find **stores selling it**
3. Return **store listings**

---

## Better Analytics

This architecture allows powerful insights like:

- Average price of Fanta in Lagos
- How many stores sell bread
- Most popular electronics product
- Most searched item

---

## Standardized Product Data

Catalog products allow:

- standardized descriptions
- shared product images
- brand information
- consistent categories

---

# Backend Changes Required

To implement this upgrade, the backend will need:

### New tables

```
catalog_products
store_products
store_product_variants
```

### Updated routes

New route responsibilities:

```
create catalog product
attach store to product
create store variant
search catalog
```

### Updated search system

Search will now work through:

```
catalog_products → store_products → variants
```

instead of directly through `products`.

---

# Migration Strategy

This upgrade should be done gradually.

## Phase 1

Keep the current system active.

```
products
product_variants
```

continue working.

---

## Phase 2

Introduce new tables:

```
catalog_products
store_products
store_product_variants
```

without removing old tables.

---

## Phase 3

Build new routes and test them.

---

## Phase 4

Switch search and product creation to the new system.

---

## Phase 5

Deprecate the old tables:

```
products
product_variants
```

---

# Example Future Flow

Example: A store adds **Fanta**.

### Step 1

Check if catalog contains:

```
Fanta
```

If not, create it.

---

### Step 2

Create a store listing.

```
Kalumus Supermarket sells Fanta
```

---

### Step 3

Add variants.

```
500ml → ₦350
1L → ₦600
1.5L → ₦850
```

---

# When This Upgrade Becomes Necessary

This architecture becomes valuable when:

- many stores sell identical products
- the catalog becomes large
- search becomes more complex
- analytics becomes important
- recommendations are introduced

---

# Current Recommendation

For the MVP, **continue using the current product system**.

It is simpler and faster to build.

The catalog architecture should be introduced once the platform grows.

---


---

# Future Ownership & Multi‑Store Subscription Rules

As the platform grows, the system will need to support **multiple stores owned by the same user**, while still enforcing monetization rules for store creation.

This means the architecture must support two separate layers of subscription:

1. **Owner Account Plan**
2. **Individual Store Subscription Tier**

These two layers control different things.

---

## Owner Account Plan

This subscription controls **how many stores a user is allowed to create**.

Example owner plans:

```
Basic Owner Plan
→ Maximum stores: 1

Multi‑Store Plan
→ Maximum stores: 5

Business Plan
→ Maximum stores: 20

Enterprise Plan
→ Unlimited stores
```

The backend must check this limit **before allowing a new store to be created**.

Example flow when creating a store:

```
User attempts to create a store
↓
Backend checks owner's store limit
↓
If limit reached → reject request
↓
If limit not reached → allow store creation
```

This prevents users from creating unlimited stores under a single basic subscription.

---

## Individual Store Subscription Tier

Each store still maintains its **own subscription tier** and feature access.

Example store tiers:

```
Tier 1
Tier 2
Tier 3
Tier 4
Tier 5
```

These tiers control features such as:

- product listing limits
- analytics access
- promoted visibility
- advanced tools

Example scenario:

```
User: Joshua
Owner Plan: Multi‑Store (max 5 stores)

Store A → Tier 1
Store B → Tier 4
Store C → Tier 2
```

Each store subscription is **paid separately**, even if owned by the same account.

---

## Backend Changes Required

To support this system, the backend will eventually need to introduce additional fields or tables.

Possible additions:

### Update `users` table

```
owner_plan
store_limit
```

Example:

```
owner_plan = basic
store_limit = 1
```

---

### Store Creation Validation

When creating a store (`POST /stores`), the backend must:

1. Count existing stores owned by the user
2. Compare the count with the user's `store_limit`
3. Reject creation if the limit is exceeded

Example logic:

```
SELECT COUNT(*) FROM stores WHERE owner_id = user_id
```

If count >= store_limit → block creation.

---

### Billing Separation

The system must treat:

```
Owner Plan Payment
Store Tier Payment
```

as **separate billing systems**.

Owner plan controls **store creation rights**, while store tiers control **store features**.

---

## Why This Architecture Is Important

This approach prevents users from abusing the platform by creating unlimited stores under a single subscription while still allowing legitimate businesses to manage multiple branches.

This model is commonly used by platforms such as:

- Shopify
- Uber Eats
- Google Business

---

# End of Document
