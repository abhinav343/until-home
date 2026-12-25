// What 1,000 visitors a month could bring in. Every input can be changed on the site.
// Fee: Stripe Malaysia's listed price, 3% + RM 1 a charge, plus 0.7% for subscriptions.
export const FEE = { percent: 3.7, flat: 1 };
// Monthly donors who quit for their own reasons: 71% are still active after a year (M+R Benchmarks 2026).
export const QUIT = 1 - 0.71 ** (1 / 12);
export const CASES = { careful: { visitors: 1000, rate: 1, gift: 20, move: 25 }, middle: { visitors: 1000, rate: 3, gift: 30, move: 50 }, hopeful: { visitors: 1000, rate: 8, gift: 30, move: 75 } };
export const fee = (gift) => Math.min(gift, gift * FEE.percent / 100 + FEE.flat);
// longShare: share of the pets ranked first that really waited over 100 days, from held-out data.
export function forecast({ visitors, rate, gift, move }, longShare, months = 12) {
  const home = 1 - longShare ** 0.3; // share of those pets adopted in 30 days, at a steady pace
  const stay = (1 - QUIT) * (1 - home * (1 - move / 100)), fresh = visitors * rate / 1000;
  let sponsors = 0, year = 0; const net = gift - fee(gift);
  for (let m = 0; m < months; m++) { sponsors = sponsors * stay + fresh; year += sponsors * net; }
  return { first: fresh * net, last: sponsors * net, sponsors, year, feeShare: fee(gift) / gift, home, stay };
}
