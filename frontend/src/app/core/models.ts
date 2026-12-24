export type Role = 'CUSTOMER' | 'RESTAURANT' | 'PARTNER' | 'ADMIN';
export type OrderStatus = 'CREATED' | 'PAID' | 'ACCEPTED' | 'READY' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED';

export interface User { id: string; name: string; email: string; role: Role; enabled: boolean }
export interface SessionData { accessToken: string; refreshToken: string; user: User }

export interface Restaurant { id: string; name: string; cuisine: string; area: string; open: boolean; approved: boolean }
export interface MenuItem { id: string; name: string; description: string; pricePaise: number; veg: boolean; available: boolean }
export interface Menu { restaurant: Restaurant; items: MenuItem[] }

export interface OrderSummary {
  id: string; restaurantId: string; restaurantName: string; status: OrderStatus; refundStatus: 'NONE' | 'PENDING' | 'DONE';
  itemsPaise: number; deliveryFeePaise: number; totalPaise: number; address: string;
  partnerName: string | null; cancelReason: string | null; needsAttention: boolean; createdAt: string;
}
export interface OrderDetail {
  order: OrderSummary;
  items: { name: string; pricePaise: number; quantity: number }[];
  history: { status: OrderStatus; at: string }[];
}
export interface NewOrder {
  restaurantId: string; address: string; paymentMethod: string; items: { itemId: string; quantity: number }[];
}

export interface Ticket { orderId: string; status: string; items: string; totalPaise: number; createdAt: string }
export interface Delivery {
  orderId: string; restaurantName: string; address: string; feePaise: number; status: string;
  foodReady: boolean; createdAt: string;
}
export interface Earnings { todayPaise: number; totalPaise: number; deliveries: number }
export interface Notice { id: number; orderId: string; message: string; seen: boolean; createdAt: string }
export interface DeadLetter { id: number; queue: string; type: string; body: string; receivedAt: string; replayedAt: string | null }
export interface LedgerEntry { id: number; orderId: string; account: string; amountPaise: number; createdAt: string }
export interface LedgerTotals { collectedPaise: number; refundedPaise: number; ledgerSumPaise: number }

export const STATUS_TEXT: Record<OrderStatus, string> = {
  CREATED: 'Waiting for payment',
  PAID: 'Waiting for the restaurant',
  ACCEPTED: 'Being prepared',
  READY: 'Ready for pickup',
  PICKED_UP: 'On the way',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const isActive = (status: OrderStatus) => status !== 'DELIVERED' && status !== 'CANCELLED';
