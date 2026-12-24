# Bhojanow

A food ordering and delivery platform built with Spring Boot microservices, Angular and RabbitMQ. Payments are simulated; no real money moves.

## Roles

| Role | Main screens |
|---|---|
| Customer | Browse, cart, checkout, live order status, refunds |
| Restaurant | Menu, incoming orders, sales |
| Delivery partner | Available deliveries, current delivery, earnings |
| Admin | Restaurant approval, users, refunds, failed messages |

## Services

| Service | Owns | Port |
|---|---|---|
| api-gateway | Routing, token checks, rate limits | 8080 |
| user-service | Accounts, login, roles | 8081 |
| restaurant-service | Restaurants, menus, search, order acceptance | 8082 |
| order-service | Orders and the order saga | 8083 |
| payment-service | Charges, refunds, ledger | 8084 |
| delivery-service | Partners, assignment, delivery status | 8085 |
| notification-service | Email and in-app messages | 8086 |

## Run everything

You need Docker with about 5 GB of memory free, and Node 20.6 or later for the scripts.

```bash
cp .env.example .env      # then change every password
docker compose --env-file .env -f infra/docker-compose.yml up -d --build --wait
node --env-file=.env scripts/seed.mjs    # demo accounts, restaurants and menus
node --env-file=.env scripts/photos.mjs  # real dish photos, takes a minute or two
```

Open http://localhost:4200. The seed script prints the accounts to log in with. The first build downloads a lot, so it takes several minutes.

| Page | Address |
|---|---|
| App | http://localhost:4200 |
| API gateway | http://localhost:8080 |
| RabbitMQ management | http://localhost:15672 |

Check the whole order flow, including double taps and refunds:

```bash
node --env-file=.env scripts/e2e.mjs
```

## See the live map

1. In one browser window, log in as `customer@demo.local`, set the location to Sholinganallur and order from a restaurant nearby.
2. In a private window, log in as that restaurant and accept the order. In another browser, log in as `partner@demo.local` and take the delivery.
3. As the partner, choose **Demo: simulate the ride**. The customer's order page shows the pin moving. **Share my live location** does the same with a real phone; browsers allow it only on `localhost` or an `https` address.

Restaurants deliver up to 10 km. The demo restaurants and their positions are invented. Map pictures come from OpenStreetMap's shared servers, which are fine for a demo; a busy site needs a paid tile provider or its own.

If port 5432 is already taken by another PostgreSQL, set `POSTGRES_PORT=5433` in `.env`.

## Work on one part

- **A service:** start the containers, stop the one you're changing (`docker compose -f infra/docker-compose.yml --env-file .env stop order-service`), then run it from your IDE. Services reach each other by container name, so add a port to the Compose file for any other service you need to call directly.
- **The front end:** `cd frontend && npm install && npm start`, then open http://localhost:4200 after stopping the `frontend` container. Commit the `package-lock.json` that the first install creates.

## Read first

- [Architecture](docs/architecture.md)
- [Order flow and failure cases](docs/order-flow.md)

## Built so far, and next

Built: the seven services, four dashboards, order saga, outbox, refunds, retries, dead-letter replay, menu cache, rate limits, offers, ratings and reviews, favourites, filters, bestsellers, distance-based fees and times, and live tracking on a map.

Next:

1. Email notifications
2. Integration tests with Testcontainers
3. Metrics, tracing and load tests
4. Google Cloud deployment
5. Upgrade to Spring Boot 4. Version 3.5 was chosen because most companies still run 3.x, but its free support ended in June 2026

## Team rules

- No direct pushes to `main`. Every change is a pull request with one review.
- Branch names: `feature/order-create`, `fix/payment-retry`.
- No passwords, keys or `.env` files in the repository.
- A change to a message or API updates the docs in the same pull request.
