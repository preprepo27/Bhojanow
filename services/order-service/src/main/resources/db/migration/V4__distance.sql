-- Both ends are copied, so moving a restaurant's pin never changes an old order.
-- Orders placed before this version have no positions.
ALTER TABLE orders
  ADD COLUMN pickup_lat double precision,
  ADD COLUMN pickup_lng double precision,
  ADD COLUMN drop_lat   double precision,
  ADD COLUMN drop_lng   double precision;
