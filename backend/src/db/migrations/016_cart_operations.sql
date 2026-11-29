CREATE TABLE cart_operations (
  cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  operation_key uuid NOT NULL,
  intent jsonb NOT NULL,
  PRIMARY KEY (cart_id, operation_key)
);
