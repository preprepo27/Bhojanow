CREATE TABLE orders (
  id                 uuid PRIMARY KEY,
  customer_id        uuid NOT NULL,
  restaurant_id      uuid NOT NULL,
  restaurant_name    text NOT NULL,
  status             text NOT NULL,
  refund_status      text NOT NULL DEFAULT 'NONE' CHECK (refund_status IN ('NONE', 'PENDING', 'DONE')),
  payment_method     text NOT NULL,
  address            text NOT NULL,
  items_paise        bigint NOT NULL,
  delivery_fee_paise bigint NOT NULL,
  total_paise        bigint NOT NULL,
  partner_name       text,
  cancel_reason      text,
  needs_attention    boolean NOT NULL DEFAULT false,
  idempotency_key    text NOT NULL,
  request_hash       text NOT NULL,
  deadline_at        timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, idempotency_key)
);
CREATE INDEX orders_customer ON orders (customer_id, created_at DESC);
CREATE INDEX orders_deadline ON orders (deadline_at) WHERE deadline_at IS NOT NULL;

-- Name and price are copied, so a later menu change never alters an old order.
CREATE TABLE order_items (
  order_id    uuid NOT NULL REFERENCES orders (id),
  line        int NOT NULL,
  name        text NOT NULL,
  price_paise bigint NOT NULL,
  quantity    int NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (order_id, line)
);

CREATE TABLE order_status_history (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders (id),
  status   text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_history_order ON order_status_history (order_id);
