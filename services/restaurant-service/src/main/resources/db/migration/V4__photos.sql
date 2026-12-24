-- Kept in the database so one backup holds everything. Object storage such as S3 is the next
-- step if there are ever thousands of photos.
CREATE TABLE photos (
  id            uuid PRIMARY KEY,
  restaurant_id uuid  NOT NULL REFERENCES restaurants (id),
  bytes         bytea NOT NULL,
  credit        text  NOT NULL
);
CREATE INDEX photos_restaurant ON photos (restaurant_id);

ALTER TABLE restaurants ADD COLUMN photo_id uuid REFERENCES photos (id) ON DELETE SET NULL;
ALTER TABLE menu_items  ADD COLUMN photo_id uuid REFERENCES photos (id) ON DELETE SET NULL;
