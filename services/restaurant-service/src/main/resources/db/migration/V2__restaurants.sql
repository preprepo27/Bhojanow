CREATE TABLE restaurants (
  id         uuid PRIMARY KEY,
  owner_id   uuid NOT NULL UNIQUE,
  name       text NOT NULL,
  cuisine    text NOT NULL,
  area       text NOT NULL,
  open       boolean NOT NULL DEFAULT false,
  approved   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE menu_items (
  id            uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES restaurants (id),
  name          text NOT NULL,
  description   text NOT NULL DEFAULT '',
  price_paise   bigint NOT NULL CHECK (price_paise > 0),
  veg           boolean NOT NULL,
  available     boolean NOT NULL DEFAULT true
);
CREATE INDEX menu_items_restaurant ON menu_items (restaurant_id);

-- The kitchen's own copy of an order.
CREATE TABLE restaurant_orders (
  order_id      uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES restaurants (id),
  status        text NOT NULL CHECK (status IN ('NEW', 'ACCEPTED', 'REJECTED', 'READY', 'CANCELLED')),
  items         text NOT NULL,
  total_paise   bigint NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX restaurant_orders_recent ON restaurant_orders (restaurant_id, created_at DESC);
