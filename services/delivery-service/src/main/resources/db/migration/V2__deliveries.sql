CREATE TABLE deliveries (
  order_id        uuid PRIMARY KEY,
  restaurant_name text NOT NULL,
  address         text NOT NULL,
  fee_paise       bigint NOT NULL,
  status          text NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'CANCELLED')),
  food_ready      boolean NOT NULL DEFAULT false,
  partner_id      uuid,
  alerted         boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  delivered_at    timestamptz
);
CREATE INDEX deliveries_open ON deliveries (created_at) WHERE status = 'OPEN';

-- The database itself guarantees that a partner carries one order at a time.
CREATE UNIQUE INDEX deliveries_one_active ON deliveries (partner_id) WHERE status IN ('ASSIGNED', 'PICKED_UP');
