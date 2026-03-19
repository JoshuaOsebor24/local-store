// Store routes
// - Create, fetch, and update stores
// - Write operations are rate-limited to prevent spam
const express = require("express");
const pool = require("../config/db");
const rateLimit = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Rate limiter specifically for store write operations
const storeWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: {
    message: "Too many store update requests, please try again later.",
  },
});

// Create a new store
// - Protected endpoint: authenticated user becomes the `owner_id`
// - Uses `storeWriteLimiter` to limit repeated create/update requests
router.post("/", storeWriteLimiter, authMiddleware, async (req, res) => {
  try {
    const ownerId = req.user.id;

    const {
      store_name,
      category,
      address,
      latitude,
      longitude,
      phone_number,
      image_url,
    } = req.body;

    if (!store_name || !category) {
      return res.status(400).json({
        message: "store_name and category are required",
      });
    }

    const newStore = await pool.query(
      `INSERT INTO stores
       (owner_id, store_name, category, address, latitude, longitude, phone_number, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        ownerId,
        store_name,
        category,
        address || null,
        latitude || null,
        longitude || null,
        phone_number || null,
        image_url || null,
      ]
    );

    res.status(201).json({
      message: "Store created successfully",
      store: newStore.rows[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Get stores owned by the authenticated user
router.get("/owner/me", authMiddleware, async (req, res) => {
  try {
    const ownerId = req.user.id;

    const storeResult = await pool.query(
      "SELECT * FROM stores WHERE owner_id = $1 ORDER BY created_at DESC",
      [ownerId]
    );

    if (storeResult.rows.length === 0) {
      return res.status(404).json({
        message: "No stores found for this owner",
      });
    }

    res.json({
      message: "Owner stores fetched successfully",
      stores: storeResult.rows,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});


// Get all public stores for map display
router.get("/", async (req, res) => {
  try {
    console.debug("stores/ list");
    const storesResult = await pool.query(
      `
      SELECT
        id,
        store_name,
        category,
        address,
        latitude,
        longitude,
        phone_number,
        verified,
        subscription_tier,
        image_url
      FROM stores
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL
      ORDER BY store_name
      `
    );

    res.json({
      message: "Stores fetched successfully",
      stores: storesResult.rows,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});
// Get full store data (store + its products + variants)
// - Single query with JSON aggregation to minimize JS work and round‑trips
router.get("/:id/full", async (req, res, next) => {
  const storeId = Number.parseInt(req.params.id, 10);

  if (Number.isNaN(storeId)) {
    console.warn("stores/:id/full invalid id", { idParam: req.params.id });
    return res.status(400).json({ message: "Invalid store id" });
  }

  try {
    console.debug("stores/:id/full params", { storeId });
    const { rows } = await pool.query(
      `
      WITH product_data AS (
        SELECT
          p.store_id,
          p.id AS product_id,
          p.product_name,
          p.description,
          p.image_url,
          COALESCE(
            json_agg(
              jsonb_build_object(
                'variant_id', pv.id,
                'variant_name', COALESCE(pv.variant_name, 'Standard'),
                'price', COALESCE(pv.price, 0),
                'stock_quantity', COALESCE(pv.stock_quantity, 0),
                'in_stock', COALESCE(pv.in_stock, false)
              )
              ORDER BY pv.id
            ) FILTER (WHERE pv.id IS NOT NULL),
            '[]'::json
          ) AS variants
        FROM products p
        LEFT JOIN product_variants pv ON pv.product_id = p.id
        WHERE p.store_id = $1
        GROUP BY p.id
      )
      SELECT
        jsonb_build_object(
          'id', s.id,
          'store_name', s.store_name,
          'category', s.category,
          'address', s.address,
          'latitude', s.latitude,
          'longitude', s.longitude,
          'phone_number', s.phone_number,
          'verified', s.verified,
          'subscription_tier', s.subscription_tier,
          'image_url', s.image_url
        ) AS store,
        COALESCE(
          json_agg(
            jsonb_build_object(
              'product_id', pd.product_id,
              'product_name', pd.product_name,
              'description', pd.description,
              'image_url', pd.image_url,
              'variants', pd.variants
            )
            ORDER BY pd.product_id DESC
          ) FILTER (WHERE pd.product_id IS NOT NULL),
          '[]'::json
        ) AS products
      FROM stores s
      LEFT JOIN product_data pd ON pd.store_id = s.id
      WHERE s.id = $1
      GROUP BY s.id;
      `,
      [storeId]
    );

    if (rows.length === 0) {
      console.debug("stores/:id/full not found", { storeId });
      return res.status(404).json({ message: "Store not found" });
    }

    // Normalize NUMERIC fields (returned as strings) to numbers for the frontend
    const normalizeNumbers = (val) =>
      typeof val === "string" && val.trim() !== "" ? Number(val) : val;

    const products = rows[0].products.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => ({
        ...variant,
        price: normalizeNumbers(variant.price),
        stock_quantity: normalizeNumbers(variant.stock_quantity),
      })),
    }));

    res.json({
      message: "Store full data fetched successfully",
      store: rows[0].store,
      products,
    });
  } catch (error) {
    console.error("stores/:id/full error", {
      storeId,
      error: error?.message || error,
    });
    return next(error);
  }
});

// Get a single store by id (public)
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    console.debug("stores/:id params", { id });

    const storeResult = await pool.query(
      "SELECT * FROM stores WHERE id = $1",
      [id]
    );

    if (storeResult.rows.length === 0) {
      console.debug("stores/:id not found", { id });
      return res.status(404).json({
        message: "Store not found",
      });
    }

    res.json({
      message: "Store fetched successfully",
      store: storeResult.rows[0],
    });
  } catch (error) {
    console.error("stores/:id error", { id: req.params.id, error: error?.message || error });
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Update a store (only owner can update)
// - Protected and rate-limited
router.put("/:id", storeWriteLimiter, authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const ownerId = req.user.id;

    const {
      store_name,
      category,
      address,
      latitude,
      longitude,
      phone_number,
      image_url,
    } = req.body;

    const storeResult = await pool.query(
      "SELECT * FROM stores WHERE id = $1",
      [id]
    );

    if (storeResult.rows.length === 0) {
      return res.status(404).json({
        message: "Store not found",
      });
    }

    const store = storeResult.rows[0];

    // Authorization: only the owner may perform updates
    if (store.owner_id !== ownerId) {
      return res.status(403).json({
        message: "You are not allowed to update this store",
      });
    }

    const updatedStore = await pool.query(
      `UPDATE stores
       SET store_name = $1,
           category = $2,
           address = $3,
           latitude = $4,
           longitude = $5,
           phone_number = $6,
           image_url = $7
       WHERE id = $8
       RETURNING *`,
      [
        store_name || store.store_name,
        category || store.category,
        address || store.address,
        latitude || store.latitude,
        longitude || store.longitude,
        phone_number || store.phone_number,
        image_url !== undefined ? image_url : store.image_url,
        id,
      ]
    );

    res.json({
      message: "Store updated successfully",
      store: updatedStore.rows[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

module.exports = router;
