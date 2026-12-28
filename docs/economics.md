# Rivelle economics: why each side shows up

Terms in the live demo: merchant bond 20 percent of each payment, fee
2 percent of each payment, dispute window 5 minutes on testnet so judges
can finish a case. Production terms are manager set per merchant inside
contract bounds, bond at least 5 percent, fee at most 20 percent,
dispute window 5 minutes to 60 days, response and ruling 3 minutes to
30 days. A real store would use days, not minutes.

## Merchant: why post 20 percent bond and pay 2 percent

Worked sale of 100. Buyer pays 100, merchant receives 98 at once, fee 2
goes to the vault. Cover reserved in the same transaction: 20 from
merchant bond, 80 from vault. If the window closes quietly, the 20 bond
slice returns to free bond and can back the next sale, so bond is
working capital, not a cost, unless disputes are lost.

What the merchant buys: payment today instead of escrow lockup for the
whole dispute window, plus buyer trust that lifts conversion on a first
purchase from an unknown store. Card chargeback protection commonly
costs a merchant a percentage fee plus reserve holdbacks and clawback
risk after settlement. Here the cost is explicit, 2 percent fee, and
the reserve is separate money, so settled sales are never clawed back
from the merchant wallet by the contract.

Bond is skin in the game, but it does not make fraud unprofitable. A
merchant who never ships loses the 20 bond first on each won dispute
but keeps the 98 payout, so on a 100 sale they still net about 78 from
the vault until the approved limit is used up. Honest merchants
with low dispute rates recycle the same bond
across many sales: 2,000 free bond backs 10,000 of open sales at
20 percent, in sequence far more as windows close.

## Depositor: why risk losses

Depositors underwrite the vault slice, 80 of each 100 sale above, and
earn the 2 fee. Fees raise share value, paid claims lower it. Worked
vault: 20,000 deposited backs a merchant limit of 10,000. At 2 percent
fee, 500,000 of sales volume pays 10,000 in fees, half the vault, over
whatever period that volume takes. Losses are capped per merchant:
vault slices open plus losses already paid cannot pass the approved
limit, so one merchant, even colluding with fake buyers, can cost the
vault at most 10,000 here, and only after burning 20 percent bond on
each claim first. A 100 fake claim costs the merchant 20 bond to take
80 vault money, and each repeat shrinks remaining room.

Break even shape: fee 2 percent of volume against vault loss of
80 percent of disputed volume that buyers win. Vault breaks even when
won dispute volume stays under 2.5 percent of sales volume
(2 divided by 80), before bond recovery already counted in the 80.
Below that, depositors earn. Above that, manager must raise fee or
bond, cut limit, or suspend.

Per 100 of sales volume at demo terms:

| Won dispute volume | Fee income | Vault loss | Net to vault |
|---|---|---|---|
| 0 percent | 2.00 | 0.00 | +2.00 |
| 1 percent | 2.00 | 0.80 | +1.20 |
| 2 percent | 2.00 | 1.60 | +0.40 |
| 2.5 percent | 2.00 | 2.00 | 0.00 |
| 5 percent | 2.00 | 4.00 | -2.00 |
| 10 percent | 2.00 | 8.00 | -6.00 |
 Approval delay lets depositors queue exit
before a new merchant or a limit raise takes effect, and queued money
backs no new payments.

Risk stated plainly: depositors trust the manager to approve real
merchants and set sane limits, arbiters can rule wrong, and a bad
merchant cohort can lose depositor money. This is underwriting, not a
savings account.

## Buyer and arbiter

Buyer pays no extra fee in demo terms and gets a refund path funded
before any dispute exists. Dispute deposit, 5 percent clamped 1 to 25,
stops free false claims: lose and the deposit pays the arbiter, win and
it returns. Arbiter earns the loser deposit, so ruling work is paid by
the side that was wrong, with a backup arbiter and full buyer refund if
both miss deadlines.

## Against escrow refund designs

Circle Refund Protocol is the closest known design: non custodial
escrow with an arbiter who can refund the payer or allow early
withdrawal. The merchant money sits in escrow for the lockup period,
so the merchant waits, or pays for early withdrawal. Source:
https://www.circle.com/blog/refund-protocol-non-custodial-dispute-resolution-for-stablecoin-payments

Rivelle separates payout from protection. Merchant is paid in the same
transaction, cover is reserved from bond and underwriting vault, and
the buyer refund never touches merchant settled funds. The cost of
that speed is explicit underwriting capital and a bond, priced above,
instead of merchant lockup. Where a merchant can wait, escrow is
simpler and needs no underwriters. Where cash flow and conversion
matter, Rivelle trades capital cost for instant settlement.
