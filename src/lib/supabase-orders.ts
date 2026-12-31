import { supabase } from "@/lib/supabase";
import type { CartItem } from "@/lib/cart";

export type OrderStatus = "pending" | "processing" | "shipped" | "delivered" | "cancelled";

export type OrderPayload = {
  orderNumber: string;
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  shippingMethod?: string;
  additionalNotes?: string;
  items: CartItem[];
  total: number;
};

export type OrderRecord = OrderPayload & {
  id: string;
  status: OrderStatus;
  createdAt: string;
};

type OrderRow = {
  id: string;
  order_number: string;
  full_name: string;
  email: string;
  phone: string;
  address_line_1: string;
  address_line_2: string | null;
  city: string;
  shipping_method: string | null;
  additional_notes: string | null;
  items: CartItem[];
  total: number;
  status: OrderStatus;
  created_at: string;
};

function mapOrderRow(row: OrderRow): OrderRecord {
  return {
    id: row.id,
    orderNumber: row.order_number,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    addressLine1: row.address_line_1,
    addressLine2: row.address_line_2 ?? "",
    city: row.city,
    shippingMethod: row.shipping_method ?? "Standard Shipping",
    additionalNotes: row.additional_notes ?? "",
    items: row.items,
    total: Number(row.total),
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function createNextOrderNumber() {
  const { data, error } = await supabase.rpc("next_order_number");

  if (!error && typeof data === "string" && data.length > 0) {
    return data;
  }

  throw new Error(
    error?.message ??
      "Unable to generate order number. Run supabase/fix-order-number.sql in Supabase.",
  );
}

export async function createSupabaseOrder(order: OrderPayload) {
  const { error } = await supabase.from("orders").insert({
    order_number: order.orderNumber,
    full_name: order.fullName,
    email: order.email.trim().toLowerCase(),
    phone: order.phone.trim(),
    address_line_1: order.addressLine1,
    address_line_2: order.addressLine2,
    city: order.city,
    shipping_method: order.shippingMethod ?? "Standard Shipping",
    additional_notes: order.additionalNotes ?? "",
    items: order.items,
    total: order.total,
  });

  if (error) {
    throw error;
  }
}

export async function fetchSupabaseOrders() {
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => mapOrderRow(row as OrderRow));
}
export async function fetchSupabaseOrderByNumber(
  orderNumber: string,
) {
  const normalizedOrderNumber =
    orderNumber.trim();

  if (!normalizedOrderNumber) {
    return null;
  }

  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq(
      "order_number",
      normalizedOrderNumber,
    )
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return mapOrderRow(
    data as OrderRow,
  );
}
export async function fetchSupabaseOrdersByEmail(email: string) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    return [];
  }
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("email", normalizedEmail)
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => mapOrderRow(row as OrderRow));
}

export async function fetchSupabaseOrdersByLookup(
  email: string,
  orderNumber: string,
) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    return [];
  }
  const normalizedOrderNumber = orderNumber.trim();
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("email", normalizedEmail)
    .eq("order_number", normalizedOrderNumber)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => mapOrderRow(row as OrderRow));
}

export type TrackedOrderRecord = {
  orderNumber: string;
  items: CartItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
  shippingMethod: string;
};

type TrackedOrderRow = {
  order_number: string;
  items: CartItem[];
  total: number;
  status: OrderStatus;
  created_at: string;
  shipping_method: string | null;
};

export async function fetchSupabaseOrdersByIdentifier(
  orderNumber: string,
  identifier: string,
) {
  const normalizedOrderNumber = orderNumber.trim();
  const normalizedIdentifier = identifier.trim();

  if (!normalizedOrderNumber || !normalizedIdentifier) {
    return [];
  }

  const { data, error } = await supabase.rpc("track_order", {
    p_order_number: normalizedOrderNumber,
    p_identifier: normalizedIdentifier,
  });

  if (error) {
    throw error;
  }

  return ((data as TrackedOrderRow[] | null) ?? []).map(
    (row): TrackedOrderRecord => ({
      orderNumber: row.order_number,
      items: row.items,
      total: Number(row.total),
      status: row.status,
      createdAt: row.created_at,
      shippingMethod: row.shipping_method ?? "Standard Shipping",
    }),
  );
}

export async function updateSupabaseOrderStatus(
  id: string,
  status: OrderStatus,
) {
  const { error } = await supabase.from("orders").update({ status }).eq("id", id);

  if (error) {
    throw error;
  }
}

export async function updateSupabaseOrder(
  id: string,
  payload: Partial<OrderPayload> & { status?: OrderStatus },
) {
  const updateRow: Record<string, unknown> = {};

  if (payload.fullName !== undefined) updateRow.full_name = payload.fullName;
  if (payload.email !== undefined) updateRow.email = payload.email.trim().toLowerCase();
  if (payload.phone !== undefined) updateRow.phone = payload.phone;
  if (payload.addressLine1 !== undefined) updateRow.address_line_1 = payload.addressLine1;
  if (payload.addressLine2 !== undefined) updateRow.address_line_2 = payload.addressLine2;
  if (payload.city !== undefined) updateRow.city = payload.city;
  if (payload.shippingMethod !== undefined) updateRow.shipping_method = payload.shippingMethod;
  if (payload.additionalNotes !== undefined) updateRow.additional_notes = payload.additionalNotes;
  if (payload.items !== undefined) updateRow.items = payload.items;
  if (payload.total !== undefined) updateRow.total = payload.total;
  if (payload.status !== undefined) updateRow.status = payload.status;

  const { data, error } = await supabase
    .from("orders")
    .update(updateRow)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapOrderRow(data as OrderRow);
}

export async function deleteSupabaseOrder(id: string) {
  const { error } = await supabase.from("orders").delete().eq("id", id);

  if (error) {
    throw error;
  }
}
