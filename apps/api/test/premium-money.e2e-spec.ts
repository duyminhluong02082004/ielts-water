import { describe, expect, it } from "vitest";
import { PaymentsService } from "../src/payments/payments.service";
import { sumRows } from "../src/payments/payments.rules";

// PREM-01 — the Premium branches of PaymentsService.applyInTransaction against an in-memory transaction, so CI (which
// has no database) runs them. The real-Postgres counterpart is premium-payments.e2e-spec.ts.

type Status = "PENDING" | "PAID" | "REFUNDED" | "EXPIRED" | "CANCELLED";

function harness(options: { readStatus?: Status; actualStatus?: Status; learnerId?: string | null; grantFails?: boolean; amount?: number; learnerDeleted?: boolean } = {}) {
  const actual = { status: (options.actualStatus ?? options.readStatus ?? "PENDING") as Status, manualRefundDueAt: null as Date | null };
  const order = {
    id: "o1",
    product: "PREMIUM",
    premiumDays: 30,
    learnerId: options.learnerId === undefined ? "u1" : options.learnerId,
    amountVnd: options.amount ?? 10_000,
    commissionBps: 10_000,
    commissionVnd: options.amount ?? 10_000,
    tutorEarningVnd: 0,
    tutorProfileId: null,
    testMode: false,
    provider: "payos",
    providerReference: "ref1",
    booking: null,
  };
  const ledger: { account: string; type: string; amountVnd: number }[] = [];
  const grants: unknown[] = [];
  const events: { unappliedReason?: string }[] = [];
  const calls: string[] = [];
  const matches = (where: { status?: string | { in: string[] } }) => (typeof where.status === "string" ? where.status === actual.status : where.status ? where.status.in.includes(actual.status) : true);
  const tx = {
    // The read the service decides from: possibly stale.
    order: {
      findMany: async () => [{ ...order, status: options.readStatus ?? "PENDING" }],
      findUniqueOrThrow: async () => ({ ...order, status: actual.status }),
      updateMany: async ({ where, data }: { where: { status?: string | { in: string[] } }; data: { status?: Status; manualRefundDueAt?: Date } }) => {
        calls.push("claim");
        if (!matches(where)) return { count: 0 };
        if (data.status) actual.status = data.status;
        if (data.manualRefundDueAt) actual.manualRefundDueAt = data.manualRefundDueAt;
        return { count: 1 };
      },
    },
    paymentEvent: {
      create: async () => {
        events.push({});
        return { id: "e1" };
      },
      update: async ({ data }: { data: { unappliedReason: string } }) => {
        events[events.length - 1].unappliedReason = data.unappliedReason;
      },
    },
    ledgerEntry: { createMany: async ({ data }: { data: typeof ledger }) => void ledger.push(...data) },
    premiumGrant: {
      findFirst: async () => null,
      create: async ({ data }: { data: unknown }) => {
        if (options.grantFails) throw Object.assign(new Error("unique"), { code: "P2002" });
        grants.push(data);
      },
    },
    $queryRaw: async () => {
      calls.push("lock");
      return options.learnerDeleted ? [] : [{ "?column?": 1 }];
    },
  };
  const prisma = {
    $transaction: async (callback: (t: unknown) => unknown) => callback(tx),
    order: { findUnique: async () => ({ amountVnd: order.amountVnd }) },
    user: { findMany: async () => [{ id: "admin1" }] },
  };
  const provider = {
    name: "payos",
    manualRefund: true,
    verifyWebhook: () => ({ eventId: "payos:l:b", reference: "ref1", type: "PAID" as const, amountVnd: options.amount ?? 10_000 }),
  };
  const notified: string[] = [];
  const recipients: string[] = [];
  const notifications = { notify: async (input: { kind: string; userId: string }) => void (notified.push(input.kind), recipients.push(input.userId)) };
  const service = new PaymentsService(prisma as never, notifications as never, {} as never, provider as never);
  const run = (amountVnd?: number) => {
    if (amountVnd !== undefined) provider.verifyWebhook = () => ({ eventId: "payos:l:b", reference: "ref1", type: "PAID" as const, amountVnd });
    return service.handleWebhook({}, JSON.stringify({ any: "body" }));
  };
  return { run, actual, ledger, grants, events, notified, recipients, calls };
}

describe("Premium payments in applyInTransaction (in-memory)", () => {
  it("grants 30 days and writes two ledger rows summing to zero for a PENDING order, and never refunds it", async () => {
    const h = harness();
    expect(await h.run()).toEqual({ status: "applied" });
    expect(h.grants).toHaveLength(1);
    expect(h.grants[0]).toMatchObject({ userId: "u1", orderId: "o1", days: 30 });
    expect(h.actual.status).toBe("PAID");
    expect(h.actual.manualRefundDueAt).toBeNull();
    expect(h.ledger.map((row) => [row.account, row.amountVnd])).toEqual([["LEARNER", -10_000], ["PLATFORM", 10_000]]);
    expect(sumRows(h.ledger)).toBe(0);
    expect(h.notified).toContain("premium.activated");
    expect(h.notified).not.toContain("payment.refunded");
  });

  for (const status of ["EXPIRED", "CANCELLED"] as const) {
    it(`does not grant for an order that was ${status}: refund path, flagged for a manual refund`, async () => {
      const h = harness({ readStatus: status });
      expect(await h.run()).toEqual({ status: "applied" });
      expect(h.grants).toHaveLength(0);
      expect(h.actual.status).toBe("REFUNDED");
      expect(h.actual.manualRefundDueAt).toBeInstanceOf(Date);
      expect(sumRows(h.ledger)).toBe(0);
      expect(h.notified).toContain("payment.refunded");
      expect(h.notified).not.toContain("premium.activated");
    });
  }

  it("does not grant when the order lost its PENDING state between the read and the claim (sweep or newer checkout)", async () => {
    for (const actualStatus of ["EXPIRED", "CANCELLED"] as const) {
      const h = harness({ readStatus: "PENDING", actualStatus });
      expect(await h.run()).toEqual({ status: "applied" });
      expect(h.grants).toHaveLength(0);
      expect(h.actual.status).toBe("REFUNDED");
      expect(h.actual.manualRefundDueAt).toBeInstanceOf(Date);
      expect(sumRows(h.ledger)).toBe(0);
    }
  });

  it("locks the User row before the first order claim (lock order User, then Order), for a grant and for a late payment", async () => {
    for (const readStatus of ["PENDING", "EXPIRED"] as const) {
      const h = harness({ readStatus });
      await h.run();
      expect(h.calls[0]).toBe("lock");
      expect(h.calls.indexOf("lock")).toBeLessThan(h.calls.indexOf("claim"));
    }
  });

  it("neither locks nor claims for a wrong amount or a missing learner", async () => {
    const wrong = harness();
    await wrong.run(9_999);
    expect(wrong.calls).toEqual([]);
    const gone = harness({ learnerId: null });
    await gone.run();
    expect(gone.calls).toEqual([]);
  });

  it("keeps a second payment for an already PAID order for an admin, with no second grant or ledger row", async () => {
    const h = harness({ readStatus: "PAID" });
    expect(await h.run()).toEqual({ status: "ignored" });
    expect(h.events[0].unappliedReason).toBe("ALREADY_SETTLED");
    expect(h.grants).toHaveLength(0);
    expect(h.ledger).toHaveLength(0);
  });

  it("keeps the money for an admin when the learner no longer exists, and claims nothing", async () => {
    const h = harness({ learnerId: null });
    expect(await h.run()).toEqual({ status: "ignored" });
    expect(h.events[0].unappliedReason).toBe("NO_LEARNER");
    expect(h.notified).toEqual(["payment.unapplied"]);
    expect(h.recipients).toEqual(["admin1"]);
    expect(h.actual.status).toBe("PENDING");
    expect(h.grants).toHaveLength(0);
    expect(h.ledger).toHaveLength(0);
  });

  it("keeps the money for an admin when the learner is deleted after the order was read (the lock finds no row), without a grant or a failure", async () => {
    const h = harness({ learnerDeleted: true });
    expect(await h.run()).toEqual({ status: "ignored" });
    expect(h.events[0].unappliedReason).toBe("NO_LEARNER");
    expect(h.calls).toEqual(["lock"]);
    // The learner is gone: the admins are told, but no notification is attempted to the deleted user.
    expect(h.notified).toEqual(["payment.unapplied"]);
    expect(h.recipients).toEqual(["admin1"]);
    expect(h.actual.status).toBe("PENDING");
    expect(h.grants).toHaveLength(0);
    expect(h.ledger).toHaveLength(0);
  });

  it("does not grant for a wrong amount", async () => {
    const h = harness();
    expect(await h.run(9_999)).toEqual({ status: "ignored" });
    expect(h.events[0].unappliedReason).toBe("AMOUNT_MISMATCH");
    expect(h.actual.status).toBe("PENDING");
    expect(h.grants).toHaveLength(0);
  });

  it("answers duplicate (and the transaction is abandoned) when the grant hits the unique order", async () => {
    const h = harness({ grantFails: true });
    expect(await h.run()).toEqual({ status: "duplicate" });
    expect(h.notified).toEqual([]);
  });
});
