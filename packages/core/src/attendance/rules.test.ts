import { describe, expect, it } from "vitest";
import { checkGeofence, distanceMeters } from "./geo";
import {
  autoCheckoutFor,
  canCheckInAt,
  canToggleNightShift,
  checkInFlags,
  checkOutFlags,
  DEFAULT_SCHEDULE as S,
  fullShiftMinutes,
  nightPayPaise,
  workDate,
  workedMinutes,
} from "./rules";
import { checkOutInstantInWorkDay, instantInWorkDay, workDateOf } from "./time";

/** An instant from an IST wall-clock time: ist("2026-10-26 09:31"). */
const ist = (s: string) => new Date(`${s.replace(" ", "T")}:00+05:30`);

describe("work day and the 2 am cut-off", () => {
  it("belongs to the same day until 01:59", () => {
    expect(workDateOf(ist("2026-10-26 09:00"), "02:00")).toBe("2026-10-26");
    expect(workDateOf(ist("2026-10-27 01:59"), "02:00")).toBe("2026-10-26");
    expect(workDateOf(ist("2026-10-27 02:00"), "02:00")).toBe("2026-10-27");
  });

  it("places clock times after midnight on the next calendar day", () => {
    expect(instantInWorkDay("2026-10-26", "01:30", "02:00").toISOString()).toBe(ist("2026-10-27 01:30").toISOString());
    expect(instantInWorkDay("2026-10-26", "18:00", "02:00").toISOString()).toBe(ist("2026-10-26 18:00").toISOString());
  });
});

describe("check-in", () => {
  it("opens at 08:00", () => {
    expect(canCheckInAt(ist("2026-10-26 07:59"), S)).toBe(false);
    expect(canCheckInAt(ist("2026-10-26 08:00"), S)).toBe(true);
    expect(canCheckInAt(ist("2026-10-27 01:00"), S)).toBe(true); // still the 26th's work day
  });

  it("is late only after 9:30", () => {
    expect(checkInFlags(ist("2026-10-26 09:30"), S)).toEqual([]);
    expect(checkInFlags(ist("2026-10-26 09:31"), S)).toEqual(["late"]);
  });

  it("is a half day from 1 pm (not also late)", () => {
    expect(checkInFlags(ist("2026-10-26 13:00"), S)).toEqual(["half_day"]);
  });

  it("marks Sunday work", () => {
    expect(checkInFlags(ist("2026-10-25 09:00"), S)).toEqual(["sunday"]); // 25 Oct 2026 is a Sunday
  });
});

describe("check-out", () => {
  it("before 1 pm is a half day", () => {
    expect(checkOutFlags(ist("2026-10-26 12:59"), S)).toEqual(["half_day"]);
  });
  it("between 1 pm and 6 pm is an early leave", () => {
    expect(checkOutFlags(ist("2026-10-26 13:00"), S)).toEqual(["early_leave"]);
    expect(checkOutFlags(ist("2026-10-26 17:59"), S)).toEqual(["early_leave"]);
  });
  it("at or after 6 pm is normal", () => {
    expect(checkOutFlags(ist("2026-10-26 18:00"), S)).toEqual([]);
    expect(checkOutFlags(ist("2026-10-27 01:00"), S)).toEqual([]);
  });
});

describe("worked minutes", () => {
  it("a full 9–6 shift is 7h 45m after lunch and tea", () => {
    expect(fullShiftMinutes(S)).toBe(465);
  });
  it("only subtracts the part of a break actually inside the session", () => {
    expect(workedMinutes(ist("2026-10-26 13:30"), ist("2026-10-26 15:00"), S)).toBe(60);
  });
  it("is zero for a check-out before check-in", () => {
    expect(workedMinutes(ist("2026-10-26 15:00"), ist("2026-10-26 14:00"), S)).toBe(0);
  });
});

describe("night pay tiers (PLAN §4)", () => {
  const pay = (t: string) => nightPayPaise(ist(t), S, { nightShift: true, verified: true });
  it("nothing before 10 pm", () => expect(pay("2026-10-26 21:59")).toBe(0));
  it("₹120 from 10:00 pm", () => expect(pay("2026-10-26 22:00")).toBe(12_000));
  it("still ₹120 at 11:29 pm", () => expect(pay("2026-10-26 23:29")).toBe(12_000));
  it("₹200 from 11:30 pm", () => expect(pay("2026-10-26 23:30")).toBe(20_000));
  it("still ₹200 at 1:29 am", () => expect(pay("2026-10-27 01:29")).toBe(20_000));
  it("₹300 from 1:30 am", () => expect(pay("2026-10-27 01:30")).toBe(30_000));
  it("nothing without night shift on", () =>
    expect(nightPayPaise(ist("2026-10-26 23:45"), S, { nightShift: false, verified: true })).toBe(0));
  it("nothing for an automatic (unverified) check-out", () =>
    expect(nightPayPaise(ist("2026-10-27 01:45"), S, { nightShift: true, verified: false })).toBe(0));
  it("₹300 for a check-out at exactly 2:00 am (end of the work day)", () => expect(pay("2026-10-27 02:00")).toBe(30_000));
});

describe("check-out at 2:00 am", () => {
  it("a 02:00 check-out time belongs to the end of the work day", () =>
    expect(checkOutInstantInWorkDay("2026-10-26", "02:00", "02:00").toISOString()).toBe(ist("2026-10-27 02:00").toISOString()));
  it("other times are unchanged", () =>
    expect(checkOutInstantInWorkDay("2026-10-26", "18:00", "02:00").toISOString()).toBe(ist("2026-10-26 18:00").toISOString()));
  it("isn't a half day or an early leave", () => expect(checkOutFlags(ist("2026-10-27 02:00"), S)).toEqual([]));
  it("2 pm – 2 am: half day by check-in (the admin can count it as full)", () =>
    expect(checkInFlags(ist("2026-10-26 14:00"), S)).toEqual(["half_day"]));
});

describe("automatic check-out", () => {
  const day = { workDate: "2026-10-26", nightShift: false };
  it("waits until 6:20 pm", () => {
    expect(autoCheckoutFor(day, ist("2026-10-26 18:19"), S)).toBeNull();
  });
  it("closes at 6:20 pm and records 6:00 pm", () => {
    const r = autoCheckoutFor(day, ist("2026-10-26 18:20"), S)!;
    expect(r.recordAs.toISOString()).toBe(ist("2026-10-26 18:00").toISOString());
  });
  it("leaves night shifts open until 2 am, then closes at 2 am", () => {
    const night = { workDate: "2026-10-26", nightShift: true };
    expect(autoCheckoutFor(night, ist("2026-10-27 01:59"), S)).toBeNull();
    expect(autoCheckoutFor(night, ist("2026-10-27 02:00"), S)!.recordAs.toISOString()).toBe(
      ist("2026-10-27 02:00").toISOString(),
    );
  });
  it("night shift can be switched on only before 6:20 pm", () => {
    expect(canToggleNightShift(ist("2026-10-26 18:19"), S)).toBe(true);
    expect(canToggleNightShift(ist("2026-10-26 18:20"), S)).toBe(false);
  });
  it("uses the IST work date", () => {
    expect(workDate(ist("2026-10-27 01:00"), S)).toBe("2026-10-26");
  });
});

describe("geofence", () => {
  const shop = { lat: 19.076, lng: 72.8777, radius: 100, maxAccuracy: 150 };
  it("measures distance", () => {
    expect(Math.round(distanceMeters({ lat: 19.076, lng: 72.8777 }, { lat: 19.077, lng: 72.8777 }))).toBe(111);
  });
  it("accepts a phone inside the circle", () => {
    expect(checkGeofence({ lat: 19.0761, lng: 72.8777, accuracy: 10 }, shop)).toMatchObject({ ok: true, weak: false });
  });
  it("flags a reading that is inside only thanks to its error margin", () => {
    expect(checkGeofence({ lat: 19.0767, lng: 72.8777, accuracy: 40 }, shop)).toMatchObject({ ok: true, weak: true });
  });
  it("refuses a phone outside", () => {
    expect(checkGeofence({ lat: 19.08, lng: 72.8777, accuracy: 10 }, shop)).toMatchObject({ ok: false, reason: "outside" });
  });
  it("refuses an imprecise reading", () => {
    expect(checkGeofence({ lat: 19.076, lng: 72.8777, accuracy: 500 }, shop)).toMatchObject({ ok: false, reason: "inaccurate" });
  });
  it("refuses everything until the admin sets a location", () => {
    expect(checkGeofence({ lat: 19.076, lng: 72.8777, accuracy: 5 }, { ...shop, lat: null, lng: null })).toMatchObject({
      ok: false,
      reason: "no_location_set",
    });
  });
});
