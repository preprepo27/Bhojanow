# Order flow and failure cases

## Order states

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> PAID: payment succeeded
  CREATED --> CANCELLED: payment failed or timed out
  PAID --> ACCEPTED: restaurant accepts
  PAID --> CANCELLED: rejected or no answer
  ACCEPTED --> READY: food is ready
  READY --> PICKED_UP: partner collects
  PICKED_UP --> DELIVERED
  DELIVERED --> [*]
  CANCELLED --> [*]
```

`refund_status` is a separate field (`NONE`, `PENDING`, `DONE`), because a cancelled order may still be waiting for its refund.

## Messages

The order service sends commands and the other services answer with events.

| Command | Sent to | Possible answers |
|---|---|---|
| `payment.charge` | Payment | `payment.succeeded`, `payment.failed` |
| `restaurant.confirm` | Restaurant | `restaurant.accepted`, `restaurant.rejected`, later `restaurant.ready` |
| `delivery.assign` | Delivery | `delivery.assigned`, `delivery.unassigned`, later `delivery.picked-up`, `delivery.delivered` |
| `delivery.ready` | Delivery | none |
| `payment.refund` | Payment | `payment.refunded` |
| `restaurant.cancel`, `delivery.cancel` | Restaurant, Delivery | none |

The order service also announces `order.status-changed`, which the notification service turns into messages.

`delivery.assign` is sent when the restaurant accepts, so a partner can travel while the food is cooking.

Every message carries `messageId`, `type`, `orderId`, `occurredAt`, `version` and `payload`.

## Distance

- The order service measures from the restaurant to the customer's pin and sets the delivery fee and time: Rs 30 up to 3 km, then Rs 8 for each further kilometre. Beyond 10 km the order is refused.
- `delivery.assign` carries both positions and the customer's id, so the delivery service can show the map without asking anyone. Messages from before this change have neither, and are still accepted.

## Offers and ratings

- The order service works out every bill. The checkout page asks for a quote and shows that answer, so the total shown is the total charged.
- An offer can be used once per customer. The primary key on `offer_uses` settles two orders placed at the same moment. Cancelling an order gives the offer back.
- Only the order service knows who received an order, so it accepts ratings and announces `order.rated`. The restaurant service keeps its own copy of the review and a running total. That's why a new rating appears a moment later.
- Bestsellers count dishes when the kitchen marks the food ready.

## Failure cases

| What goes wrong | What the system does |
|---|---|
| Customer taps Pay twice | The same idempotency key returns the first order |
| Payment service is down | The command waits in its queue |
| No payment answer in 5 minutes | Order is cancelled |
| Payment succeeds after that cancellation | Refund is sent automatically |
| Restaurant rejects, or no answer in 5 minutes | Order is cancelled and refunded |
| Restaurant accepts after that cancellation | Acceptance is ignored and the restaurant sees "Cancelled" |
| Two partners accept one delivery | A conditional update lets only the first one win |
| No partner found in 15 minutes | Admin is alerted to assign one or cancel with a refund |
| Customer double-taps Place order with an offer | One customer's orders take turns through a PostgreSQL advisory lock, so the second tap gets the first order back |
| Two orders use one offer at the same moment | The second is refused and nothing is saved |
| Same message arrives twice | `processed_messages` makes the second one do nothing |
| Service crashes after saving | The outbox publishes the message after restart |
| A message keeps failing | 3 retries with growing delays, then the dead-letter queue, where an admin can replay it |

## The demo to show in interviews

1. Stop the payment service: `docker compose --env-file .env -f infra/docker-compose.yml stop payment-service`.
2. Place an order in the app. It shows "Waiting for payment".
3. Start it again within 5 minutes, with `start` in place of `stop`.
4. The order moves on by itself, and the customer is charged once.
