export type Role = 'CUSTOMER' | 'RESTAURANT' | 'PARTNER' | 'ADMIN';
export type OrderStatus = 'CREATED' | 'PAID' | 'ACCEPTED' | 'READY' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED';

export interface User { id: string; name: string; email: string; role: Role; enabled: boolean }
export interface SessionData { accessToken: string; user: User }

export interface Restaurant {
  id: string; name: string; cuisine: string; area: string; open: boolean; approved: boolean;
  prepMinutes: number; etaMinutes: number; rating: number; ratingCount: number; fromPaise: number; pureVeg: boolean;
  photoId: string | null; lat: number | null; lng: number | null;
}
export interface MenuItem {
  id: string; name: string; description: string; category: string; pricePaise: number; veg: boolean;
  available: boolean; sold: number; photoId: string | null;
}
export interface Dish {
  id: string; name: string; pricePaise: number; veg: boolean; sold: number; restaurantId: string; restaurantName: string;
  photoId: string | null;
}
export interface Category { name: string; photoId: string | null }
export interface Review { stars: number; comment: string; customerName: string; createdAt: string }
export interface Offer {
  code: string; percent: number; maxDiscountPaise: number; minItemsPaise: number; firstOrderOnly: boolean; active: boolean;
}
export interface Bill {
  itemsPaise: number; discountPaise: number; deliveryFeePaise: number; totalPaise: number;
  offerCode: string | null; offerProblem: string | null; etaMinutes: number; distanceKm: number | null;
}
export interface Menu { restaurant: Restaurant; items: MenuItem[] }

export interface OrderSummary {
  id: string; restaurantId: string; restaurantName: string; status: OrderStatus; refundStatus: 'NONE' | 'PENDING' | 'DONE';
  itemsPaise: number; discountPaise: number; offerCode: string | null; deliveryFeePaise: number; totalPaise: number;
  address: string; etaMinutes: number; stars: number | null;
  partnerName: string | null; cancelReason: string | null; needsAttention: boolean; createdAt: string;
}
export interface OrderDetail {
  order: OrderSummary;
  items: { name: string; pricePaise: number; quantity: number }[];
  history: { status: OrderStatus; at: string }[];
}
export interface NewOrder {
  restaurantId: string; address: string; place: { lat: number; lng: number }; paymentMethod: string; offerCode: string | null;
  items: { itemId: string; quantity: number }[];
}

export interface Ticket { orderId: string; status: string; items: string; totalPaise: number; createdAt: string }
export interface Delivery {
  orderId: string; restaurantName: string; address: string; feePaise: number; status: string;
  foodReady: boolean; createdAt: string;
  pickupLat: number | null; pickupLng: number | null; dropLat: number | null; dropLng: number | null;
}
export interface Track {
  status: string; pickupLat: number | null; pickupLng: number | null; dropLat: number | null; dropLng: number | null;
  partnerLat: number | null; partnerLng: number | null; locatedAt: string | null;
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
