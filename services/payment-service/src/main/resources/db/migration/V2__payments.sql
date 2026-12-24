CREATE TABLE payments (
  order_id     uuid PRIMARY KEY, -- one payment per order, enforced here
  customer_id  uuid NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  method       text NOT NULL,
  status       text NOT NULL CHECK (status IN ('SUCCEEDED', 'FAILED', 'REFUNDED')),
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Double entry: each movement adds rows that sum to zero. Rows are never changed or deleted.
CREATE TABLE ledger_entries (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id     uuid NOT NULL REFERENCES payments (order_id),
  account      text NOT NULL,
  amount_paise bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_order ON ledger_entries (order_id);
