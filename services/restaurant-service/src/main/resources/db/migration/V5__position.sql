-- Empty until the owner places the pin.
ALTER TABLE restaurants
  ADD COLUMN lat double precision CHECK (lat BETWEEN -90 AND 90),
  ADD COLUMN lng double precision CHECK (lng BETWEEN -180 AND 180),
  ADD CHECK ((lat IS NULL) = (lng IS NULL));
