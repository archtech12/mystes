import { describe, expect, it } from "vitest";
import type { Order } from "./api";
import {
  buildReceiptMessage,
  buildWhatsAppUrl,
  normalizeWhatsAppNumber,
} from "./whatsapp";

const order: Order = {
  id: 1,
  receipt_number: "REC-202612041200-ABC123",
  status: "COMPLETED",
  subtotal: "2000.00",
  discount: "200.00",
  additional_charges_total: "0.00",
  total_amount: "1800.00",
  payment_method: "CASH",
  amount_paid: "1800.00",
  change_given: "0.00",
  balance_due: "0.00",
  payment_status: "PAID",
  customer_id: 7,
  customer_name: "Alhaji Musa",
  created_at: "2026-12-04T12:00:00Z",
  items: [
    {
      id: 1,
      product_id: 10,
      product_name: "Golden Penny Semovita 2kg",
      product_sku: "SEM-2KG",
      quantity: 2,
      unit_price: "1000.00",
      line_total: "2000.00",
      transaction_unit_code: "PCS",
      transaction_quantity: "2",
    },
  ],
  charges: [],
};

describe("normalizeWhatsAppNumber", () => {
  it("converts Nigerian local numbers to international format", () => {
    expect(normalizeWhatsAppNumber("0803 000 0000")).toBe("2348030000000");
  });

  it("accepts numbers that already include the country code", () => {
    expect(normalizeWhatsAppNumber("+234 803 000 0000")).toBe("2348030000000");
    expect(normalizeWhatsAppNumber("2348030000000")).toBe("2348030000000");
  });

  it("adds the default country code to a bare local number", () => {
    expect(normalizeWhatsAppNumber("803 000 0000")).toBe("2348030000000");
  });

  it("rejects empty and unusable values", () => {
    expect(normalizeWhatsAppNumber("")).toBeNull();
    expect(normalizeWhatsAppNumber("123")).toBeNull();
    expect(normalizeWhatsAppNumber(null)).toBeNull();
  });
});

describe("buildReceiptMessage", () => {
  it("includes the receipt, items, discount and total", () => {
    const message = buildReceiptMessage(order, {
      shopName: "STES SmartTrade",
      customerPhone: "08030000000",
      cashierName: "Amina",
      footerNote: "Thank you!",
    });

    expect(message).toContain("REC-202612041200-ABC123");
    expect(message).toContain("Alhaji Musa");
    expect(message).toContain("Golden Penny Semovita 2kg");
    expect(message).toContain("Discount: -₦200.00");
    expect(message).toContain("*TOTAL: ₦1,800.00*");
    expect(message).toContain("Thank you!");
  });
});

describe("buildWhatsAppUrl", () => {
  it("builds a direct wa.me link with encoded text", () => {
    const url = buildWhatsAppUrl("0803 000 0000", "Hello world & welcome");
    expect(url.startsWith("https://wa.me/2348030000000?text=")).toBe(true);
    expect(url).toContain("Hello%20world%20%26%20welcome");
  });

  it("falls back to the contact picker without a phone number", () => {
    expect(buildWhatsAppUrl(null, "Hi")).toBe("https://wa.me/?text=Hi");
  });
});
