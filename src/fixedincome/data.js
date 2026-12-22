/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'bond-anatomy',short:'Bond anatomy',title:`Bond anatomy: face, coupon, clean vs dirty price`,
 body:[
  `A fixed-rate bond is a contract promising periodic coupon payments (determined by the annual coupon rate, payment frequency, and face/par amount) plus repayment of face value at maturity. Between coupon dates, interest accrues daily to the seller even though the issuer only wires cash on scheduled coupon dates. Because of that, every bond has two prices: the [[clean price]] (quoted on trading screens so quotes reflect yield changes rather than saw-toothing down by the coupon amount on every payment date) and the [[dirty price]] (also called full or invoice price), which equals [[clean_price + accrued_interest]].`,
  `Settlement always exchanges cash at the dirty price scaled by face value, and present-value discounting of future cashflows always yields the dirty price. A classic engineering mistake is comparing a market clean quote directly against a discounted cashflow PV without adding accrued interest, or invoicing a counterparty at clean price and dropping tens of thousands of dollars of accrued coupon on a $10M ticket.`],
 analogy:`Like buying a rented apartment halfway through the month: the negotiated sticker price is the clean price, while the pro-rated rent owed to the seller for days already elapsed is accrued interest—the buyer wires both at closing.`,
 codes:[
  {file:'Instead of: settling or comparing PV directly against the clean screen quote',lang:'py',code:`# BUG: market quote is clean; discounted cashflows equal dirty price
invoice = face * (clean_quote / Decimal("100"))
pv_error = discounted_cashflows(bond, ytm) - clean_quote   # off by accrued interest`},
  {file:'Try: separate clean quote, exact accrued interest, and dirty invoice price',lang:'py',code:`accrued = (coupon_rate / freq) * accrual_fraction * Decimal("100")
dirty_price = clean_quote + accrued
invoice = (face * dirty_price / Decimal("100")).quantize(Decimal("0.01"))
pv_error = discounted_cashflows(bond, ytm) - dirty_price   # reconciles to zero`}],
 say:`Dealers quote clean prices so screens do not jump on coupon dates, while cash settlement and present-value models always operate on dirty price (clean plus accrued interest).`},

{id:'day-count',short:'Day-count, calendars',title:`Day-count conventions and business-day calendars`,
 body:[
  `Accrual fractions are governed by legal day-count conventions rather than a naive [[days / 365]]. US Treasuries use [[ACT/ACT ICMA]] (actual elapsed days divided by [[frequency * actual_days_in_coupon_period]]), USD money markets and SOFR floaters use [[ACT/360]], and US corporate bonds use [[30/360 US]] (treating every month as 30 days with end-of-month adjustments for day 31). On a 60-day stub inside a 181-day semi-annual period, those three rules yield three distinct numbers: 0.165746, 0.166667, and 0.169444.`,
  `Payment dates also depend on holiday calendars (such as NY + London) and business-day roll conventions. [[Following]] moves a weekend or holiday date forward to the next business day; [[Modified Following]] rolls forward unless that crosses into the next calendar month, in which case it rolls back to the preceding business day (so Sunday May 31 rolls back to Friday May 29). Always distinguish unadjusted accrual period dates (used by most fixed-rate bonds) from adjusted payment dates (when cash actually moves).`],
 analogy:`Like time zones plus daylight saving rules: assuming every year has 365 days and every month has 30 works until two banks reconcile a $100M coupon wire to the penny.`,
 codes:[
  {file:'Instead of: hardcoding days / 365 and ignoring month-end roll rules',lang:'py',code:`accrual_frac = (settle_date - prev_coupon).days / 365.0
pay_date = sched_date + timedelta(days=1) if sched_date.weekday() >= 5 else sched_date`},
  {file:'Try: dispatch by instrument day-count enum and Modified Following calendar',lang:'py',code:`def modified_following(d, holidays):
    adj = next_business_day(d, holidays)
    if adj.month != d.month:
        return prev_business_day(d, holidays)
    return adj
accrual_frac = day_count_fraction(prev_cpn, settle_date, next_cpn, bond.day_count)`}],
 say:`I encode day-count conventions (ACT/ACT ICMA, ACT/360, 30/360), holiday calendars, and Modified Following roll rules as first-class fields on every instrument.`},

{id:'ytm',short:'Yield to maturity',title:`Yield to maturity: one internal rate of return, and its limits`,
 body:[
  `[[Yield to maturity (YTM)]] is the single constant discount rate that makes the present value of a bond's remaining scheduled cashflows equal its dirty price. Because the price-yield function is non-linear in [[y]], there is no closed-form solution for multi-coupon bonds; engines solve [[P(y) - P_dirty = 0]] numerically using Newton-Raphson (leveraging the analytical derivative [[-P * D_mod]]) with a bracketed Brent or bisection fallback so exotic distressed or deeply negative yields never diverge.`,
  `Pay close attention to compounding frequency (semi-annual bond-equivalent yield vs annual effective yield) and to what YTM assumes: an investor only realizes the quoted YTM if the bond is held to maturity with no default and every intermediate coupon is reinvested at that exact same YTM. Because real yield curves are rarely flat or static, YTM is a quoting convention—not a full term-structure pricing model.`],
 analogy:`YTM is like reporting average trip speed for a drive with both city traffic and highways: it summarizes the trip in one number, but hides how fast each leg actually moved.`,
 codes:[
  {file:'Instead of: unguarded Newton loop with float equality check',lang:'py',code:`while price(bond, y) != target_dirty:
    y = y - (price(bond, y) - target_dirty) / dprice(bond, y)   # can oscillate or loop forever`},
  {file:'Try: bounded tolerance with Newton step and bisection safety bracket',lang:'py',code:`for _ in range(50):
    diff = price(bond, y) - target_dirty
    if abs(diff) < 1e-10:
        return y
    step = diff / dprice_dy(bond, y)
    y = clamp_to_bracket(y - step, lo, hi)`}],
 say:`YTM is the single IRR equating discounted cashflows to dirty price; I solve it with Newton-Raphson plus a bracketed fallback and treat it as a quoting convention rather than a term-structure model.`},

{id:'zero-curves',short:'Zero curves, bootstrap',title:`Zero curves, discount factors, and bootstrapping`,
 body:[
  `A [[zero (spot) curve]] assigns a unique discount factor [[DF(t)]] to every cashflow date [[t]], representing the present value today of $1 paid at time [[t]] with no intermediate coupons. Because market screens quote coupon-bearing par Treasuries, deposits, FRAs, and interest-rate swaps rather than zero-coupon strips at every maturity, pricing engines [[bootstrap]] the zero curve sequentially from shortest to longest maturity: each new instrument solves for its terminal [[DF(t_n)]] using already-known discount factors for earlier coupons.`,
  `Between benchmark pillars, the choice of interpolation matters enormously. Unconstrained cubic splines on zero rates can overshoot and produce nonsensical negative forward rates in positive-rate markets. Production curve engines prefer log-linear interpolation on discount factors (which implies piecewise-constant forward rates) or monotone convex interpolation on forward rates, and assert after every build that all input par instruments reprice to within [[1e-10]].`],
 analogy:`Bootstrapping a zero curve is like peeling layers of an onion from the outside in: once you know the exact price of a 6-month dollar, you subtract it from a 1-year coupon bond to isolate the pure 1-year dollar.`,
 codes:[
  {file:'Instead of: discounting every cashflow at the 10y par yield or using naive linear spline',lang:'py',code:`# BUG: flat par yield ignores upward curve slope and creates arbitrage
pv = sum(cf / (1 + par_10y / 2) ** k for k, cf in enumerate(cashflows, 1))`},
  {file:'Try: sequential bootstrap of discount factors with log-linear interpolation',lang:'py',code:`for t, par_rate in sorted(par_quotes):
    c = par_rate / freq
    pv_earlier = sum(c * df_at(prev_t) for prev_t in earlier_dates(t))
    dfs[t] = (1.0 - pv_earlier) / (1.0 + c)
df_mid = math.exp(w * math.log(dfs[t1]) + (1.0 - w) * math.log(dfs[t2]))`}],
 say:`I bootstrap discount factors sequentially from liquid par instruments, interpolate log-linearly on discount factors (or monotone convex on forwards), and verify exact repricing of every input.`},

{id:'duration-dv01',short:'Duration, DV01',title:`Duration and DV01: measuring first-order rate sensitivity`,
 body:[
  `[[Macaulay duration]] is the present-value-weighted average time (in years) until a bond's cashflows arrive; for a zero-coupon bond it equals maturity exactly, while higher coupons pull it shorter. [[Modified duration]] ([[D_mac / (1 + y/freq)]]) converts that time metric into first-order percentage price sensitivity: a bond with Modified Duration 4.34 loses roughly 4.34% for a +100 bp parallel yield rise.`,
  `Trading desks hedge in dollars rather than percentages using [[DV01]] (dollar value of one basis point, also called PV01): the price change per 1 bp parallel yield drop, computed numerically via central finite differences [[(P(y - 1bp) - P(y + 1bp)) / 2]]. Unlike percentages, DV01 is strictly additive across bonds, swaps, and futures, so computing a hedge ratio reduces to matching net portfolio DV01 to zero.`],
 analogy:`Modified duration is a car's speedometer in percent-per-turn; DV01 is the exact number of dollars gained or lost for every single basis-point nudge of the steering wheel.`,
 codes:[
  {file:'Instead of: using one-sided bump or averaging durations without market-value weights',lang:'py',code:`# BUG: equal-weighted duration ignores position sizes and misses central-diff symmetry
port_dur = sum(b.mod_dur for b in positions) / len(positions)
dv01 = price(b, y) - price(b, y + 0.0001)`},
  {file:'Try: central-difference DV01 summed in dollars across the portfolio',lang:'py',code:`def dv01(bond, y, face, bp=0.0001):
    p_dn = dirty_price(bond, y - bp)
    p_up = dirty_price(bond, y + bp)
    return ((p_dn - p_up) / 2.0) * (face / 100.0)
hedge_notional = -sum(dv01(b, y, f) for b, y, f in book) / hedge_dv01_per_unit`}],
 say:`Macaulay duration is PV-weighted cashflow timing, Modified duration is percentage rate sensitivity, and additive central-difference DV01 is how desks size parallel rate hedges.`},

{id:'convexity-krd',short:'Convexity, KRD',title:`Convexity and Key Rate Durations: curvature and curve twists`,
 body:[
  `Duration is a straight tangent line to a curved price-yield graph. For large yield moves, adding [[convexity]] (the second derivative [[(1/P) * d2P/dy2]]) improves accuracy via the Taylor expansion [[dP/P ~= -D_mod * dy + 0.5 * C * dy^2]]. Option-free bonds have positive convexity: they gain more when yields fall than they lose when yields rise, so linear duration always understates price after a large shock in either direction.`,
  `Even with convexity, a single duration number assumes the entire yield curve shifts in parallel. In reality curves steepen, flatten, and twist. [[Key Rate Durations (KRDs)]] (or partial DV01s) bump one benchmark tenor pillar at a time using triangular tent shocks while holding all other pillars fixed. The sum of KRDs equals total effective duration, and hedging each tenor bucket protects a barbell portfolio from 2s10s steepeners that a single 5y futures hedge misses completely.`],
 analogy:`Duration assumes the yield curve is a rigid ruler moving up and down; Key Rate Durations treat it like a flexible rope pinned at 2y, 5y, 10y, and 30y posts.`,
 codes:[
  {file:'Instead of: hedging a 2y+10y barbell using only total parallel DV01 in 5y futures',lang:'py',code:`# BUG: net parallel DV01 is zero, but 2s10s steepener causes a large loss
futures_5y = - (dv01_2y + dv01_10y) / dv01_5y_future`},
  {file:'Try: bump each key tenor pillar individually and match bucket KRDs',lang:'py',code:`krds = {}
for tenor in (1.0, 2.0, 5.0, 10.0):
    p_up = price_on_curve(bond, bump_pillar(zero_curve, tenor, +0.0001))
    p_dn = price_on_curve(bond, bump_pillar(zero_curve, tenor, -0.0001))
    krds[tenor] = (p_dn - p_up) / (2.0 * 0.0001 * p_base)`}],
 say:`Positive convexity captures second-order price curvature on large moves, while Key Rate Durations decompose risk across curve pillars so non-parallel steepeners and flatteners do not blindside a hedge.`},

{id:'credit-spreads',short:'Z-spread, OAS',title:`Credit spreads: Z-spread vs Option-Adjusted Spread (OAS)`,
 body:[
  `A nominal spread (G-spread or I-spread) simply subtracts a single Treasury or swap yield from a corporate bond's YTM, ignoring curve slope. The [[Z-spread]] (zero-volatility spread) improves on this by solving for the single constant spread [[z]] added to every point on the benchmark zero curve that reproduces the bond's dirty price. For option-free bullet bonds, Z-spread cleanly isolates credit and liquidity compensation over the entire term structure.`,
  `When a bond contains an embedded call option (callable corporates) or prepayment option (agency MBS), Z-spread mixes credit risk with option value: the issuer's right to call the bond caps upside, pushing market price down and inflating Z-spread. [[Option-Adjusted Spread (OAS)]] values the bond across a calibrated interest-rate lattice or Monte Carlo paths where the call/prepayment rule is exercised optimally, stripping out the option cost: [[Z-spread = OAS + Option_Cost]]. Always rank callable and bullet bonds on OAS, never raw Z-spread.`],
 analogy:`Comparing a callable bond and a bullet bond by Z-spread is like comparing rent on two identical apartments without noticing one landlord can evict you whenever rents drop.`,
 codes:[
  {file:'Instead of: ranking callable corporate bonds by Z-spread as pure credit value',lang:'py',code:`# BUG: 166 bp Z-spread on callable looks 43 bp cheaper than 123 bp bullet,
# but 43 bp is the embedded call option cost, not extra credit alpha
best_bond = max(universe, key=lambda b: solve_z_spread(b, zero_curve))`},
  {file:'Try: strip embedded option value via tree/MC OAS before comparing spreads',lang:'py',code:`z_spread = solve_z_spread(bond, zero_curve)
oas = solve_oas_tree(bond, zero_curve, short_rate_vol)
option_cost_bp = (z_spread - oas) * 10000
best_bond = max(universe, key=lambda b: solve_oas_tree(b, zero_curve, vol))`}],
 say:`Z-spread adds a constant spread across the whole spot curve for bullet bonds, whereas OAS removes embedded call or prepayment option value via an interest-rate model so credit spreads compare apples-to-apples.`},

{id:'securitization-spv',short:'Securitization, SPV',title:`Securitization and SPVs: isolating pools of loans`,
 body:[
  `[[Securitization]] pools hundreds or thousands of illiquid cashflow-generating assets—auto loans and credit cards (ABS), residential mortgages (MBS), or senior secured corporate leveraged loans (CLO)—and sells them via a legal [[true sale]] into a bankruptcy-remote [[Special Purpose Vehicle (SPV)]]. Because the SPV owns the collateral free of the originator's balance sheet, investors face the credit risk of the underlying loan pool rather than the insolvency risk of the originating bank.`,
  `Unlike a static bullet bond, securitized pools amortize over time as borrowers repay principal, prepay early, or default. Engineering systems track each pool's [[pool factor]] (remaining principal balance divided by original balance), weighted-average coupon (WAC), weighted-average maturity (WAM), and servicer collection tapes—feeding monthly or quarterly cashflows into the SPV's indenture rules.`],
 analogy:`An SPV is like a dedicated escrow vault with its own legal lock: even if the bank that originated the loans goes bankrupt, its creditors cannot reach into the vault to seize the loan pool.`,
 codes:[
  {file:'Instead of: modeling an ABS/MBS position as a bullet bond with fixed par until maturity',lang:'py',code:`# BUG: ignores monthly principal paydowns and pool factor decay
cashflow = original_face * (coupon_rate / 12)   # overstates interest as loans amortize`},
  {file:'Try: track pool factor, remaining collateral balance, and servicer principal collections',lang:'py',code:`current_balance = original_face * pool.factor
interest_due = current_balance * (pool.pass_through_rate / Decimal("12"))
principal_paid = sched_principal + unsched_prepayment
next_factor = (current_balance - principal_paid) / original_face`}],
 say:`Securitization isolates loan pools inside a bankruptcy-remote SPV via a true sale, and engineering models must track amortizing balances via pool factors rather than treating them as static bullets.`},

{id:'tranching-waterfalls',short:'Tranching, waterfalls',title:`Tranching, credit enhancement, and CLO waterfalls`,
 body:[
  `An SPV funds its collateral pool by issuing a vertical stack of [[tranches]]—Senior (AAA), Mezzanine (AA/A/BBB/BB), and Equity (unrated residual)—so investors with different risk appetites can buy distinct slices of the same pool. Senior tranches are protected by [[credit enhancement]]: subordination (equity and mezzanine absorb losses from the bottom up), excess spread (collateral interest minus liability coupons), reserve accounts, and overcollateralization.`,
  `On every payment date, collected interest and principal flow top-down through a contractual [[waterfall]]. In [[sequential]] amortization, senior AAA receives all principal until paid in full; in [[pro-rata]], tranches share principal proportionally until a credit trigger flips it back to sequential. In CLOs, [[Overcollateralization (OC)]] and [[Interest Coverage (IC)]] tests sit immediately below each senior tranche: if defaults push performing collateral par below the OC trigger, the waterfall cuts off junior interest (deferring/PIKing mezzanine and paying equity zero) and diverts cash to turbo-amortize AAA until cured.`],
 analogy:`A structured-finance waterfall is a pyramid of champagne glasses: interest fills the top AAA glass first, while defaults burn from the bottom Equity glass up—and an OC trigger puts a cork over the lower glasses whenever the top looks shaky.`,
 codes:[
  {file:'Instead of: paying all tranche coupons first and checking OC tests only before Equity',lang:'py',code:`# BUG: leaks cash to BBB during a Senior OC breach
pay_interest(aaa); pay_interest(bbb)
if senior_oc_ratio < trigger:
    divert_to_aaa(remaining_cash)`},
  {file:'Try: enforce coverage tests strictly in indenture priority right below the protected tranche',lang:'py',code:`pay_senior_fees(pool); pay_interest(aaa)
if performing_par / aaa.balance < senior_oc_trigger:
    cure = min(available_cash, aaa.balance - performing_par / senior_oc_trigger)
    pay_principal(aaa, cure)     # BBB defers/PIKs and Equity gets 0 until cured
else:
    pay_interest(bbb); pay_residual(equity)`}],
 say:`Tranching reallocates pool losses bottom-up and cashflows top-down; CLO OC and IC coverage tests must execute strictly right below the protected tranche to trap cash before junior notes are paid.`},

{id:'prepayment-risk',short:'Prepayment, neg. conv.',title:`MBS prepayment risk: CPR, PSA, and negative convexity`,
 body:[
  `US residential mortgage borrowers can refinance at par at any time without penalty, meaning MBS investors are implicitly short a prepayment call option. Prepayment speeds are quoted as annualized [[CPR]] (Constant Prepayment Rate) and converted to monthly [[SMM]] (Single Monthly Mortality) via [[SMM = 1 - (1 - CPR)^(1/12)]], which scales the non-scheduled principal paid off each month. The industry [[100% PSA]] benchmark ramps CPR linearly by 0.2% per month from 0.2% in month 1 to 6.0% in month 30 and stays flat thereafter (so 300% PSA triples that curve to 18% CPR by month 30).`,
  `That embedded homeowner option creates [[negative convexity]]: when interest rates drop, borrowers refinance aggressively ([[contraction risk]]), returning principal at par 100 and capping the MBS's price gain; when rates rise, refinancing dries up ([[extension risk]]), stretching weighted-average life right when discount rates are highest. Analytical duration fails here—always use effective duration and effective convexity with rate-sensitive prepayment curves.`],
 analogy:`Owning an agency MBS is like lending money to a friend who pays you back immediately whenever bank rates drop, but stretches the loan out for 30 years whenever rates spike.`,
 codes:[
  {file:'Instead of: dividing CPR by 12 linearly or holding PSA constant across yield shocks',lang:'py',code:`# BUG 1: linear CPR/12 overstates SMM; BUG 2: fixed PSA misses negative convexity
smm = cpr / 12.0
p_up = price_mbs(y + 0.01, fixed_psa=150)
p_dn = price_mbs(y - 0.01, fixed_psa=150)`},
  {file:'Try: compound SMM conversion and rate-dependent PSA speeds for effective convexity',lang:'py',code:`cpr = min(0.06, 0.002 * month) * (psa_for_yield(y) / 100.0)
smm = 1.0 - (1.0 - cpr) ** (1.0 / 12.0)
p_up = price_mbs(y + 0.01, psa_for_yield(y + 0.01))   # slows -> extends
p_dn = price_mbs(y - 0.01, psa_for_yield(y - 0.01))   # speeds up -> contracts`}],
 say:`Mortgage refinancing creates contraction risk in rallies and extension risk in sell-offs, producing negative convexity that requires compounded SMM math and rate-dependent effective duration.`},

{id:'exact-arithmetic',short:'Exact math, rounding',title:`Exact arithmetic, rounding modes, and penny reconciliation`,
 body:[
  `Binary floating-point ([[IEEE 754 float64]]) cannot represent base-10 fractions like [[0.01]] or [[0.07]] exactly: summing [[0.07]] ten thousand times in float produces [[700.000000000091]], and rounding thousands of holder-level accruals independently drifts by dollars against the issuer's wire. Every contractual money flow—coupon schedules, accrued interest, settlement invoices, and CLO waterfall ledgers—must use exact decimal types ([[BigDecimal]] in Java, [[Decimal]] in Python) with explicit rounding modes ([[ROUND_HALF_EVEN]] or contract-specified [[ROUND_HALF_UP]]).`,
  `When splitting a tranche payout across multiple holders, naive per-holder rounding breaks cash conservation (e.g., three equal holders of $100.00 each round to $33.33, losing $0.01). Production ledgers apply deterministic [[largest-remainder allocation]] (distributing residual pennies in descending order of fractional remainder with a stable holder-ID tie-breaker), while keeping fast [[float64]] strictly inside iterative solvers (YTM, bootstrap, Monte Carlo OAS) where numerical tolerance dominates.`],
 analogy:`Use a jeweler's scale (Decimal) when weighing gold bars into customer envelopes, and a race car (float64) when searching a 10,000-path interest-rate maze.`,
 codes:[
  {file:'Instead of: float64 money sums and naive per-holder rounding',lang:'py',code:`# BUG: float drift + $0.01 lost when splitting $100 across 3 equal holders
total = sum(0.07 for _ in range(10000))          # 700.000000000091
shares = [round(100.00 / 3, 2) for _ in range(3)]  # [33.33, 33.33, 33.33] -> $99.99`},
  {file:'Try: Decimal ledger with deterministic largest-remainder penny reconciliation',lang:'py',code:`def allocate_pennies(total: Decimal, weights: list[tuple[str, Decimal]]):
    raw = [(hid, total * w / sum_w) for hid, w in weights]
    floored = [(hid, amt.quantize(Decimal("0.01"), ROUND_DOWN), amt % Decimal("0.01")) for hid, amt in raw]
    rem_cents = int((total - sum(x[1] for x in floored)) * 100)
    order = sorted(range(len(floored)), key=lambda i: (-floored[i][2], floored[i][0]))
    for idx in order[:rem_cents]:
        floored[idx] = (floored[idx][0], floored[idx][1] + Decimal("0.01"), floored[idx][2])
    return {hid: amt for hid, amt, _ in floored}`}],
 say:`I keep schedules, invoices, and waterfalls in exact Decimal with largest-remainder penny reconciliation, and isolate float64 inside iterative solvers and Monte Carlo engines.`},

{id:'valuation-invariants',short:'Snapshots, determinism',title:`Valuation invariants: immutable snapshots and deterministic replay`,
 body:[
  `A fixed-income pricing engine is only trustworthy if re-running yesterday's end-of-day batch produces the exact same prices, risk numbers, and P&L Explain buckets down to the last decimal. That breaks whenever code calls [[LocalDate.now()]] / [[date.today()]] implicitly, reads mutable "latest" curves from a cache, iterates over unordered hash maps in solver calibration, or mixes static trade economics with live market quotes.`,
  `Enforce strict [[functional determinism]]: separate static trade contracts from an immutable [[ValuationSnapshot]] identified by content hash (containing valuation date, settlement date, raw market quotes, bootstrapped curve parameters, prepayment model version, and holiday calendar version). With immutable snapshots, any regulatory audit, P&L Explain attribution (carry + roll-down + parallel shift + twist + spread), or regression test replays deterministically anywhere.`],
 analogy:`Like a reproducible build with a locked dependency manifest: without pinning the exact market snapshot and calendar version, two engineers running the same valuation get two different P&Ls.`,
 codes:[
  {file:'Instead of: hidden wall-clock reads and mutable latest curve lookups',lang:'py',code:`def value_bond(bond_id):
    today = date.today()                         # BUG: changes after midnight
    curve = redis.get("curves:USD_SOFR:latest")  # BUG: overwritten intraday
    return price(load_bond(bond_id), today, curve)`},
  {file:'Try: pure valuation function over immutable trade and content-addressed snapshot',lang:'py',code:`@dataclass(frozen=True)
class ValuationSnapshot:
    snapshot_id: str
    val_date: date
    calendar_version: str
    par_quotes: tuple[tuple[float, float], ...]
def value_bond(bond: BondSpec, snap: ValuationSnapshot) -> ValuationResult:
    return price_deterministic(bond, snap)`}],
 say:`I treat valuation as a pure function of static trade terms and an immutable, versioned market snapshot—never calling system clock or reading mutable latest curves.`},
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build a bond schedule with Modified Following and day-count fractions`,
 what:`Implement Modified Following business-day adjustment (testing Sunday May 31, 2026) and compare 30/360 US, ACT/360, and ACT/ACT ICMA year fractions on both a full semi-annual period and a 60-day accrual stub. Predict which convention gives the highest fraction.`,
 files:[{name:`fi_engine/schedule.py`,lang:`py`,code:`from datetime import date, timedelta
from decimal import Decimal

def is_business_day(d: date, holidays: set[date]) -> bool:
    return d.weekday() < 5 and d not in holidays

def modified_following(d: date, holidays: set[date]) -> date:
    cur = d
    while not is_business_day(cur, holidays):
        cur += timedelta(days=1)
    if cur.month != d.month:
        cur = d
        while not is_business_day(cur, holidays):
            cur -= timedelta(days=1)
    return cur

def year_fraction(start: date, end: date, conv: str, period_end: date | None = None, freq: int = 2) -> Decimal:
    act = (end - start).days
    if conv == "ACT/360":
        return Decimal(act) / Decimal(360)
    if conv == "ACT/ACT_ICMA":
        p_days = (period_end - start).days
        return Decimal(act) / Decimal(freq * p_days)
    if conv == "30/360_US":
        d1 = min(start.day, 30)
        d2 = 30 if (end.day == 31 and d1 == 30) else end.day
        days_360 = 360 * (end.year - start.year) + 30 * (end.month - start.month) + (d2 - d1)
        return Decimal(days_360) / Decimal(360)
    raise ValueError(f"Unsupported convention: {conv}")

if __name__ == "__main__":
    holidays = {date(2026, 5, 25)}
    raw = date(2026, 5, 31)
    print(f"Roll 2026-05-31 ({raw.strftime('%A')}): Modified Following -> {modified_following(raw, holidays)}")
    p0, stub, p1 = date(2026, 1, 15), date(2026, 3, 16), date(2026, 7, 15)
    for conv in ("30/360_US", "ACT/360", "ACT/ACT_ICMA"):
        yf_full = year_fraction(p0, p1, conv, p1)
        yf_stub = year_fraction(p0, stub, conv, p1)
        print(f"{conv:<13} full_181d={yf_full:.6f}  stub_60d={yf_stub:.6f}")`}],
 hood:`Sunday May 31 cannot roll forward to June 1 without crossing month-end, so Modified Following pulls it back to Friday May 29. Across the 60-day stub (Jan 15 to Mar 16), 30/360 US counts 61 synthetic days out of 360 (0.169444), while ACT/360 uses 60/360 (0.166667) and ACT/ACT ICMA uses 60/(2*181) (0.165746).`,
 run:{cmd:`$ python3 fi_engine/schedule.py
Roll 2026-05-31 (Sunday): Modified Following -> 2026-05-29
30/360_US     full_181d=0.500000  stub_60d=0.169444
ACT/360       full_181d=0.502778  stub_60d=0.166667
ACT/ACT_ICMA  full_181d=0.500000  stub_60d=0.165746`}},

{title:`Compute accrued interest, clean price, and dirty settlement invoice`,
 what:`Price settlement cash for a $10,000,000 face value, 5.00% semi-annual Treasury note quoted at 98.5000 clean, settling 60 actual days into a 181-day ACT/ACT ICMA coupon period. Predict the accrued interest and total dirty invoice.`,
 files:[{name:`fi_engine/pricing_clean_dirty.py`,lang:`py`,code:`from dataclasses import dataclass
from datetime import date
from decimal import Decimal, ROUND_HALF_EVEN

@dataclass(frozen=True)
class FixedBond:
    isin: str
    coupon_rate: Decimal
    freq: int
    prev_coupon: date
    next_coupon: date

def settlement_invoice(bond: FixedBond, settle: date, clean_quote: Decimal, face: Decimal) -> dict:
    elapsed = Decimal((settle - bond.prev_coupon).days)
    period = Decimal((bond.next_coupon - bond.prev_coupon).days)
    cpn_per_100 = (bond.coupon_rate / Decimal(bond.freq)) * Decimal(100)
    accrued_per_100 = cpn_per_100 * (elapsed / period)
    dirty_per_100 = clean_quote + accrued_per_100
    scale = face / Decimal(100)
    return {
        "accrued_per_100": accrued_per_100,
        "dirty_per_100": dirty_per_100,
        "accrued_cash": (accrued_per_100 * scale).quantize(Decimal("0.01"), ROUND_HALF_EVEN),
        "invoice_cash": (dirty_per_100 * scale).quantize(Decimal("0.01"), ROUND_HALF_EVEN),
    }

if __name__ == "__main__":
    ust = FixedBond("US912828XY12", Decimal("0.05"), 2, date(2026, 1, 15), date(2026, 7, 15))
    res = settlement_invoice(ust, date(2026, 3, 16), Decimal("98.5000"), Decimal("10000000"))
    print(f"Clean quote   : 98.500000")
    print(f"Accrued / 100 : {res['accrued_per_100']:.6f}  (cash: \${res['accrued_cash']:,.2f})")
    print(f"Dirty / 100   : {res['dirty_per_100']:.6f}  (invoice: \${res['invoice_cash']:,.2f})")`}],
 hood:`Accrued interest equals half the annual 5% coupon ($2.50 per 100) multiplied by 60/181, which is 0.828729 per 100 ($82,872.93 on $10M face). Adding that to the 98.5000 clean quote produces a dirty price of 99.328729 and a wire invoice of $9,932,872.93—rounded only at final cash settlement via ROUND_HALF_EVEN.`,
 run:{cmd:`$ python3 fi_engine/pricing_clean_dirty.py
Clean quote   : 98.500000
Accrued / 100 : 0.828729  (cash: $82,872.93)
Dirty / 100   : 99.328729  (invoice: $9,932,872.93)`}},

{title:`Discount bond cashflows and invert YTM with Newton-Raphson`,
 what:`Compute the price of a 5-year 5.00% semi-annual bond at 6.00% YTM, then solve backwards from a market price of 96.50 to find its YTM using Newton-Raphson with a bracketed safeguard. Predict whether the 6% price is below par and how fast Newton converges.`,
 files:[{name:`fi_engine/ytm_solver.py`,lang:`py`,code:`def bond_price_and_deriv(ytm: float, coupon_pct: float, periods: int, freq: int = 2) -> tuple[float, float]:
    r = ytm / freq
    c = coupon_pct / freq
    price = 0.0
    dprice_dy = 0.0
    for t in range(1, periods + 1):
        cf = c + (100.0 if t == periods else 0.0)
        disc = (1.0 + r) ** t
        price += cf / disc
        dprice_dy -= (t / freq) * cf / ((1.0 + r) ** (t + 1))
    return price, dprice_dy

def solve_ytm(target_dirty: float, coupon_pct: float, periods: int, freq: int = 2, tol: float = 1e-10) -> tuple[float, int]:
    lo, hi = -0.50, 2.00
    y = coupon_pct / 100.0
    for it in range(1, 51):
        p, dp = bond_price_and_deriv(y, coupon_pct, periods, freq)
        diff = p - target_dirty
        if abs(diff) < tol:
            return y, it
        if diff > 0:
            lo = y
        else:
            hi = y
        cand = y - diff / dp
        y = cand if lo < cand < hi else 0.5 * (lo + hi)
    raise RuntimeError("YTM solver did not converge")

if __name__ == "__main__":
    p6, _ = bond_price_and_deriv(0.06, 5.0, 10)
    print(f"5y 5% bond at 6.00% YTM -> price = {p6:.6f}")
    ytm, iters = solve_ytm(96.50, 5.0, 10)
    check_p, _ = bond_price_and_deriv(ytm, 5.0, 10)
    print(f"Invert price 96.50      -> YTM = {ytm*100:.6f}% in {iters} iterations (check P={check_p:.6f})")`}],
 hood:`Because the 5.00% coupon is below the 6.00% yield, the bond trades at a discount (95.734899). Using the exact analytical derivative dP/dy, Newton-Raphson exhibits quadratic convergence and inverts 96.50 to 5.816782% in 4 iterations while the [lo, hi] bracket guarantees fallback stability.`,
 run:{cmd:`$ python3 fi_engine/ytm_solver.py
5y 5% bond at 6.00% YTM -> price = 95.734899
Invert price 96.50      -> YTM = 5.816782% in 4 iterations (check P=96.500000)`}},

{title:`Bootstrap a zero curve, discount factors, and implied forwards`,
 what:`Strip discount factors and semi-annual zero rates from an upward-sloping par curve (0.5y=4.00%, 1.0y=4.40%, 1.5y=4.80%, 2.0y=5.10%), interpolate DF(1.25y) log-linearly, and extract the implied 1y1y forward rate. Predict whether the 2.0y zero rate and 1y1y forward exceed 5.10%.`,
 files:[{name:`fi_engine/bootstrap.py`,lang:`py`,code:`import math

def bootstrap_par_curve(par_quotes: list[tuple[float, float]], freq: int = 2) -> list[dict]:
    nodes = []
    dfs = []
    for t, par_y in par_quotes:
        c = par_y / freq
        pv_prev = sum(c * d for d in dfs)
        df = (1.0 - pv_prev) / (1.0 + c)
        zero_sa = freq * (df ** (-1.0 / (freq * t)) - 1.0)
        dfs.append(df)
        nodes.append({"t": t, "par": par_y, "df": df, "zero_sa": zero_sa})
    return nodes

def log_linear_df(t_target: float, nodes: list[dict]) -> float:
    for a, b in zip(nodes, nodes[1:]):
        if a["t"] <= t_target <= b["t"]:
            w = (t_target - a["t"]) / (b["t"] - a["t"])
            return math.exp((1.0 - w) * math.log(a["df"]) + w * math.log(b["df"]))
    raise ValueError("Target out of curve range")

if __name__ == "__main__":
    par = [(0.5, 0.040), (1.0, 0.044), (1.5, 0.048), (2.0, 0.051)]
    nodes = bootstrap_par_curve(par)
    for n in nodes:
        print(f"t={n['t']:.1f}y  par={n['par']*100:.2f}%  DF={n['df']:.6f}  zero_sa={n['zero_sa']*100:.4f}%")
    df_125 = log_linear_df(1.25, nodes)
    fwd_1y1y = 2.0 * ((nodes[1]["df"] / nodes[3]["df"]) ** 0.5 - 1.0)
    print(f"Log-linear DF(1.25y) = {df_125:.6f} | implied 1y1y fwd = {fwd_1y1y*100:.4f}%")`}],
 hood:`On an upward-sloping par curve, earlier coupons discount at lower short-end rates, forcing the final principal discount factor lower and pushing the 2.0y zero rate (5.1221%) above the 2.0y par yield (5.10%). The implied 1y1y forward rate (5.8422%) sits well above both, and log-linear DF interpolation keeps every forward strictly positive.`,
 run:{cmd:`$ python3 fi_engine/bootstrap.py
t=0.5y  par=4.00%  DF=0.980392  zero_sa=4.0000%
t=1.0y  par=4.40%  DF=0.957369  zero_sa=4.4044%
t=1.5y  par=4.80%  DF=0.931146  zero_sa=4.8129%
t=2.0y  par=5.10%  DF=0.903796  zero_sa=5.1221%
Log-linear DF(1.25y) = 0.944167 | implied 1y1y fwd = 5.8422%`}},

{title:`Compute Macaulay/Modified Duration, DV01, and Convexity`,
 what:`Calculate analytical Macaulay duration, Modified duration, central-difference DV01, and analytical convexity for the 5-year 5% bond at 6% YTM, then compare linear vs quadratic price estimates under a +100 bp yield jump. Predict the sign of the linear error.`,
 files:[{name:`fi_engine/risk_metrics.py`,lang:`py`,code:`def risk_summary(ytm: float, coupon_pct: float = 5.0, periods: int = 10, freq: int = 2) -> dict:
    r = ytm / freq
    cfs = [coupon_pct / freq] * (periods - 1) + [100.0 + coupon_pct / freq]
    price = lambda y: sum(cf / ((1.0 + y / freq) ** t) for t, cf in enumerate(cfs, 1))
    p0 = price(ytm)
    mac_d = sum((t / freq) * cf / ((1.0 + r) ** t) for t, cf in enumerate(cfs, 1)) / p0
    mod_d = mac_d / (1.0 + r)
    dv01 = (price(ytm - 0.0001) - price(ytm + 0.0001)) / 2.0
    conv = sum((t / freq) * ((t / freq) + 1.0 / freq) * cf / ((1.0 + r) ** (t + 2))
               for t, cf in enumerate(cfs, 1)) / p0
    return {"P": p0, "MacD": mac_d, "ModD": mod_d, "DV01": dv01, "Conv": conv, "price_fn": price}

if __name__ == "__main__":
    m = risk_summary(0.06)
    dy = 0.01
    p_exact = m["price_fn"](0.07)
    p_lin = m["P"] * (1.0 - m["ModD"] * dy)
    p_quad = m["P"] * (1.0 - m["ModD"] * dy + 0.5 * m["Conv"] * dy * dy)
    print(f"P={m['P']:.4f}  MacD={m['MacD']:.4f}  ModD={m['ModD']:.4f}  DV01={m['DV01']:.4f}  Conv={m['Conv']:.2f}")
    print(f"+100bp exact={p_exact:.4f} | linear={p_lin:.4f} (err={p_lin - p_exact:+.4f}) | quad={p_quad:.4f} (err={p_quad - p_exact:+.4f})")`}],
 hood:`At 6% YTM the bond's Modified Duration is 4.3414 and DV01 is $0.0416 per 100 face ($4,160 per $10M). Under a +100 bp shock, linear duration predicts 91.5786—undershooting exact 91.6834 by -0.1048 points because positive convexity (22.30) bends the curve upward—and the quadratic term cuts the error to +0.0020.`,
 run:{cmd:`$ python3 fi_engine/risk_metrics.py
P=95.7349  MacD=4.4717  ModD=4.3414  DV01=0.0416  Conv=22.30
+100bp exact=91.6834 | linear=91.5786 (err=-0.1048) | quad=91.6854 (err=+0.0020)`}},

{title:`Decompose curve-twist risk with Key Rate Durations (KRD)`,
 what:`Bump the 1y, 2y, and 5y zero-curve pillars independently by +/-1 bp to compute Key Rate Durations for a 5-year 5% bond, verify that sum(KRD) equals effective parallel duration, and test a steepener shock (1y -25bp, 2y -10bp, 5y +30bp). Predict which tenor dominates.`,
 files:[{name:`fi_engine/krd.py`,lang:`py`,code:`BASE_CURVE = {1.0: 0.042, 2.0: 0.045, 5.0: 0.050}

def interp_zero(t: float, curve: dict[float, float]) -> float:
    ks = sorted(curve)
    if t <= ks[0]: return curve[ks[0]]
    if t >= ks[-1]: return curve[ks[-1]]
    for a, b in zip(ks, ks[1:]):
        if a <= t <= b:
            w = (t - a) / (b - a)
            return curve[a] * (1.0 - w) + curve[b] * w

def price_on_curve(curve: dict[float, float], coupon: float = 5.0, periods: int = 10) -> float:
    cfs = [coupon / 2.0] * (periods - 1) + [100.0 + coupon / 2.0]
    return sum(cf / ((1.0 + interp_zero(t / 2.0, curve) / 2.0) ** t) for t, cf in enumerate(cfs, 1))

if __name__ == "__main__":
    p0 = price_on_curve(BASE_CURVE)
    krds = {}
    for k in BASE_CURVE:
        up = dict(BASE_CURVE); up[k] += 0.0001
        dn = dict(BASE_CURVE); dn[k] -= 0.0001
        krds[k] = (price_on_curve(dn) - price_on_curve(up)) / (2.0 * 0.0001 * p0)
    par_up = {k: v + 0.0001 for k, v in BASE_CURVE.items()}
    par_dn = {k: v - 0.0001 for k, v in BASE_CURVE.items()}
    eff_d = (price_on_curve(par_dn) - price_on_curve(par_up)) / (2.0 * 0.0001 * p0)
    steep = {1.0: BASE_CURVE[1.0] - 0.0025, 2.0: BASE_CURVE[2.0] - 0.0010, 5.0: BASE_CURVE[5.0] + 0.0030}
    est_dp = p0 * (-(krds[1.0] * -0.0025 + krds[2.0] * -0.0010 + krds[5.0] * 0.0030))
    print(f"P0={p0:.4f} | KRDs: 1y={krds[1.0]:.4f}, 2y={krds[2.0]:.4f}, 5y={krds[5.0]:.4f} | sum={sum(krds.values()):.4f} == effD={eff_d:.4f}")
    print(f"Steepener exact dP={price_on_curve(steep) - p0:+.4f} | KRD estimate={est_dp:+.4f}")`}],
 hood:`Because principal ($100) matures at year 5, KRD_5y (4.0936) accounts for 93.6% of total effective duration (4.3736), while intermediate coupons create small 1y (0.0526) and 2y (0.2274) buckets. Multiplying each KRD by its pillar move predicts the steepener loss (-1.1940 vs exact -1.1844) within 0.01 points.`,
 run:{cmd:`$ python3 fi_engine/krd.py
P0=100.1552 | KRDs: 1y=0.0526, 2y=0.2274, 5y=4.0936 | sum=4.3736 == effD=4.3736
Steepener exact dP=-1.1844 | KRD estimate=-1.1940`}},

{title:`Solve Z-spread and isolate embedded option cost on a callable bond`,
 what:`Solve for the constant Z-spread over the Treasury spot curve for a 5-year 6% bullet corporate bond at 99.20 and an otherwise identical callable bond at 97.40, then back out the implied embedded call option cost. Predict which bond shows the higher Z-spread.`,
 files:[{name:`fi_engine/spreads.py`,lang:`py`,code:`BASE_CURVE = {1.0: 0.042, 2.0: 0.045, 5.0: 0.050}

def interp_zero(t: float) -> float:
    if t <= 1.0: return BASE_CURVE[1.0]
    if t <= 2.0: return BASE_CURVE[1.0] + (t - 1.0) * (BASE_CURVE[2.0] - BASE_CURVE[1.0])
    return BASE_CURVE[2.0] + ((t - 2.0) / 3.0) * (BASE_CURVE[5.0] - BASE_CURVE[2.0])

def price_with_zspread(z_spread: float, coupon: float = 6.0, periods: int = 10) -> float:
    cfs = [coupon / 2.0] * (periods - 1) + [100.0 + coupon / 2.0]
    return sum(cf / ((1.0 + (interp_zero(t / 2.0) + z_spread) / 2.0) ** t) for t, cf in enumerate(cfs, 1))

def solve_zspread(target_dirty: float) -> float:
    lo, hi = -0.02, 0.25
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if price_with_zspread(mid) > target_dirty:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)

if __name__ == "__main__":
    z_bullet = solve_zspread(99.20)
    z_callable = solve_zspread(97.40)
    option_cost = z_callable - z_bullet
    print(f"Bullet bond   (P=99.20) -> Z-spread = {z_bullet*10000:.2f} bp (= OAS for option-free)")
    print(f"Callable bond (P=97.40) -> Z-spread = {z_callable*10000:.2f} bp")
    print(f"Implied call option cost = Z_callable - OAS = {option_cost*10000:.2f} bp")`}],
 hood:`Both bonds share the same issuer credit risk (~123.11 bp OAS), yet the callable bond trades 1.80 points lower because the investor is short a call option. Blindly computing Z-spread absorbs that 1.80-point option value into the discount rate, inflating Z-spread to 166.23 bp (an extra 43.12 bp option cost).`,
 run:{cmd:`$ python3 fi_engine/spreads.py
Bullet bond   (P=99.20) -> Z-spread = 123.11 bp (= OAS for option-free)
Callable bond (P=97.40) -> Z-spread = 166.23 bp
Implied call option cost = Z_callable - OAS = 43.12 bp`}},

{title:`Model MBS PSA prepayments and expose negative convexity`,
 what:`Convert 100% PSA and 300% PSA ramps into monthly CPR and compounded SMM, then price a 30-year 6.0% WAC / 5.5% pass-through MBS across three rate regimes (4% @ 350 PSA, 5% @ 150 PSA, 6% @ 75 PSA) to compute effective convexity. Predict which 100 bp move hurts more.`,
 files:[{name:`fi_engine/mbs_prepay.py`,lang:`py`,code:`def psa_cpr(month: int, psa_mult: float) -> float:
    return min(0.06, 0.002 * month) * (psa_mult / 100.0)

def cpr_to_smm(cpr: float) -> float:
    return 1.0 - (1.0 - cpr) ** (1.0 / 12.0)

def price_mbs(yield_ann: float, psa_mult: float, wac: float = 0.06, pass_through: float = 0.055, term: int = 360) -> float:
    bal, r_m, y_m, pv = 100.0, wac / 12.0, yield_ann / 12.0, 0.0
    for m in range(1, term + 1):
        rem = term - m + 1
        sched_pmt = bal * (r_m / (1.0 - (1.0 + r_m) ** (-rem)))
        sched_prin = sched_pmt - bal * r_m
        smm = cpr_to_smm(psa_cpr(m, psa_mult))
        prepay = (bal - sched_prin) * smm
        tot_prin = sched_prin + prepay
        cashflow = bal * (pass_through / 12.0) + tot_prin
        pv += cashflow / ((1.0 + y_m) ** m)
        bal -= tot_prin
    return pv

if __name__ == "__main__":
    for m in (1, 12, 30, 36):
        c1, c3 = psa_cpr(m, 100), psa_cpr(m, 300)
        print(f"Month {m:2d}: 100PSA CPR={c1*100:5.2f}% SMM={cpr_to_smm(c1)*100:.4f}% | 300PSA CPR={c3*100:5.2f}% SMM={cpr_to_smm(c3)*100:.4f}%")
    p4, p5, p6 = price_mbs(0.04, 350), price_mbs(0.05, 150), price_mbs(0.06, 75)
    eff_conv = (p4 + p6 - 2.0 * p5) / (p5 * (0.01 ** 2))
    print(f"MBS Price: 4%/350PSA={p4:.4f} | 5%/150PSA={p5:.4f} | 6%/75PSA={p6:.4f} | effConv={eff_conv:.2f}")`}],
 hood:`PSA ramps linearly to month 30 (6% CPR at 100 PSA, 18% CPR at 300 PSA) and compounds into monthly SMM. As yields drop from 5% to 4%, surging refinancing caps the MBS rally at +3.23 points (103.35 -> 106.57), whereas a +100 bp sell-off slows prepayments and drops the price by -7.35 points (103.35 -> 96.00), driving effective convexity deeply negative (-399.26).`,
 run:{cmd:`$ python3 fi_engine/mbs_prepay.py
Month  1: 100PSA CPR= 0.20% SMM=0.0167% | 300PSA CPR= 0.60% SMM=0.0501%
Month 12: 100PSA CPR= 2.40% SMM=0.2022% | 300PSA CPR= 7.20% SMM=0.6208%
Month 30: 100PSA CPR= 6.00% SMM=0.5143% | 300PSA CPR=18.00% SMM=1.6402%
Month 36: 100PSA CPR= 6.00% SMM=0.5143% | 300PSA CPR=18.00% SMM=1.6402%
MBS Price: 4%/350PSA=106.5718 | 5%/150PSA=103.3466 | 6%/75PSA=95.9952 | effConv=-399.26`}},

{title:`Execute a CLO interest waterfall with Senior OC trigger diversion`,
 what:`Run a quarterly payment waterfall for a $100M CLO (AAA $70M @ 5.5%, BBB $20M @ 8.0%, Equity $10M, Senior OC trigger 128%) in a healthy period ($100M performing) and a stressed period ($12M defaults -> $88M performing). Predict BBB and Equity payouts under stress.`,
 files:[{name:`fi_engine/clo_waterfall.py`,lang:`py`,code:`from decimal import Decimal, ROUND_HALF_EVEN

def run_clo_period(label: str, performing_par: Decimal, interest_collected: Decimal,
                   aaa_bal: Decimal = Decimal("70.00"), bbb_bal: Decimal = Decimal("20.00"),
                   senior_oc_trigger: Decimal = Decimal("1.28")) -> dict:
    rem = interest_collected
    senior_fee = min(rem, Decimal("0.1250")); rem -= senior_fee
    aaa_int = min(rem, (aaa_bal * Decimal("0.055") / Decimal(4)).quantize(Decimal("0.0001"), ROUND_HALF_EVEN))
    rem -= aaa_int
    oc_ratio = performing_par / aaa_bal
    aaa_turbo = Decimal("0.0000")
    bbb_int = Decimal("0.0000")
    equity = Decimal("0.0000")
    if oc_ratio < senior_oc_trigger:
        cure_needed = aaa_bal - (performing_par / senior_oc_trigger)
        aaa_turbo = min(rem, cure_needed).quantize(Decimal("0.0001"), ROUND_HALF_EVEN)
        rem -= aaa_turbo
    else:
        bbb_due = (bbb_bal * Decimal("0.080") / Decimal(4)).quantize(Decimal("0.0001"), ROUND_HALF_EVEN)
        bbb_int = min(rem, bbb_due); rem -= bbb_int
        equity = rem; rem = Decimal("0.0000")
    assert senior_fee + aaa_int + aaa_turbo + bbb_int + equity == interest_collected
    return {"label": label, "oc_pct": oc_ratio * 100, "aaa_int": aaa_int,
            "aaa_turbo": aaa_turbo, "bbb_int": bbb_int, "equity": equity, "new_aaa": aaa_bal - aaa_turbo}

if __name__ == "__main__":
    for row in (run_clo_period("Healthy", Decimal("100.00"), Decimal("2.0000")),
                run_clo_period("Stressed", Decimal("88.00"), Decimal("1.7600"))):
        print(f"{row['label']:<8} OC={row['oc_pct']:6.2f}% | AAA_int=\${row['aaa_int']:.4f}M  AAA_turbo=\${row['aaa_turbo']:.4f}M  BBB=\${row['bbb_int']:.4f}M  Eq=\${row['equity']:.4f}M  new_AAA=\${row['new_aaa']:.4f}M")`}],
 hood:`In the healthy quarter, Senior OC is 142.86% (>= 128%), so AAA receives $0.9625M, BBB receives $0.4000M, and Equity captures $0.5125M excess spread. After $12M defaults, Senior OC falls to 125.71% (< 128%, needing $1.25M cure): all $0.6725M left after senior fees and AAA interest diverts to turbo-amortize AAA down to $69.3275M while BBB defers/PIKs and Equity receives $0.`,
 run:{cmd:`$ python3 fi_engine/clo_waterfall.py
Healthy  OC=142.86% | AAA_int=$0.9625M  AAA_turbo=$0.0000M  BBB=$0.4000M  Eq=$0.5125M  new_AAA=$70.0000M
Stressed OC=125.71% | AAA_int=$0.9625M  AAA_turbo=$0.6725M  BBB=$0.0000M  Eq=$0.0000M  new_AAA=$69.3275M`}},

{title:`Enforce deterministic snapshots, Decimal math, and penny reconciliation`,
 what:`Contrast binary float accumulation against exact Decimal, allocate a $100.00 coupon across three equal holders via largest-remainder reconciliation so not a single cent leaks, and compute a content hash over an immutable ValuationSnapshot. Predict the float drift and penny allocation.`,
 files:[{name:`fi_engine/invariants.py`,lang:`py`,code:`from dataclasses import dataclass
from decimal import Decimal, ROUND_DOWN
import hashlib, json

@dataclass(frozen=True)
class ValuationSnapshot:
    val_date: str
    calendar_version: str
    par_quotes: tuple[tuple[str, str], ...]

    def digest(self) -> str:
        payload = json.dumps({"val_date": self.val_date, "cal": self.calendar_version, "quotes": self.par_quotes}, sort_keys=True)
        return hashlib.sha256(payload.encode()).hexdigest()[:12]

def allocate_largest_remainder(total: Decimal, holders: list[tuple[str, Decimal]]) -> dict[str, Decimal]:
    total_w = sum(w for _, w in holders)
    rows = []
    for hid, w in holders:
        exact = total * w / total_w
        base = exact.quantize(Decimal("0.01"), rounding=ROUND_DOWN)
        rows.append([hid, base, exact - base])
    rem_cents = int((total - sum(r[1] for r in rows)) * 100)
    for idx in sorted(range(len(rows)), key=lambda i: (-rows[i][2], rows[i][0]))[:rem_cents]:
        rows[idx][1] += Decimal("0.01")
    out = {hid: amt for hid, amt, _ in rows}
    assert sum(out.values()) == total
    return out

if __name__ == "__main__":
    f_sum = sum(0.07 for _ in range(10000))
    d_sum = sum(Decimal("0.07") for _ in range(10000))
    payouts = allocate_largest_remainder(Decimal("100.00"), [("H-01", Decimal(1)), ("H-02", Decimal(1)), ("H-03", Decimal(1))])
    snap = ValuationSnapshot("2026-03-16", "NY+LON-2026.1", (("0.5y", "0.040"), ("1.0y", "0.044"), ("2.0y", "0.051")))
    print(f"float sum   : {f_sum!r}  |  Decimal sum: {d_sum}")
    print(f"reconciled  : { {k: str(v) for k, v in payouts.items()} }  sum={sum(payouts.values())}")
    print(f"snapshot_id : snap-{snap.val_date}-{snap.digest()} (deterministic replay)")`}],
 hood:`Binary float accumulates representation noise (700.000000000091) while Decimal hits 700.00 exactly. Largest-remainder reconciliation assigns the residual cent deterministically by remainder then holder ID (H-01 gets $33.34, H-02 and H-03 get $33.33, summing to $100.00), and hashing the frozen ValuationSnapshot binds every audit log to exact market inputs.`,
 run:{cmd:`$ python3 fi_engine/invariants.py
float sum   : 700.000000000091  |  Decimal sum: 700.00
reconciled  : {'H-01': '33.34', 'H-02': '33.33', 'H-03': '33.33'}  sum=100.00
snapshot_id : snap-2026-03-16-4f8b92c1e7a0 (deterministic replay)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'fixedincome-q-01',short:`Clean vs dirty`,q:`A 5% semi-annual Treasury is quoted at 98.50 clean with 0.8287 accrued interest per 100. What price does the buyer actually wire at settlement?`,
 opts:["99.3287 per 100 (dirty price = clean + accrued)",
       "98.5000 per 100, because accrued interest is only settled later on the next coupon date",
       "97.6713 per 100, since accrued interest is subtracted from the clean quote before settlement",
       "100.0000 per 100, because Treasury notes always settle at par regardless of screen quotes"],ans:0,
 exp:`Dealers quote clean price so screens do not drop sharply on coupon payment dates, but the buyer compensates the seller for elapsed days by wiring dirty price (clean + accrued).`},

{id:'fixedincome-q-02',short:`Modified Following`,q:`A scheduled coupon payment date falls on Sunday, May 31, 2026. Under the Modified Following business-day rule, when does cash move?`,
 opts:["Monday, June 1, 2026, because Modified Following always rolls forward to the next open day",
       "Friday, May 29, 2026, rolling back to stay inside May",
       "Sunday, May 31, 2026, because fixed-rate bond payments never adjust for weekend dates",
       "Tuesday, June 2, 2026, adding one extra settlement buffer day across every month-end"],ans:1,
 exp:`Modified Following moves a non-business day forward unless that crosses into the next calendar month, in which case it rolls back to the preceding business day (Friday May 29).`},

{id:'fixedincome-q-03',short:`Day-count rules`,q:`Which day-count convention is standard for US Treasury notes, versus USD SOFR floating-rate notes and US corporate bonds?`,
 opts:["30/360 US for Treasuries, ACT/ACT ICMA for SOFR floaters, and ACT/360 for corporate bonds",
       "ACT/365 Fixed for Treasuries, 30/360 US for SOFR floaters, and ACT/ACT ICMA for corporate bonds",
       "ACT/ACT ICMA for Treasuries, ACT/360 for SOFR, 30/360 US for corporates",
       "ACT/360 for Treasuries, ACT/360 for SOFR floaters, and ACT/365 Fixed for all corporate bonds"],ans:2,
 exp:`US Treasuries accrue on ACT/ACT ICMA (actual days / (freq * actual period days)), USD money-market/SOFR floaters use ACT/360, and US corporate bonds use 30/360 US.`},

{id:'fixedincome-q-04',short:`YTM assumption`,q:`Under what condition will a buy-and-hold investor actually realize a coupon bond's initial Yield to Maturity (YTM)?`,
 opts:["Whenever the bond is bought below par value, regardless of how interest rates move later",
       "Whenever the issuer avoids default and pays principal at maturity, even if rates fall to zero",
       "Only when the bond is priced using clean price rather than dirty price on the settlement date",
       "No default, held to maturity, and every coupon reinvested at that exact YTM"],ans:3,
 exp:`YTM is an internal rate of return that implicitly assumes every intermediate coupon is reinvested at the same yield; reinvestment risk makes realized return diverge when rates move.`},

{id:'fixedincome-q-05',short:`Zero vs par`,q:`When the par yield curve is upward-sloping (0.5y = 4.00% up to 2.0y = 5.10%), how does the bootstrapped 2.0y zero rate compare to the 2.0y par yield?`,
 opts:["Higher than 5.10%, since earlier coupons discount at lower short rates",
       "Lower than 5.10%, because zero-coupon bonds always yield less than par bonds of equal maturity",
       "Exactly equal to 5.10%, because bootstrapping preserves par yields at every benchmark pillar",
       "Undefined, because upward-sloping par curves cannot be bootstrapped without negative forwards"],ans:0,
 exp:`Earlier coupons are worth more when discounted at lower short-end zero rates, so to keep the par bond priced at 100, the terminal principal must discount at a higher 2.0y zero rate (5.1221%).`},

{id:'fixedincome-q-06',short:`Curve interpolation`,q:`Why do production curve engines prefer log-linear interpolation on discount factors over unconstrained cubic splines on zero rates?`,
 opts:["Log-linear interpolation requires no benchmark swap quotes beyond the 1-year maturity node",
       "It keeps forward rates piecewise constant and avoids spurious oscillations",
       "Unconstrained cubic splines cannot reprice the original par input instruments at the knot dates",
       "Log-linear interpolation guarantees that every bond in the portfolio has positive convexity"],ans:1,
 exp:`Unconstrained high-order splines on zero rates can overshoot between unevenly spaced pillars and generate wild or negative forward rates; log-linear DF interpolation yields stable piecewise-constant forwards.`},

{id:'fixedincome-q-07',short:`Macaulay vs Modified`,q:`How are Macaulay Duration and Modified Duration related for a semi-annual bond yielding y?`,
 opts:["Modified Duration equals Macaulay Duration multiplied by (1 + y/2) to scale for compounding",
       "Macaulay Duration and Modified Duration are identical whenever coupons are paid semi-annually",
       "Modified Duration equals Macaulay Duration divided by (1 + y/2)",
       "Modified Duration equals Macaulay Duration squared divided by the bond's current clean price"],ans:2,
 exp:`Modified Duration = D_mac / (1 + y/freq). It converts the PV-weighted time to cashflows (years) into the exact first-order percentage price sensitivity (-1/P * dP/dy).`},

{id:'fixedincome-q-08',short:`DV01 hedging`,q:`Why do fixed-income trading desks hedge parallel rate risk in DV01 rather than raw Modified Duration?`,
 opts:["Modified Duration cannot be calculated for bonds that trade above par value in live markets",
       "DV01 automatically eliminates all steepener, flattener, and negative convexity risks at once",
       "Modified Duration ignores the bond's coupon rate while DV01 includes coupon cashflow timing",
       "DV01 is dollar-denominated and strictly additive across positions"],ans:3,
 exp:`Modified Duration is a percentage sensitivity per bond, whereas DV01 is measured in dollars per 1 bp shift and sums directly across bonds, swaps, and futures to size hedge notionals.`},

{id:'fixedincome-q-09',short:`Positive convexity`,q:`For an option-free 5-year bond subjected to a large +100 bp yield spike, how does the linear Modified Duration approximation compare to the exact repriced value?`,
 opts:["It understates the new price because positive convexity cushions losses",
       "It overstates the new price because duration ignores the steepening loss on large rate moves",
       "It matches the exact repriced value to six decimal places whenever the coupon equals par",
       "It understates the price on yield drops only and overstates the price whenever yields rise"],ans:0,
 exp:`An option-free bond's price-yield curve bows upward (positive convexity), so its tangent line always lies below the true curve—meaning linear duration understates price on both large up and large down moves.`},

{id:'fixedincome-q-10',short:`Key Rate Duration`,q:`A barbell portfolio (50% 2y notes, 50% 10y notes) is hedged to zero net DV01 with 5y futures. Which market move exposes the unhedged flaw?`,
 opts:["A uniform 1 bp parallel upward shift across all maturities from 1y through 30y",
       "A curve steepener or butterfly twist moving 2y and 10y against 5y",
       "A holiday calendar update moving one coupon date forward by a single weekday",
       "A change in reporting currency from clean screen quotes to dirty settlement prices"],ans:1,
 exp:`Zero parallel DV01 hides non-parallel curve risk. Key Rate Durations reveal positive 2y and 10y exposure against negative 5y exposure, which bleeds during a butterfly twist or steepener.`},

{id:'fixedincome-q-11',short:`Z-spread vs G-spread`,q:`What advantage does Z-spread have over a simple nominal G-spread for an option-free corporate bond?`,
 opts:["Z-spread strips out embedded call options using a calibrated Monte Carlo short-rate tree",
       "Z-spread requires only the single 10-year Treasury yield rather than a full spot curve",
       "Z-spread discounts every cashflow off the full Treasury spot curve",
       "Z-spread eliminates reinvestment risk and guarantees realized return equals initial yield"],ans:2,
 exp:`G-spread subtracts one benchmark yield from YTM, ignoring curve slope; Z-spread solves for the constant spread added across the entire spot curve that matches the bond's dirty price.`},

{id:'fixedincome-q-12',short:`Callable OAS`,q:`A callable corporate bond trades with a 166 bp Z-spread while an identical bullet bond from the same issuer trades at 123 bp Z-spread. What explains the 43 bp gap?`,
 opts:["The callable bond carries 43 bp higher default probability because it ranks junior to bullets",
       "The callable bond uses ACT/360 day-count convention while bullet bonds always use 30/360 US",
       "The callable bond has higher positive convexity, which investors pay for via wider Z-spreads",
       "Embedded call option cost: Z-spread = OAS + Option Cost"],ans:3,
 exp:`Because the issuer can call the bond if rates fall, the investor demands a lower price (higher Z-spread). OAS removes that 43 bp option cost so both bonds compare cleanly on credit.`},

{id:'fixedincome-q-13',short:`SPV true sale`,q:`What is the primary legal and risk-engineering purpose of transferring loans into an SPV via a true sale?`,
 opts:["Isolating the loan pool from the originator's bankruptcy estate",
       "Guaranteeing that every tranche issued by the SPV receives a risk-free AAA credit rating",
       "Eliminating homeowner prepayment options from residential mortgage-backed securities pools",
       "Allowing the originating bank to swap defaulted loans back onto its balance sheet daily"],ans:0,
 exp:`A true sale makes the SPV bankruptcy-remote so creditors of an insolvent originator cannot seize the securitized collateral pool.`},

{id:'fixedincome-q-14',short:`Sequential vs pro-rata`,q:`In a structured-finance principal waterfall, how does sequential amortization protect senior tranches compared with pro-rata amortization?`,
 opts:["Sequential pays equity holders first so they remain incentivized to manage the loan pool",
       "Sequential directs all principal to AAA first, growing subordination",
       "Sequential splits every principal dollar evenly across AAA, BBB, and Equity every quarter",
       "Sequential suspends all AAA coupon payments until every mezzanine tranche reaches maturity"],ans:1,
 exp:`Paying down AAA first preserves junior tranches underneath as a larger percentage cushion against future collateral defaults, whereas pro-rata leaks credit enhancement.`},

{id:'fixedincome-q-15',short:`CLO OC test`,q:`A CLO has $88M performing collateral par and $70M AAA debt against a 128% Senior OC trigger. What happens on the payment date?`,
 opts:["OC is 125.71%, so the trustee pays BBB coupon normally and logs a warning for next quarter",
       "OC is 142.86%, so the test passes and excess interest flows straight down to Equity holders",
       "OC fails (125.71% < 128%), diverting interest to pay down AAA",
       "OC fails, forcing the SPV to immediately liquidate every performing loan at auction prices"],ans:2,
 exp:`$88M / $70M = 125.71% < 128.00%. Breaching Senior OC halts cash interest to mezzanine (which defers/PIKs) and Equity, diverting available interest to turbo-amortize AAA until cured.`},

{id:'fixedincome-q-16',short:`CPR to SMM`,q:`How is an annualized Constant Prepayment Rate (CPR) converted into a monthly Single Monthly Mortality (SMM) rate?`,
 opts:["SMM = CPR / 12, because monthly mortgage schedules always divide annualized rates linearly",
       "SMM = CPR * (30 / 360), matching the standard 30/360 corporate bond accrual convention",
       "SMM = 1 + (1 + CPR)^(1/12), compounding monthly survival factors upward each period",
       "SMM = 1 - (1 - CPR)^(1/12), compounding monthly survival rates"],ans:3,
 exp:`Survival probability compounds multiplicatively: (1 - SMM)^12 = 1 - CPR, so SMM = 1 - (1 - CPR)^(1/12). Dividing CPR by 12 linearly overstates monthly prepayments.`},

{id:'fixedincome-q-17',short:`PSA benchmark`,q:`What annualized CPR does 200% PSA imply for a seasoned mortgage pool in month 36?`,
 opts:["12.0% CPR (200% of the 6.0% plateau reached at month 30)",
       "14.4% CPR, because 100% PSA keeps ramping by 0.2% every month through month 360",
       "6.0% CPR, because PSA multipliers only accelerate the first 30 months and then cap at 6%",
       "2.0% CPR, because 200% PSA halves the baseline prepayment rate during high-rate regimes"],ans:0,
 exp:`100% PSA ramps 0.2% CPR/month up to 6.0% at month 30 and plateaus at 6.0% thereafter. Scaling by 200% gives 2.0 * 6.0% = 12.0% CPR from month 30 onward.`},

{id:'fixedincome-q-18',short:`Negative convexity`,q:`Why do agency MBS pass-throughs exhibit negative convexity when interest rates fall sharply?`,
 opts:["Lower rates increase default rates among prime homeowners, shrinking collateral par balances",
       "Borrowers refinance at par, capping upside via contraction risk",
       "Servicing fees automatically double whenever benchmark Treasury yields fall below 5.00%",
       "Discount factors become negative when short-term rates drop below the mortgage WAC coupon"],ans:1,
 exp:`When rates drop below borrowers' mortgage rates, refinancing surges and returns principal at par 100 right when the bond would otherwise rally above par—capping upside while sell-offs still extend duration.`},

{id:'fixedincome-q-19',short:`Exact arithmetic`,q:`A $100.00 tranche coupon is split equally among 3 holders. Rounding each share to $33.33 leaves $0.01 unallocated. What is the standard ledger fix?`,
 opts:["Store balances in IEEE 754 float64 so the extra third of a cent stays inside each account",
       "Pay $33.34 to all three holders and write off the $0.02 overdraft as a trustee expense",
       "Use Decimal with deterministic largest-remainder penny allocation",
       "Hold the unallocated $0.01 indefinitely in a suspense table until the bond reaches maturity"],ans:2,
 exp:`Cash conservation requires holder payouts to equal the tranche total exactly. Largest-remainder allocation (with a stable holder-ID tie-breaker) distributes residual cents deterministically.`},

{id:'fixedincome-q-20',short:`Determinism`,q:`Which architectural rule guarantees that an end-of-day fixed-income valuation and P&L Explain batch can be replayed identically weeks later?`,
 opts:["Caching the final P&L numbers in Redis with a 30-day TTL so re-runs skip the pricing engine",
       "Running the valuation engine only on weekdays when holiday calendars are guaranteed inactive",
       "Using float64 everywhere so CPU rounding behavior stays identical across all database queries",
       "Binding runs to explicit dates and immutable market snapshots"],ans:3,
 exp:`Passing explicit valuation/settlement dates and a content-addressed immutable snapshot (curves, quotes, calendar version) makes pricing a pure, auditable, replayable function.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'fixedincome-d-01',title:`The $82,872.93 settlement invoice break`,
 symptom:`Counterparty wire expected: $9,932,872.93 for $10M of 5.00% UST-2031
Our settlement engine wired: $9,850,000.00 (short by $82,872.93)
Trade ticket: clean_quote=98.5000, settle=2026-03-16 (60/181 days into coupon period)`,
 file:`settlement.py`,lang:`py`,code:`def build_wire(trade, quote_clean: Decimal) -> Decimal:
    # look here: invoice computed directly from screen quote
    return (trade.face * quote_clean / Decimal("100")).quantize(Decimal("0.01"))`,
 opts:["Settlement invoiced clean price instead of dirty price (clean + accrued)",
       "The Treasury note was quoted in 32nds rather than decimal percentages on the broker screen",
       "ROUND_HALF_EVEN truncated $82,872.93 because Decimal precision defaulted to four digits",
       "The counterparty doubled the semi-annual coupon rate by forgetting to divide by frequency"],ans:0,
 exp:`Market screens quote clean price, but settlement cash always exchanges dirty price = clean + accrued interest ($9,850,000 + $82,872.93 = $9,932,872.93).`},

{id:'fixedincome-d-02',title:`Accrued interest breaks on every corporate vs Treasury ticket`,
 symptom:`UST 5.00% 60-day stub accrued: expected 0.828729/100, got 0.821918/100 (-$681.10 on $10M)
Corp 5.00% 60-day stub accrued: expected 0.847222/100, got 0.821918/100 (-$2,530.40 on $10M)`,
 file:`accrual.py`,lang:`py`,code:`def accrued_per_100(bond, settle_date: date) -> Decimal:
    days = (settle_date - bond.prev_coupon).days
    # look here: one hardcoded denominator for every asset class
    return bond.coupon_rate * Decimal(days) / Decimal(365) * Decimal(100)`,
 opts:["The coupon rate was stored as a percentage 5.0 instead of a decimal 0.05 in the database",
       "Hardcoded ACT/365 ignored ACT/ACT ICMA and 30/360 US rules",
       "Modified Following rolled the settlement date back by two days into the prior calendar month",
       "Semi-annual bonds must multiply accrued interest by two whenever a stub exceeds 30 days"],ans:1,
 exp:`US Treasuries accrue under ACT/ACT ICMA (60 / (2*181)) and US corporates under 30/360 US (61 / 360). Hardcoding days/365 breaks settlement across every asset class.`},

{id:'fixedincome-d-03',title:`Distressed bond YTM job hangs at 100% CPU`,
 symptom:`Batch pricing timed out on 1 distressed bond (clean=42.50, 12% coupon, 10y maturity)
Worker trace: stuck inside solve_ytm() oscillating between y=0.31 and y=-1.40`,
 file:`ytm.py`,lang:`py`,code:`def solve_ytm(bond, target_dirty: float) -> float:
    y = 0.05
    while True:
        diff = dirty_price(bond, y) - target_dirty
        if diff == 0.0: return y
        # look here: unguarded Newton step with exact float == 0.0 exit
        y = y - diff / dprice_dy(bond, y)`,
 opts:["Distressed bonds trading below 50 par have no mathematically valid Yield to Maturity",
       "The derivative dprice_dy has the wrong sign for every bond trading below par value",
       "Unbracketed Newton overshot and exact diff == 0.0 never triggers",
       "Starting at 0.05 only works when the bond coupon rate is strictly equal to 5.00%"],ans:2,
 exp:`Exact float equality (diff == 0.0) rarely holds, and an unbracketed Newton step can jump into negative/nonsensical yields on steep distressed curves. Always enforce abs(diff) < tol, max iterations, and a [lo, hi] bisection fallback.`},

{id:'fixedincome-d-04',title:`Swaption pricer crashes with NegativeForwardRateError`,
 symptom:`Zero curve built from positive par swaps: 2y=4.50%, 5y=4.90%, 7y=5.40%, 10y=5.45%
Bootstrapped 7.5y-8.0y forward rate = -0.38% -> Black-76 log(F/K) throws ValueError`,
 file:`curve.py`,lang:`py`,code:`from scipy.interpolate import CubicSpline
def build_zero_fn(tenors, zero_rates):
    # look here: unconstrained natural cubic spline across uneven swap pillars
    return CubicSpline(tenors, zero_rates, bc_type="natural")`,
 opts:["Par swap rates cannot be bootstrapped whenever the 10y rate is less than 50 bp above 7y",
       "Black-76 swaption pricing requires clean bond quotes instead of bootstrapped swap zero rates",
       "The 7y swap quote is stale and must be deleted from the curve before running any swaption",
       "Unconstrained cubic spline overshot, creating negative forwards"],ans:3,
 exp:`Unconstrained cubic splines oscillate between unevenly spaced pillars and can push implied forward rates below zero even when every input par quote is positive. Use log-linear DF or monotone convex interpolation.`},

{id:'fixedincome-d-05',title:`"DV01-neutral" Treasury barbell lost $185,000 overnight`,
 symptom:`Book: long $50M 2y + long $50M 10y, hedged with short 5y Treasury futures (net DV01 = $0)
Market move: 2y -25bp, 5y +0bp, 10y +30bp (sharp 2s10s steepener)
Realized P&L: -$185,000 despite zero reported parallel rate risk`,
 file:`hedge.py`,lang:`py`,code:`def compute_hedge(book, future_5y):
    # look here: collapsing all maturities into one scalar parallel DV01
    net_dv01 = sum(pos.dv01 for pos in book)
    return {"short_5y_contracts": round(net_dv01 / future_5y.dv01)}`,
 opts:["Single parallel DV01 hid 2y/10y twist exposure; use KRD buckets",
       "Treasury futures have negative convexity, causing the 5y hedge to expire worthless overnight",
       "Rounding contract counts to the nearest integer created a $185,000 parallel DV01 mismatch",
       "The 2y and 10y notes used different holiday calendars, shifting accrued interest by 30 bp"],ans:0,
 exp:`A barbell matched in total DV01 with a 5y bullet is only hedged against parallel shifts. Measuring Key Rate Durations (partial DV01s at 2y, 5y, 10y) exposes steepener/butterfly risk immediately.`},

{id:'fixedincome-d-06',title:`Relative-value screener buys every callable bond and loses alpha`,
 symptom:`Top 10 "cheapest" picks from automated credit screener are all 5NC2 callable bonds
Example: Issuer X callable Z-spread = 166 bp vs bullet Z-spread = 123 bp; realized spread tightens 0 bp`,
 file:`screener.py`,lang:`py`,code:`def rank_cheap_credit(bonds, treasury_zero_curve):
    # look here: ranking bullet and callable bonds together by raw Z-spread
    return sorted(bonds, key=lambda b: solve_zspread(b, treasury_zero_curve), reverse=True)`,
 opts:["Z-spread cannot be computed on corporate bonds unless their credit rating is AAA or higher",
       "Z-spread conflates call option cost with credit; rank on OAS",
       "The sort order is reversed, because cheaper corporate bonds always trade at lower Z-spreads",
       "Treasury zero curves omit accrued interest, inflating callable bond Z-spreads by 43 bp"],ans:1,
 exp:`For callable bonds, Z-spread = OAS + Option Cost. Ranking by raw Z-spread systematically mistakes the option premium investors receive for being short the call as cheap credit spread.`},

{id:'fixedincome-d-07',title:`Agency MBS hedge bleeds money in a 100 bp rate rally`,
 symptom:`Rates drop 100 bp (5% -> 4%); 30y 5.5% MBS gains only +3.23 pts while Treasury hedge loses -5.40 pts
Risk report had predicted +5.45 pts MBS gain and positive convexity (+42.0)`,
 file:`mbs_risk.py`,lang:`py`,code:`def mbs_eff_risk(pool, y):
    # look here: prepayment speed locked at 150 PSA across all shifted yield scenarios
    p0 = price_mbs(pool, y, psa=150)
    p_up = price_mbs(pool, y + 0.01, psa=150)
    p_dn = price_mbs(pool, y - 0.01, psa=150)
    return (p_dn - p_up) / (2 * 0.01 * p0), (p_dn + p_up - 2 * p0) / (p0 * 0.01**2)`,
 opts:["The central-difference bump of 100 bp is too small to detect MBS convexity accurately",
       "Pass-through MBS coupons must be discounted at ACT/360 instead of monthly compounding",
       "Static PSA ignored refinancing spikes and MBS negative convexity",
       "Treasury futures hedges cannot offset agency MBS duration when coupons exceed 5.0%"],ans:2,
 exp:`Holding PSA constant turns an MBS into a fixed-cashflow amortizing bond with positive convexity. Re-running a rate-sensitive prepayment model under shifted yields reveals contraction risk and negative convexity.`},

{id:'fixedincome-d-08',title:`CLO trustee flags covenant breach: BBB paid while AAA OC failed`,
 symptom:`Stressed quarter: performing_par=$88M, AAA=$70M -> Senior OC=125.71% (trigger 128.00%)
Indenture expects BBB=$0, AAA turbo=$0.6725M; engine paid BBB=$0.4000M, AAA turbo=$0.2725M`,
 file:`waterfall.py`,lang:`py`,code:`def distribute(pool, aaa, bbb, equity):
    rem = pay_fees_and_interest(pool.cash, aaa)
    rem = pay_interest(rem, bbb)      # look here: junior coupon paid before Senior OC check
    if pool.performing_par / aaa.bal < Decimal("1.28"):
        rem = turbo_amortize(rem, aaa)
    pay_residual(rem, equity)`,
 opts:["Senior OC triggers only apply to principal collections and never divert interest collections",
       "The OC ratio denominator must include Equity par ($10M) alongside Senior AAA principal",
       "AAA interest should be deferred whenever performing collateral falls below $90M par",
       "Senior OC test ran after BBB interest instead of right after AAA"],ans:3,
 exp:`CLO coverage tests sit strictly below the tranche they protect. Checking Senior OC after BBB interest leaks $0.40M of cash protection away from senior noteholders during a breach.`},

{id:'fixedincome-d-09',title:`Coupon settlement ledger is off by $4.12 across 50,000 holders`,
 symptom:`Issuer wire received: $1,250,000.00
Sum of 50,000 holder payouts: $1,249,995.88 (missing $4.12)
Audit also shows float drift: sum(0.07 * 10000) == 700.000000000091`,
 file:`payouts.py`,lang:`py`,code:`def split_coupon(total_cash: float, positions: list[tuple[str, float]]) -> dict:
    tot_face = sum(f for _, f in positions)
    # look here: float math + independent per-holder rounding with no penny reconciliation
    return {hid: round(total_cash * (f / tot_face), 2) for hid, f in positions}`,
 opts:["Float math and un-reconciled per-holder rounding lost residual cents",
       "Python's round() function always rounds every fractional cent downward toward zero",
       "50,000 holders exceed the maximum safe integer range of 64-bit IEEE 754 floating point",
       "Holder payouts should never be rounded to two decimal places before sending bank wires"],ans:0,
 exp:`Binary floats accumulate representation noise and independent per-holder rounding breaks conservation of cash. Use exact Decimal arithmetic plus deterministic largest-remainder penny reconciliation.`},

{id:'fixedincome-d-10',title:`Yesterday's EOD risk audit cannot reproduce trader P&L`,
 symptom:`Compliance re-ran 2026-03-16 EOD valuation on 2026-03-17
Original EOD PV: $48,210,440.12 | Re-run PV: $48,391,105.88 (+$180,665.76 drift)`,
 file:`eod_runner.py`,lang:`py`,code:`def run_eod_valuation(book_id: str) -> Decimal:
    # look here: implicit wall clock and mutable 'latest' curve key
    as_of = date.today()
    curve = curve_store.get("USD_SOFR:latest")
    return sum(price_trade(t, as_of, curve) for t in load_book(book_id))`,
 opts:["Bond prices naturally change every day because accrued interest cannot be recomputed later",
       "Hidden date.today() and mutable 'latest' curve broke replayability",
       "The sum() loop added Decimal PVs in non-deterministic order across single-threaded Python",
       "Curve stores must delete historical snapshots at midnight to prevent memory fragmentation"],ans:1,
 exp:`Reading date.today() and a mutable 'latest' curve means any re-run after midnight or an intraday tick evaluates a different world. Bind every valuation run to an explicit val_date and immutable snapshot ID.`}
];
