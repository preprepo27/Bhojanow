# Architecture

```mermaid
flowchart LR
  UI[Angular app] --> GW[API gateway]
  GW --> US[User]
  GW --> RS[Restaurant]
  GW --> OS[Order]
  GW --> PS[Payment]
  GW --> DS[Delivery]
  GW --> NS[Notification]
  OS <--> MQ{{RabbitMQ}}
  RS <--> MQ
  PS <--> MQ
  DS <--> MQ
  MQ --> NS
  RS --> RD[(Redis)]
  GW --> RD
```

Every service except the gateway has its own PostgreSQL database and login.

## Decisions

| Decision | Reason | What we give up |
|---|---|---|
| One database per service | A service can change its tables without breaking others | No joins across services |
| REST for reads, RabbitMQ for the order flow | Orders survive a service being down | Status is updated a moment later |
| Order service orchestrates the saga | The whole flow is visible in one place | Order service knows about the others |
| Transactional outbox for every message | A saved change can't lose its message | Extra table and a publisher job |
| At-least-once delivery, idempotent consumers | Simple and reliable | Every consumer must detect duplicates |
| `JdbcClient` with plain SQL instead of JPA | Locks and conditional updates are visible in the code | More SQL to write; no automatic change tracking |
| Every service declares every queue | A message is never dropped because its receiver hasn't started yet | Routes are defined in one shared class |
| RabbitMQ before Kafka | Routing, retries and dead-lettering fit commands well | No long-term replay of events |
| One repository | Easy to run and review for a team of four | CI must build only what changed |

## Data owned by each service

| Service | Main tables |
|---|---|
| User | users, refresh_tokens |
| Restaurant | restaurants, menu_items, restaurant_orders, restaurant_order_lines, reviews, favourites |
| Order | orders, order_items, order_status_history, offers, offer_uses, order_ratings |
| Payment | payments, ledger_entries |
| Delivery | deliveries |
| Notification | notifications, dead_letters |

Every database also has `outbox_messages` and `processed_messages`, created by the `common` module. That module holds technical plumbing only, never business rules.

Order items store the name and price at the time of ordering, so a later menu change never alters an old order.

## Security

- Login returns a short-lived access token and a refresh token.
- Each service checks the token, the role and who owns the record. The gateway only routes and limits request rates.
- Only the User service holds the signing key. The others fetch the public key from it.
- The browser keeps tokens in localStorage. That is simple, but a script injected into the page could read them. An HttpOnly cookie for the refresh token would be safer before a public launch.
- Secrets come from the environment locally and from Secret Manager on Google Cloud.
