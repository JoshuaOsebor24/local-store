

# API Design

## Overview

The API is the communication layer between the **frontend** and the **backend**.

The frontend sends requests to the backend through API endpoints, and the backend responds with data from the database.

Example flow:

User searches **Fanta**  
↓  
Frontend sends request to backend  
↓  
Backend queries the database  
↓  
Backend returns matching stores  
↓  
Frontend displays results

---

# API Base URL

Example base URL:

```
/api
```

All endpoints will be built under this path.

Example:

```
/api/search
/api/stores
/api/products
```

---

# Authentication Endpoints

These endpoints manage user accounts and login.

## POST /api/signup

Creates a new user account.

Request:

```json
{
  "name": "Joshua",
  "email": "joshua@email.com",
  "password": "password123"
}
```

Response:

```json
{
  "message": "User created successfully"
}
```

---

## POST /api/login

Authenticates a user.

Request:

```json
{
  "email": "joshua@email.com",
  "password": "password123"
}
```

Response:

```json
{
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "name": "Joshua"
  }
}
```

---

# Store Endpoints

These endpoints manage store information.

## POST /api/stores

Creates a new store.

Request:

```json
{
  "store_name": "Kalumus Supermarket",
  "category": "grocery",
  "address": "Yaba Lagos",
  "latitude": 6.509,
  "longitude": 3.371
}
```

---

## GET /api/stores

Returns a list of stores.

Example:

```
GET /api/stores
```

Response:

```json
[
  {
    "id": 1,
    "store_name": "Kalumus Supermarket",
    "verified": true
  }
]
```

---

## GET /api/stores/:id

Returns details about a specific store.

Example:

```
GET /api/stores/1
```

Response:

```json
{
  "id": 1,
  "store_name": "Kalumus Supermarket",
  "address": "Yaba Lagos",
  "verified": true
}
```

---

# Product Endpoints

These endpoints manage store products.

## POST /api/products

Adds a product to a store.

Request:

```json
{
  "store_id": 1,
  "product_name": "Fanta",
  "description": "Soft drink"
}
```

---

## GET /api/products/:store_id

Returns all products for a store.

Example:

```
GET /api/products/1
```

Response:

```json
[
  {
    "id": 1,
    "product_name": "Fanta"
  }
]
```

---

# Product Variant Endpoints

## POST /api/variants

Adds a variant to a product.

Request:

```json
{
  "product_id": 1,
  "variant_name": "500ml",
  "price": 350,
  "stock_quantity": 20
}
```

---

# Search Endpoint

This is the **most important endpoint** in the system.

## GET /api/search

Searches for stores selling a product.

Example request:

```
GET /api/search?product=Fanta
```

Example response:

```json
[
  {
    "store_id": 1,
    "store_name": "Kalumus Supermarket",
    "distance": 2.3
  },
  {
    "store_id": 2,
    "store_name": "Buni Store",
    "distance": 3.1
  }
]
```

Purpose:

Returns stores that sell the searched product.

---

# Saved Stores Endpoints

## POST /api/saved-stores

Saves a store for a user.

Request:

```json
{
  "user_id": 1,
  "store_id": 2
}
```

---

## DELETE /api/saved-stores/:id

Removes a saved store.

Example:

```
DELETE /api/saved-stores/3
```

---

# Example Search Flow

User searches:

```
Fanta
```

Process:

1. Frontend sends request:

```
GET /api/search?product=Fanta
```

2. Backend checks database for matching products.

3. Backend finds stores selling those products.

4. Backend returns matching stores.

5. Frontend displays them on the map and results list.

---

# MVP Endpoints Summary

The first version of the app only needs a small set of endpoints:

Authentication

```
POST /api/signup
POST /api/login
```

Stores

```
POST /api/stores
GET /api/stores
GET /api/stores/:id
```

Products

```
POST /api/products
GET /api/products/:store_id
```

Search

```
GET /api/search
```

Saved Stores

```
POST /api/saved-stores
DELETE /api/saved-stores/:id
```

These endpoints are enough to support the **first working MVP** of the platform.