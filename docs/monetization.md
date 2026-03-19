# Monetization Strategy

## Overview

The platform generates revenue from multiple sources while keeping the core experience accessible to all users.

The monetization model focuses on four main streams:

1. **Store Mode Subscriptions** – Businesses pay to manage their store presence and gain access to growth tools.
2. **Premium User Accounts** – Customers can upgrade to access advanced product discovery tools.
3. **Advertising & Promotion** – Stores can pay for additional visibility and promotional placement.
4. **Demand Data Insights (Future Revenue)** – Aggregated product search data can be used to generate market intelligence.

This structure ensures revenue from **both sides of the marketplace** while maintaining a useful free experience.

---

# 1. Store Mode Subscription

Store Mode allows businesses to list products, manage their inventory, and gain visibility to nearby customers.

The subscription system follows a **tiered structure**, where each tier unlocks additional tools that help businesses grow.

---

## Store Ownership Limits (Multi‑Store Subscription)

The platform separates **store ownership rights** from **store feature subscriptions**.

This means there are **two independent payment layers**:

1. **Owner Account Plan** – controls how many stores a user is allowed to create.
2. **Store Subscription Tier** – controls the features available for each individual store.

This structure prevents abuse while still allowing large businesses to operate multiple branches.

### Owner Account Plans

Owner plans determine the maximum number of stores an account can create.

Example plans:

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

### How Store Creation Works

When a user attempts to create a new store, the backend performs a validation step:

1. Count the number of stores currently owned by the user.
2. Check the owner's `store_limit` from their owner plan.
3. If the user has reached their limit, the platform blocks the creation of another store and prompts them to upgrade their owner plan.

Example:

```
User: Joshua
Owner Plan: Basic (max 1 store)

Joshua creates:
Joshua Tech Hub

If Joshua attempts to create another store:
→ Platform requires upgrade to Multi‑Store Plan
```

### Store Tier Subscriptions Remain Independent

Even when an owner has multiple stores, **each store still has its own subscription tier**.

Example:

```
Owner: Joshua
Owner Plan: Multi‑Store (max 5 stores)

Store A → Tier 1
Store B → Tier 4
Store C → Tier 2
```

Each store subscription is billed **separately**, allowing businesses to assign higher tiers only to stores that need advanced features.

This model ensures fair pricing while allowing the platform to scale for both small businesses and multi‑location retailers.

---

## Tier 1 — ₦1000 / month  
### Basic Store Mode

This is the entry-level plan that allows businesses to participate on the platform.

Features:

- Create and manage store profile
- Add products the store sells
- Edit product information
- Update stock availability
- Store page visible in search results

How it works:

A store owner creates a digital profile and lists their available products.

Example:

Kalumus Supermarket lists:

- Fanta 500ml
- Fanta 1L
- Fanta 1.5L

When a user searches for **Fanta**, the store appears in the search results.

Purpose:

Allows businesses to **digitally list their inventory and become discoverable by nearby customers**.

---

## Tier 2 — ₦2000 / month  
### Verified Store Badge

Includes everything in Tier 1 plus store verification.

How it works:

The platform verifies the legitimacy of the business through details such as:

- store location
- contact information
- business registration or identity verification

Once verified, the store receives a badge displayed on their profile.

Example display:

✔ Verified Store

Benefits:

- Builds trust with users
- Signals that the business is legitimate
- Encourages customers to choose verified stores over unverified listings

Purpose:

Helps create a **trustworthy marketplace environment**.

---

## Tier 3 — ₦3000 / month  
### Analytics Dashboard

Includes all previous features plus store performance analytics.

Features:

- number of store page views
- number of product search appearances
- number of users who opened the store page
- peak activity times for customer searches

Example insights:

- “Your store appeared in 1,240 product searches this week.”
- “Your store page was opened 310 times.”
- “Most users viewed your store between 6PM and 9PM.”

Purpose:

Helps businesses **understand customer behavior and improve product listings**.

---

## Tier 4 — ₦4000 / month  
### Price Drop Notifications

Includes all previous tiers plus the ability to send price drop alerts.

How it works:

When a store reduces the price of a product, the system notifies users who:

- recently searched for the product
- saved the store
- are tracking the product

Example notification:

Price Drop Alert  
Fanta 500ml  
Kalumus Supermarket  
₦350 → ₦300

Purpose:

Allows stores to **quickly attract customers during promotions and discounts**.

---

## Tier 5 — ₦5000 / month  
### Inventory Automation Tools

Includes all previous tiers plus tools that help stores manage inventory.

Features:

- low stock alerts
- automatic inventory monitoring
- out-of-stock notifications

Example alert:

Low stock warning  
Fanta 500ml — only 3 left

Purpose:

Helps businesses **avoid selling unavailable products and manage stock more efficiently**.

---

## Tier 6 — ₦6000 / month  
### Featured Map Pin

Includes all previous tiers plus enhanced visibility on the map.

How it works:

Stores subscribed to this tier appear as **highlighted pins on the map**, making them stand out visually.

Example:

⭐ TechHub Electronics  
📍 Mama T Grocery  
📍 City Pharmacy

Purpose:

Improves store visibility and increases the chances that nearby customers discover the business.

---

## Tier 7 — ₦7000 / month  
### Promoted Search Placement

Includes all previous tiers plus priority placement in search results.

How it works:

When users search for a product, promoted stores appear at the top of the results.

Example:

Search: Fanta

Results:

⭐ Sponsored  
Kalumus Supermarket  

📍 Buni Store  
📍 Mama T Grocery

Purpose:

Allows businesses to gain **maximum exposure when customers are actively searching for products**.

---

# 2. Premium User Accounts

Customers can upgrade to a **Premium account** to access advanced tools that make product discovery faster and smarter.

---

## Free Users

Free users can:

- search for products
- view nearby stores
- open store pages
- save stores
- manually compare prices

---

## Premium Users — ₦500–₦1000 / month

Premium users unlock additional tools.

### Automatic Price Comparison

Example:

Fanta 500ml

- Store A — ₦350
- Store B — ₦330
- Store C — ₦370

Purpose:

Allows users to instantly identify the **best price nearby**.

---

### Advanced Search Filters

Users can filter results by:

- closest store
- cheapest option
- highest rating
- product availability

Purpose:

Helps users find **the most relevant store faster**.

---

### Product Tracking

Users can track specific products and receive alerts.

Example:

Notify me when **PS5 is available nearby**.

Purpose:

Helps users discover **rare or high-demand products**.

---

### Price Drop Alerts

Users receive notifications when product prices decrease.

Example:

Price Drop Alert

Fanta 500ml  
Kalumus Supermarket  
₦350 → ₦300

Purpose:

Encourages users to purchase when prices drop.

---

# 3. Advertising & Promotions

Stores can purchase additional advertising options to increase visibility within the platform.

These advertising options are separate from subscription tiers and allow businesses to promote their products or offers to nearby users.

---

## Banner Ads

Stores can run promotional banners within the app.

Example:

50% OFF CHARGERS  
TechHub Electronics

Possible banner locations include:

- Home page
- Search results page
- Store pages

Purpose:

Allows businesses to promote discounts, new products, or special offers.

---

## Location-Based Ads

Stores can display ads to users who are physically near their location.

Example:

Nearby Deal  
Mama T Groceries  
Buy 2 get 1 free

Purpose:

Encourages nearby users to visit the store and take advantage of limited-time promotions.

Stores can pay for promotional visibility separate from subscription tiers.

---

## Promoted Search Ads

Stores appear at the top of product search results.

Example:

Search: Phone Charger

⭐ Sponsored  
TechHub Electronics

Purpose:

Drives targeted traffic from users actively searching for a product.

---

# 4. Demand Data Insights (Future Revenue)

The platform collects aggregated search data to identify product demand trends.

Example insight:

Most searched products in Yaba:

1. Fanta  
2. Bread  
3. Phone chargers

---

## Demand Insights Dashboard

Stores can see trending products near their location.

Example:

Trending products near your store:

- Phone chargers
- Power banks
- Indomie

Purpose:

Helps businesses decide what products to stock.

---

## Supply Gap Alerts

Example insight:

High demand detected

Product: Phone chargers  
Searches this week: 420  
Stores selling: 3

Purpose:

Helps stores identify profitable market opportunities.

---

## Market Reports

Example:

Top 10 searched products in Lagos this month.

These reports can be sold to:

- retail chains
- manufacturers
- market researchers

Purpose:

Provides valuable market intelligence for the retail industry.

---

---

# Pricing Strategy for the Nigerian Market

The subscription prices are intentionally designed to be **accessible to small and medium‑sized businesses in Nigeria**, while still allowing the platform to scale revenue as adoption grows.

### Affordable Entry Point

The entry tier begins at **₦1000 per month**, which is low enough for:

- small neighborhood shops
- kiosks
- independent retailers
- small supermarkets

This allows the platform to onboard a large number of businesses quickly.

### Gradual Feature Upgrades

Each tier increases by **₦1000 increments**, making upgrades predictable and affordable.

Example progression:

```
Tier 1 → ₦1000
Tier 2 → ₦2000
Tier 3 → ₦3000
Tier 4 → ₦4000
Tier 5 → ₦5000
Tier 6 → ₦6000
Tier 7 → ₦7000
```

This step‑by‑step structure allows businesses to upgrade **only when they begin to see value from the platform**.

### Designed for Local Retail Economics

Many Nigerian retail businesses operate with **tight margins**, so pricing must remain accessible while still providing meaningful tools.

The tier system ensures:

- small shops can join cheaply
- growing stores can unlock more tools
- successful businesses can invest in visibility and analytics

### Marketplace Growth Strategy

Lower early pricing helps the platform achieve **market penetration** quickly.

As more stores join the platform:

- search results become richer
- product discovery improves
- the platform becomes more valuable to users

This creates a **network effect**, where more stores attract more users, and more users attract more stores.

---
# Summary

The platform generates revenue through:

- store subscriptions
- premium user subscriptions
- advertising and promotions
- demand data insights

This diversified strategy allows the platform to scale while keeping the core product useful and accessible to all users.

---

## Tier Progression Overview

The tier system is designed so that each level builds logically on the previous one:

Tier 1 → Join the platform  
Tier 2 → Build trust with customers  
Tier 3 → Understand customer behavior  
Tier 4 → Run promotions and discounts  
Tier 5 → Manage inventory more efficiently  
Tier 6 → Increase visibility on the map  
Tier 7 → Dominate search results

This progression ensures that businesses naturally unlock more powerful growth tools as they move up the subscription tiers.