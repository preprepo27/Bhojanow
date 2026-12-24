ALTER TABLE restaurants
  ADD COLUMN prep_minutes int NOT NULL DEFAULT 20 CHECK (prep_minutes BETWEEN 5 AND 90),
  ADD COLUMN rating_sum   int NOT NULL DEFAULT 0,
  ADD COLUMN rating_count int NOT NULL DEFAULT 0;

ALTER TABLE menu_items
  ADD COLUMN category text NOT NULL DEFAULT 'Menu',
  ADD COLUMN sold     int  NOT NULL DEFAULT 0;

-- Which dishes an order holds, so a finished order can be counted towards bestsellers.
CREATE TABLE restaurant_order_lines (
  order_id uuid NOT NULL REFERENCES restaurant_orders (order_id),
  item_id  uuid NOT NULL,
  quantity int  NOT NULL
);
CREATE INDEX restaurant_order_lines_order ON restaurant_order_lines (order_id);

-- Copied from the order service, which is the only one that knows who received an order.
CREATE TABLE reviews (
  order_id      uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES restaurants (id),
  stars         int  NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment       text NOT NULL,
  customer_name text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_restaurant ON reviews (restaurant_id, created_at DESC);

CREATE TABLE favourites (
  user_id       uuid NOT NULL,
  restaurant_id uuid NOT NULL REFERENCES restaurants (id),
  PRIMARY KEY (user_id, restaurant_id)
);
