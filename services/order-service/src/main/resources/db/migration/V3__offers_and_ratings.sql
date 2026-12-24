ALTER TABLE orders
  ADD COLUMN discount_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN offer_code     text,
  ADD COLUMN eta_minutes    int NOT NULL DEFAULT 35;

ALTER TABLE order_items ADD COLUMN item_id uuid; -- empty for orders placed before this version

CREATE TABLE offers (
  code               text PRIMARY KEY,
  percent            int    NOT NULL CHECK (percent BETWEEN 1 AND 100),
  max_discount_paise bigint NOT NULL CHECK (max_discount_paise > 0),
  min_items_paise    bigint NOT NULL CHECK (min_items_paise >= 0),
  first_order_only   boolean NOT NULL,
  active             boolean NOT NULL DEFAULT true
);

-- The key allows one use per customer, even if two orders are placed at the same moment.
CREATE TABLE offer_uses (
  code        text NOT NULL REFERENCES offers (code),
  customer_id uuid NOT NULL,
  order_id    uuid NOT NULL UNIQUE REFERENCES orders (id),
  PRIMARY KEY (code, customer_id)
);

CREATE TABLE order_ratings (
  order_id   uuid PRIMARY KEY REFERENCES orders (id),
  stars      int  NOT NULL CHECK (stars BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
