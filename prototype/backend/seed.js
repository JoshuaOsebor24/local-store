require("dotenv").config();

const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  max: 5,
});

async function seed() {
  const client = await pool.connect();

  try {
    console.log("🌱 Starting seed...");

    await client.query("BEGIN");

    // Drop old tables in correct order
    await client.query(`
      DROP TABLE IF EXISTS saved_stores CASCADE;
      DROP TABLE IF EXISTS product_variants CASCADE;
      DROP TABLE IF EXISTS products CASCADE;
      DROP TABLE IF EXISTS stores CASCADE;
      DROP TABLE IF EXISTS users CASCADE;
    `);

    // Recreate tables
    await client.query(`
      CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        phone_number TEXT,
        is_admin BOOLEAN NOT NULL DEFAULT false,
        premium_status BOOLEAN NOT NULL DEFAULT false,
        roles TEXT[] NOT NULL DEFAULT ARRAY['user']::TEXT[],
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE stores (
        id SERIAL PRIMARY KEY,
        owner_id INT REFERENCES users(id) ON DELETE SET NULL,
        store_name TEXT NOT NULL,
        category TEXT,
        address TEXT,
        state TEXT,
        country TEXT,
        latitude NUMERIC,
        longitude NUMERIC,
        phone_number TEXT,
        verified BOOLEAN NOT NULL DEFAULT false,
        subscription_tier INT NOT NULL DEFAULT 1,
        image_url TEXT,
        header_images JSONB NOT NULL DEFAULT '[]'::jsonb,
        description TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE UNIQUE INDEX users_email_lower_unique_idx ON users (LOWER(email));
      CREATE UNIQUE INDEX stores_owner_unique_idx
      ON stores (owner_id)
      WHERE owner_id IS NOT NULL;
    `);

    await client.query(`
      CREATE TABLE products (
        id SERIAL PRIMARY KEY,
        store_id INT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
        product_name TEXT NOT NULL,
        description TEXT,
        image_url TEXT,
        tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE product_variants (
        id SERIAL PRIMARY KEY,
        product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        variant_name TEXT,
        price NUMERIC(10,2) NOT NULL,
        stock_quantity INT NOT NULL DEFAULT 0,
        in_stock BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE saved_stores (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        store_id INT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, store_id)
      );
    `);

    // Insert stores
    await client.query(`
      INSERT INTO stores
        (id, store_name, category, address, state, country, latitude, longitude, phone_number, verified, subscription_tier, image_url, description)
      VALUES
        (
          1,
          'Green Valley Market',
          'Grocery',
          '12 Oak St',
          'Lagos',
          'Nigeria',
          6.530597,
          3.378587,
          '555-101-0001',
          true,
          1,
          'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
          'Everyday essentials, pantry staples, and fresh produce in one quick neighborhood stop.'
        ),
        (
          2,
          'Sunrise Bakery',
          'Bakery',
          '9 Morning Dr',
          'Lagos',
          'Nigeria',
          6.533494,
          3.384303,
          '555-101-0010',
          true,
          1,
          'https://images.unsplash.com/photo-1517433670267-08bbd4be890f?auto=format&fit=crop&w=1200&q=80',
          'Fresh loaves, pastries, and warm snacks prepared throughout the day.'
        ),
        (
          3,
          'FreshMart Express',
          'Grocery',
          '21 Palm Ave',
          'Lagos',
          'Nigeria',
          6.527200,
          3.376900,
          '555-101-0011',
          true,
          1,
          'https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1200&q=80',
          'Fast grocery pickup with fresh fruit, chilled drinks, and dinner basics.'
        ),
        (
          4,
          'Home Comforts',
          'Home',
          '4 Queen St',
          'Lagos',
          'Nigeria',
          6.521300,
          3.381400,
          '555-101-0012',
          false,
          1,
          'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80',
          'Homeware picks and soft furnishings for everyday comfort.'
        );
    `);

    // Insert products
    await client.query(`
      INSERT INTO products
        (id, store_id, product_name, description, image_url)
      VALUES
        (
          1,
          1,
          'Dark Chocolate',
          '70% cacao bar',
          'https://images.unsplash.com/photo-1621939514649-280e2ee25f60?auto=format&fit=crop&w=800&q=80'
        ),
        (
          2,
          2,
          'Chocolate Chip Cookie',
          'Large, chewy',
          'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=80'
        ),
        (
          3,
          1,
          'Fresh Salmon',
          'Atlantic salmon fillet',
          'https://images.unsplash.com/photo-1510130387422-82bed34b37e9?auto=format&fit=crop&w=800&q=80'
        ),
        (
          4,
          1,
          'Organic Apples',
          'Crisp and sweet apples',
          'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80'
        ),
        (
          5,
          1,
          'Free-Range Eggs',
          'Farm fresh eggs',
          'https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=800&q=80'
        ),
        (
          6,
          4,
          'Throw Pillow',
          'Soft decorative pillow',
          'https://images.unsplash.com/photo-1586105251261-72a756497a11?auto=format&fit=crop&w=800&q=80'
        );
    `);

    // Insert variants
    await client.query(`
      INSERT INTO product_variants
        (product_id, variant_name, price, stock_quantity, in_stock)
      VALUES
        (1, '70% cacao', 3.49, 110, true),
        (1, '85% cacao', 3.79, 90, true),

        (2, 'Single', 2.49, 180, true),
        (2, '6-Pack', 12.99, 110, true),

        (3, '250g', 11.99, 55, true),
        (3, '500g', 21.99, 30, true),

        (4, 'Standard', 3.99, 120, true),
        (4, 'Family Pack', 6.99, 80, true),

        (5, 'Standard', 4.49, 90, true),
        (5, 'Jumbo 18-pack', 6.99, 60, true),

        (6, 'Blue', 14.99, 20, true),
        (6, 'Cream', 14.99, 12, true);
    `);

    // Reset sequences
    await client.query(`
      SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 1), true);
      SELECT setval('stores_id_seq', COALESCE((SELECT MAX(id) FROM stores), 1), true);
      SELECT setval('products_id_seq', COALESCE((SELECT MAX(id) FROM products), 1), true);
      SELECT setval('product_variants_id_seq', COALESCE((SELECT MAX(id) FROM product_variants), 1), true);
      SELECT setval('saved_stores_id_seq', COALESCE((SELECT MAX(id) FROM saved_stores), 1), true);
    `);

    await client.query("COMMIT");

    console.log("✅ Database seeded successfully!");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("❌ Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
