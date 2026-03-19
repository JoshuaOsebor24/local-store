# App Architecture

## Overview

The platform is a local product discovery system that helps users find nearby stores selling a specific product.

At a high level, the app has five main parts:

1. Frontend
2. Backend
3. Database
4. Maps & Location Services
5. Search System

These parts work together to allow:

- users to search for products
- stores to manage product listings
- the app to return nearby matching stores

---

# 1. Frontend

## Purpose

The frontend is the part of the system users interact with directly.

It is responsible for:

- displaying the interface
- collecting user input
- sending requests to the backend
- showing search results, store pages, and maps

## Main Frontend Areas

### Customer Side

The customer side includes screens such as:

- Home screen
- Search results page
- Store page
- Saved stores page
- User profile/menu

### Store Side

The store side includes screens such as:

- Store login/signup
- Store dashboard
- Add product page
- Edit product page
- Inventory management page

## Recommended Technology

For the first version, the smartest option is:

- **React** or **Next.js** for a web app

Later, the platform can expand into:

- **React Native** for mobile apps

## Frontend Responsibilities

The frontend should:

- accept the product a user searches for
- send the search request to the backend
- display stores returned by the backend
- show product details inside store pages
- allow store owners to add and edit products

---

# 2. Backend

## Purpose

The backend is the main logic layer of the platform.

It is responsible for:

- receiving requests from the frontend
- processing business logic
- communicating with the database
- returning data to the frontend
- handling authentication and permissions

## Recommended Technology

For this project, a good backend choice is:

- **Node.js**
- **Express.js**

This is a strong option because it works well with JavaScript on the frontend.

## Backend Responsibilities

The backend handles:

- user signup and login
- store signup and login
- product creation and updates
- product search
- saved stores
- verification logic
- premium feature checks
- store subscription feature access

## Example Backend Flow

User searches for **Fanta**.

Flow:

1. Frontend sends request to backend
2. Backend checks database for stores selling Fanta
3. Backend filters or sorts results
4. Backend sends matching stores back to frontend

---

# 3. Database

## Purpose

The database stores all the information the app needs.

This includes:

- users
- stores
- products
- product variants
- saved stores
- subscriptions
- analytics data

## Recommended Technology

A good first option is:

- **PostgreSQL**

Other possible options:

- Supabase (PostgreSQL-based)
- MongoDB

For this project, PostgreSQL is a strong choice because the data has clear relationships.

## Main Data Entities

### Users

Stores information about normal users.

Example fields:

- id
- name
- email
- password
- account_type
- premium_status

### Stores

Stores information about businesses.

Example fields:

- id
- store_name
- category
- address
- latitude
- longitude
- phone_number
- verified_status
- subscription_tier

### Products

Stores product information.

Example fields:

- id
- store_id
- product_name
- description
- stock_status

### Product Variants

Stores different versions of a product.

Example:

Fanta may have:

- 500ml
- 1L
- 1.5L

Example fields:

- id
- product_id
- variant_name
- price
- stock_quantity

### Saved Stores

Stores which businesses a user has saved.

Example fields:

- id
- user_id
- store_id

### Search Logs

Stores anonymized search activity for future analytics and demand insights.

Example fields:

- id
- product_name
- location_area
- timestamp

---

# 4. Maps & Location Services

## Purpose

Maps and location services are central to the platform because users need to find nearby stores.

The map system is responsible for:

- showing store locations
- showing the user’s location
- calculating distance
- displaying map pins

## Possible Technology

- Google Maps API
- Mapbox

For the first version, either option is acceptable.

## How It Works

Each store will have location coordinates:

- latitude
- longitude

When a user searches for a product, the backend returns stores that match the product.

The frontend can then show those stores on a map.

## Example

User location:
- latitude: 6.52
- longitude: 3.37

Store location:
- latitude: 6.50
- longitude: 3.39

The system calculates the distance and shows how far the store is from the user.

---

# 5. Search System

## Purpose

The search system is the core engine of the platform.

Its job is to answer the question:

**Which nearby stores have this product?**

## How Search Works

When a user searches for a product:

1. Frontend captures the search input
2. Frontend sends the input to the backend
3. Backend checks the database for matching products
4. Backend finds the stores connected to those products
5. Backend returns the store list
6. Frontend displays those stores in list and map form

## Search Logic

For version 1, search can be simple:

- exact product name match
- basic text matching
- return stores with available matching products

Later improvements may include:

- fuzzy matching
- typo tolerance
- synonyms
- ranking by popularity
- ranking by distance

---

# 6. Authentication & Roles

## Purpose

The platform has two main user types:

- Customers
- Store Owners

The system must know who is using the app and what they are allowed to do.

## Customer Permissions

Customers can:

- search products
- view stores
- save stores
- use premium features if subscribed

## Store Permissions

Store owners can:

- create store profile
- add products
- edit products
- update stock
- access paid store features depending on subscription tier

## Authentication System

The app will need:

- signup
- login
- password protection
- role-based access

Recommended for later implementation:

- JWT authentication
- hashed passwords

---

# 7. Product Flow Example

## Customer Flow

1. User opens app
2. User searches for a product
3. Backend finds matching stores
4. Frontend shows nearby stores
5. User opens store page
6. User checks product variants and details
7. User decides where to go

## Store Flow

1. Store owner signs up
2. Store owner creates store profile
3. Store owner adds products
4. Products become searchable
5. Customers discover the store
6. Store owner updates stock and pricing over time

---

# 8. Recommended MVP Structure

For the first version, the architecture should stay simple.

## MVP Frontend

- Home page
- Search results page
- Store page
- Store dashboard

## MVP Backend

- Auth endpoints
- Store endpoints
- Product endpoints
- Search endpoint

## MVP Database

- users table
- stores table
- products table
- product_variants table
- saved_stores table

## MVP Integrations

- one map provider
- one authentication system
- one database

---

# 9. Example API Endpoints

These are example routes the backend may have.

## Authentication

- POST /signup
- POST /login

## Stores

- GET /stores
- GET /stores/:id
- POST /stores
- PUT /stores/:id

## Products

- GET /products
- POST /products
- PUT /products/:id
- DELETE /products/:id

## Search

- GET /search?product=Fanta

## Saved Stores

- POST /saved-stores
- DELETE /saved-stores/:id

---

# 10. Future Expansion

After the MVP works, the architecture can grow to include:

- chat system
- notifications
- delivery integration
- payment system
- advanced analytics
- automatic comparison tools
- ads dashboard
- market intelligence tools

For now, these should stay out of the first build so development stays focused.

---

# Summary

The platform architecture consists of:

- Frontend for user interaction
- Backend for logic and processing
- Database for storing all data
- Maps for location and store visibility
- Search system for matching products to nearby stores

The MVP should focus on one core outcome:

**A user searches for a product and finds nearby stores that have it.**