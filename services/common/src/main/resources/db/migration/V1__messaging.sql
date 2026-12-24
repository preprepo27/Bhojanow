-- Messages waiting to be sent. Written in the same transaction as the business change.
CREATE TABLE outbox_messages (
  id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type text NOT NULL,
  body text NOT NULL
);

-- Messages already handled, so a repeat does nothing.
CREATE TABLE processed_messages (
  message_id   uuid PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);
