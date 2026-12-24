-- Counts wrong passwords per email, including emails that have no account.
CREATE TABLE login_failures (
  email    text PRIMARY KEY,
  failures int NOT NULL,
  last_at  timestamptz NOT NULL
);
