

# Database Schema

## Overview

The database schema defines how all the data in the platform is organized and stored.

The system needs to store information about:

- users
- stores
- products
- product variants
- saved stores
- store subscriptions
- search activity

A relational database such as **PostgreSQL** works well because many of these entities are related to each other.

---

# Core Tables

## 1. Users

Stores information about normal users of the platform.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Unique identifier for the user |
| name | TEXT | User's full name |
| email | TEXT | User email address |
| password_hash | TEXT | Hashed password |
| premium_status | BOOLEAN | Indicates if the user has premium access |
| created_at | TIMESTAMP | Account creation time |

### Purpose

Users can:

- search for products
- save stores
- receive notifications
- access premium features

---

## 2. Stores

Stores information about businesses listed on the platform.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Unique store identifier |
| owner_id | UUID | Reference to the user who owns the store |
| store_name | TEXT | Name of the business |
| category | TEXT | Type of store (grocery, electronics, pharmacy, etc.) |
| address | TEXT | Store address |
| latitude | FLOAT | Store latitude coordinate |
| longitude | FLOAT | Store longitude coordinate |
| phone_number | TEXT | Store contact number |
| verified | BOOLEAN | Whether the store is verified |
| subscription_tier | INTEGER | Store subscription tier (1–7) |
| created_at | TIMESTAMP | Store creation time |

### Relationships

- A store belongs to a **user (owner)**.
- A store can have **many products**.

---

## 3. Products

Stores the basic product information.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Unique product identifier |
| store_id | UUID | Store selling the product |
| product_name | TEXT | Name of the product |
| description | TEXT | Optional product description |
| created_at | TIMESTAMP | Time the product was added |

### Relationships

- Each product belongs to **one store**.
- Each product can have **multiple variants**.

Example:

Product: Fanta  
Variants: 500ml, 1L, 1.5L

---

## 4. Product Variants

Stores variations of a product such as size or version.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Unique variant identifier |
| product_id | UUID | Reference to product |
| variant_name | TEXT | Variant label (e.g., 500ml, 1L) |
| price | DECIMAL | Price of the variant |
| stock_quantity | INTEGER | Quantity available |
| in_stock | BOOLEAN | Whether the variant is available |

### Purpose

Allows stores to list multiple versions of the same product.

Example:

Fanta  
- 500ml  
- 1L  
- 1.5L

---

## 5. Saved Stores

Tracks stores that users choose to save.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Unique record identifier |
| user_id | UUID | User who saved the store |
| store_id | UUID | Store that was saved |
| created_at | TIMESTAMP | When the store was saved |

### Purpose

Allows users to easily return to favorite stores.

---

## 6. Store Subscriptions

Tracks store subscription levels.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Subscription record |
| store_id | UUID | Store that owns the subscription |
| tier | INTEGER | Subscription tier (1–7) |
| start_date | TIMESTAMP | Subscription start date |
| end_date | TIMESTAMP | Subscription expiration date |
| active | BOOLEAN | Indicates if subscription is active |

### Purpose

Controls which paid features a store can access.

---

## 7. Search Logs

Stores anonymized product search activity.

### Fields

| Field | Type | Description |
|------|------|-------------|
| id | UUID / SERIAL | Search record identifier |
| product_name | TEXT | Product searched |
| latitude | FLOAT | User search location latitude |
| longitude | FLOAT | User search location longitude |
| timestamp | TIMESTAMP | Time of search |

### Purpose

Search data can be used for:

- demand insights
- trending product analytics
- supply gap detection

---

# Relationships Diagram (Conceptual)

User
│
├── owns → Store
│           │
│           ├── has → Products
│           │          │
│           │          └── has → Product Variants
│           │
│           └── has → Subscription
│
└── saves → Stores

Users also generate **Search Logs**.

---

# MVP Database Tables

For the first version of the app, the minimum required tables are:

- users
- stores
- products
- product_variants
- saved_stores

Other tables such as subscriptions and search logs can be added as the platform grows.

---

# Future Database Extensions

As the platform expands, the database may include additional tables such as:

- reviews
- store ratings
- notifications
- chat messages
- product tracking
- advertising campaigns
- analytics reports

These features are not necessary for the initial MVP but can be added later without redesigning the core schema.