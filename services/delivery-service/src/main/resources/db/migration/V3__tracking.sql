ALTER TABLE deliveries
  ADD COLUMN customer_id uuid,
  ADD COLUMN pickup_lat  double precision,
  ADD COLUMN pickup_lng  double precision,
  ADD COLUMN drop_lat    double precision,
  ADD COLUMN drop_lng    double precision,
  -- Only the latest position is kept, and it is erased when the delivery ends.
  ADD COLUMN partner_lat double precision,
  ADD COLUMN partner_lng double precision,
  ADD COLUMN located_at  timestamptz;
