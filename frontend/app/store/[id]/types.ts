export type StoreData = {
  id: number;
  store_name: string;
  category: string | null;
  address: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  phone_number: string | null;
  verified: boolean;
  subscription_tier: number | null;
  image_url: string | null;
  header_images?: Array<string | null> | null;
  rating?: number | null;
  review_count?: number | null;
  delivery_fee?: number | string | null;
  minimum_order?: number | string | null;
  delivery_time?: number | null;
  is_open?: boolean | null;
};

export type VariantRow = {
  variant_id: number | null;
  variant_name: string | null;
  price: number | string | null;
  stock_quantity: number | string | null;
  in_stock: boolean | null;
};

export type ProductWithVariants = {
  product_id: number;
  product_name: string;
  description: string | null;
  image_url: string | null;
  category?: string | null;
  variants: VariantRow[];
};

export type ProductRow = {
  product_id: number;
  product_name: string;
  description: string | null;
  image_url: string | null;
  variant_id: number | null;
  variant_name: string | null;
  price: number | null;
  stock_quantity: number | null;
  in_stock: boolean | null;
  category?: string | null;
};
