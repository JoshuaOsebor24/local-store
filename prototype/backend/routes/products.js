// Product routes
// - Manage products within a store (create, list, update, delete)
// - Protected endpoints require authentication and ownership checks
const express = require("express");


const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

const ALLOWED_TAGS = [
  "drink",
  "soft drink",
  "juice",
  "water",
  "snack",
  "cereal",
  "dairy",
  "bread",
  "rice",
  "frozen food",
  "fruit",
  "vegetable",
  "electronics",
  "charger",
  "cable",
  "earphones",
  "phone accessory",
  "battery",
  "usb-c",
  "cleaning",
  "detergent",
  "tissue",
  "toiletries",
  "kitchen item",
];

const pool = require("../config/db");

// Add a product to a store
// - Requires authentication
// - Verifies the requester owns the target store before inserting
router.post("/", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { store_id, product_name, description, tags } = req.body;

    if (!store_id || !product_name) {
      return res.status(400).json({
        message: "store_id and product_name are required",
      });
    }

    const finalTags = Array.isArray(tags)
      ? tags.map((tag) => String(tag).trim().toLowerCase())
      : [];

    const invalidTags = finalTags.filter((tag) => !ALLOWED_TAGS.includes(tag));

    if (invalidTags.length > 0) {
      return res.status(400).json({
        message: "Invalid tags selected",
        invalidTags,
      });
    }

    // Ensure target store exists
    const storeResult = await pool.query(
      "SELECT * FROM stores WHERE id = $1",
      [store_id]
    );

    if (storeResult.rows.length === 0) {
      return res.status(404).json({
        message: "Store not found",
      });
    }

    const store = storeResult.rows[0];

    // Authorization: only the store owner can add products
    if (store.owner_id !== userId) {
      return res.status(403).json({
        message: "You are not allowed to add products to this store",
      });
    }

    const newProduct = await pool.query(
      `INSERT INTO products (store_id, product_name, description, tags)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [store_id, product_name, description || null, finalTags]
    );

    res.status(201).json({
      message: "Product added successfully",
      product: newProduct.rows[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Get all products for a store (public)
router.get("/:storeId", async (req, res) => {
  try {
    const { storeId } = req.params;

    const products = await pool.query(
      "SELECT * FROM products WHERE store_id = $1 ORDER BY created_at DESC",
      [storeId]
    );

    res.json({
      message: "Products fetched successfully",
      products: products.rows,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Update a product
// - Requires auth and ownership of the parent store
router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { product_name, description, tags } = req.body;

    const productResult = await pool.query(
      `
      SELECT products.*, stores.owner_id
      FROM products
      JOIN stores ON products.store_id = stores.id
      WHERE products.id = $1
      `,
      [id]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const product = productResult.rows[0];

    const finalTags = Array.isArray(tags)
      ? tags.map((tag) => String(tag).trim().toLowerCase())
      : product.tags || [];

    const invalidTags = finalTags.filter((tag) => !ALLOWED_TAGS.includes(tag));

    if (invalidTags.length > 0) {
      return res.status(400).json({
        message: "Invalid tags selected",
        invalidTags,
      });
    }

    // Authorization: confirm requesting user is the store owner
    if (product.owner_id !== userId) {
      return res.status(403).json({
        message: "You are not allowed to update this product",
      });
    }

    const updatedProduct = await pool.query(
      `
      UPDATE products
      SET product_name = $1,
          description = $2,
          tags = $3
      WHERE id = $4
      RETURNING *
      `,
      [
        product_name || product.product_name,
        description || product.description,
        finalTags,
        id,
      ]
    );

    res.json({
      message: "Product updated successfully",
      product: updatedProduct.rows[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

// Delete a product
// - Requires auth and ownership of the parent store
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const productResult = await pool.query(
      `
      SELECT products.*, stores.owner_id
      FROM products
      JOIN stores ON products.store_id = stores.id
      WHERE products.id = $1
      `,
      [id]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const product = productResult.rows[0];

    // Authorization: confirm requesting user is the store owner
    if (product.owner_id !== userId) {
      return res.status(403).json({
        message: "You are not allowed to delete this product",
      });
    }

    await pool.query("DELETE FROM products WHERE id = $1", [id]);

    res.json({
      message: "Product deleted successfully",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Something went wrong",
    });
  }
});

module.exports = router;