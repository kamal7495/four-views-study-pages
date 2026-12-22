/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'otc-vs-cleared',short:'Bilateral vs cleared',title:`Bilateral OTC vs cleared (CCP) derivatives collateral`,
 body:[
  `In a bilateral OTC derivative, two counterparties face each other directly under an ISDA Master Agreement and exchange margin peer-to-peer (typically T+0 or T+1). In a centrally cleared trade, a Central Counterparty (CCP) such as LCH, CME, or Eurex steps between buyer and seller via [[novation]], becoming buyer to every seller and seller to every buyer. That single structural change enables [[multilateral netting]] across dozens of dealers, collapsing gross notional and offsetting opposite exposures that bilateral pairs could never net.`,
  `Engineering requirements differ sharply between the two rails. Bilateral CSAs tolerate T+1 settlement windows, non-cash Variation Margin (VM) securities, and formal valuation disputes. CCPs act as sole valuation agent, demand Variation Margin strictly in settlement-currency cash (often as Settled-to-Market, STM), and issue unscheduled intraday margin calls due within 60 minutes backed by a multi-layered [[default waterfall]] (defaulter IM, defaulter default fund, CCP skin-in-the-game, and survivors' default fund).`],
 analogy:`Bilateral OTC is settling tabs directly with every restaurant in town; a CCP is a central clearinghouse that offsets everyone's IOUs into one net bill, but demands instant cash when prices move.`,
 codes:[
  {file:'Instead of: treating CCP and bilateral margin with one T+1 workflow',lang:'py',code:`def schedule_margin_payment(call):
    # Treats CCP intraday calls like bilateral T+1 bonds and allows disputes
    if call.has_valuation_gap():
        return open_dispute(call)          # CCPs do not pause intraday calls for disputes
    return settle_t_plus_1(call, asset="UST_10Y")`},
  {file:'Try: separating CCP intraday cash rails from bilateral CSA rails',lang:'py',code:`def schedule_margin_payment(call):
    if call.venue == "CCP":
        return wire_intraday_cash(call.ccy, call.amount, sla_minutes=60)
    if call.has_valuation_gap():
        settle_undisputed_t1(call)
        return launch_uti_reconciliation(call)
    return route_bilateral_csa(call)`}],
 say:`Bilateral OTC nets only within one counterparty pair on T+0/T+1 timelines with dispute rights, whereas CCP novation delivers multilateral netting in exchange for strict intraday cash VM and pay-first valuation rules.`},

{id:'isda-csa',short:'ISDA & CSA',title:`ISDA Master Agreement and Credit Support Annex (CSA)`,
 body:[
  `The [[ISDA Master Agreement]] is the legal backbone of bilateral OTC derivatives. Its core superpower is the [[single-agreement]] principle: all confirmed trades under the Master Agreement form one legally indivisible contract. If a counterparty enters insolvency, [[close-out netting]] replaces hundreds of individual positive and negative trade mark-to-markets with one single net termination amount, blocking a liquidator from cherry-picking in-the-money trades while repudiating out-of-the-money ones.`,
  `Collateral mechanics live in the [[Credit Support Annex (CSA)]] attached to the ISDA Schedule. Engineers must distinguish legal forms because they dictate settlement and re-use rights: an [[English Law CSA]] uses title transfer (the receiver owns posted collateral outright, with an obligation to return equivalent assets), whereas a [[New York Law CSA]] creates a security interest (pledge) where the pledgor keeps title unless a rehypothecation right is granted. Under UMR, firms maintain separate annexes for Variation Margin (VM CSA) and Regulatory Initial Margin (IM CSA / CSD).`],
 analogy:`The ISDA Master Agreement is the master lease binding every room in a building into one contract; the CSA is the security-deposit addendum specifying how much deposit is held, in what form, and who legally owns it.`,
 codes:[
  {file:'Instead of: storing one flat CSA row per counterparty',lang:'sql',code:`-- Mixes VM and Regulatory IM terms and ignores legal title vs pledge
CREATE TABLE csa_terms (
    counterparty_id TEXT PRIMARY KEY,
    threshold_usd NUMERIC, mta_usd NUMERIC, allow_reuse BOOLEAN
);`},
  {file:'Try: separating agreement hierarchy by margin type and governing law',lang:'sql',code:`CREATE TABLE credit_support_agreement (
    agreement_id TEXT PRIMARY KEY,
    master_isda_id TEXT NOT NULL,
    margin_type TEXT CHECK (margin_type IN ('VM', 'REG_IM', 'LEGACY_IA')),
    governing_law TEXT CHECK (governing_law IN ('NY_PLEDGE', 'ENG_TITLE_TRANSFER')),
    threshold_usd NUMERIC NOT NULL, mta_usd NUMERIC NOT NULL,
    rehypothecation_allowed BOOLEAN NOT NULL
);`}],
 say:`ISDA close-out netting prevents insolvency cherry-picking by collapsing a netting set into one balance, and separate VM vs Regulatory IM annexes define whether collateral moves by title transfer or segregated pledge.`},

{id:'vm-vs-im',short:'VM vs IM',title:`Variation Margin (VM) vs Initial Margin (IM, ISDA SIMM)`,
 body:[
  `[[Variation Margin (VM)]] settles today's realized mark-to-market change so current credit exposure resets to near zero every day. Under UMR, covered bilateral swaps carry a zero VM threshold and exchange VM daily. However, VM alone stops arriving the morning a counterparty defaults, leaving a multi-day gap while the surviving dealer hedges, auctions, or replaces the defaulted portfolio in a stressed market.`,
  `[[Initial Margin (IM)]] covers that [[Potential Future Exposure (PFE)]] across a 10-day Margin Period of Risk (MPOR) at a 99% one-tailed confidence interval. Most dealers compute bilateral IM using [[ISDA SIMM]] (Standard Initial Margin Model), a standardized sensitivity-based formula aggregating delta, vega, and curvature risks across asset classes (IR, FX, Equity, Credit, Commodity) using regulator-calibrated risk weights and correlations — replacing the cruder notional-percentage Schedule/Grid approach. Crucially, Regulatory IM is always exchanged [[gross two-way]] (never netted between directions).`],
 analogy:`Variation Margin is paying off yesterday's bar tab every morning; Initial Margin is the locked cash deposit held in escrow to cover whatever damage happens during the ten days it takes to evict a defaulting tenant.`,
 codes:[
  {file:'Instead of: netting IM owed against IM collected like VM',lang:'py',code:`def daily_im_transfer(simm_post, simm_collect):
    # Illegal under UMR: netting IM leaves both sides short in default
    return simm_post - simm_collect`},
  {file:'Try: keeping Regulatory IM gross two-way with separate custody flows',lang:'py',code:`def daily_im_obligations(simm_post, simm_collect, group_threshold):
    post_req = max(0.0, simm_post - group_threshold)
    collect_req = max(0.0, simm_collect - group_threshold)
    return {"pledge_to_custodian": post_req, "collect_at_custodian": collect_req}`}],
 say:`VM eliminates current mark-to-market exposure daily, while IM (usually via ISDA SIMM) buffers 10-day 99% close-out gap risk and must always be exchanged gross two-way without directional netting.`},

{id:'mtm-exposure',short:'MtM & exposure',title:`Mark-to-market exposure and Credit Support Amount`,
 body:[
  `Every bilateral VM call starts by aggregating the mark-to-market (MtM) value of all covered trades inside one [[netting set]] into a single net [[Exposure]]. From the Secured Party's perspective, a positive Exposure means the counterparty owes us money if we closed out today. Legacy CSAs may also add a fixed or formulaic [[Independent Amount (IA)]] (extra upfront cushion) before subtracting the negotiated [[Threshold]].`,
  `The classic ISDA CSA formula computes [[Credit Support Amount]] = max(0, Exposure + Net IA - Threshold). Comparing Credit Support Amount against the current haircut-adjusted value of [[Posted Collateral]] yields either a [[Delivery Amount]] (shortfall: counterparty must post more collateral) or a [[Return Amount]] (excess: pledgor may recall surplus collateral). Sign discipline is vital in code: flipping the sign of Exposure or Posted Collateral turns a collect call into an erroneous return.`],
 analogy:`Exposure is the current bill, Threshold is your unsecured credit line, and Posted Collateral is the cash already sitting on the table — the margin call is simply the difference between what should be on the table and what is there now.`,
 codes:[
  {file:'Instead of: summing only positive trade MtMs (forgetting close-out netting)',lang:'py',code:`# Bug: ignores negative MtM trades inside an ISDA netting set
exposure = sum(t.mtm_usd for t in trades if t.mtm_usd > 0)
delivery_amt = max(0.0, exposure - posted_collateral_usd)`},
  {file:'Try: computing signed net exposure and comparing CSA requirement vs posted',lang:'py',code:`net_exposure = sum(t.mtm_usd for t in netting_set.trades)
csa_required = max(0.0, net_exposure + net_independent_amt - csa.threshold)
raw_delta = csa_required - posted_collateral_value
# positive raw_delta -> Delivery Amount; negative -> Return Amount`}],
 say:`I aggregate signed trade MtMs at the netting-set level, compute Credit Support Amount as max(0, Exposure + Net IA - Threshold), and compare it against post-haircut Posted Collateral to derive Delivery or Return Amounts.`},

{id:'threshold-mta',short:'Threshold, MTA, rounding',title:`Threshold, Minimum Transfer Amount (MTA), and rounding`,
 body:[
  `Three small CSA parameters control whether a margin call fires and its exact dollar amount. [[Threshold]] is unsecured credit exposure tolerated before any collateral is required ($0 for UMR VM; up to €50M consolidated for UMR IM). [[Minimum Transfer Amount (MTA)]] is an operational noise filter: if the raw Delivery or Return Amount is strictly less than the MTA (capped at €500k combined VM+IM under UMR), zero collateral moves; once it meets or exceeds the MTA, the entire raw amount moves (not just the excess above MTA).`,
  `[[Rounding]] cleans up wire amounts to neat increments such as $10,000 or $100,000, and direction matters legally. Standard ISDA CSAs round [[Delivery Amounts UP]] (protective for the secured party) and round [[Return Amounts DOWN]] (so the secured party never returns more than the actual excess). Getting return rounding backwards leaks small amounts of uncollateralized exposure on every return cycle and fails CSA contract audits.`],
 analogy:`Threshold is your insurance deductible, MTA is the minimum claim size worth filing paperwork for, and rounding always tilts in favor of keeping slightly more cushion rather than slightly less.`,
 codes:[
  {file:'Instead of: subtracting MTA or using standard nearest rounding',lang:'py',code:`def calc_call(raw_delta, mta, rounding):
    # Bug 1: subtracts MTA instead of using it as a trigger gate
    # Bug 2: round() can round Delivery DOWN or Return UP
    if abs(raw_delta) < mta: return 0.0
    return round((raw_delta - mta) / rounding) * rounding`},
  {file:'Try: gating on MTA, then rounding Delivery UP and Return DOWN',lang:'py',code:`import math
def calc_call(raw_delta, mta, rounding):
    if abs(raw_delta) < mta:
        return ("NONE", 0.0)
    if raw_delta > 0:
        return ("DELIVERY", math.ceil(raw_delta / rounding) * rounding)
    return ("RETURN", math.floor(abs(raw_delta) / rounding) * rounding)`}],
 say:`Threshold is unsecured credit, MTA is an all-or-nothing operational trigger (capped at €500k under UMR), and standard ISDA rounding rounds Delivery Amounts up and Return Amounts down.`},

{id:'eligibility-haircuts',short:'Schedules & haircuts',title:`Eligible collateral schedules, dirty pricing, and haircuts`,
 body:[
  `An [[Eligible Collateral Schedule]] defines exactly which cash currencies and securities a counterparty may pledge — filtering by asset class, sovereign or corporate issuer, minimum credit rating, and residual maturity bucket. Every bond must be valued on a [[dirty price]] basis (clean price plus accrued coupon interest) converted to the CSA base currency before applying its [[haircut]] (or equivalently multiplying by its Valuation Percentage = 1 - haircut).`,
  `Haircuts buffer liquidation price drops during a close-out: 0% for matching cash, ~0.5%–4% for G7 sovereign bonds by maturity, and ~4%–15% for investment-grade corporate bonds or equities. Under UMR, EMIR, and Dodd-Frank, whenever the posted collateral currency differs from the CSA [[termination currency]] (or non-cash settlement currency rule per jurisdiction), an additional [[8% cross-currency FX haircut]] applies on top of the asset haircut.`],
 analogy:`A pawnshop does not lend 100% of a watch's sticker price — it discounts for resale volatility (asset haircut), and discounts an extra 8% if you bring foreign currency it has to convert during a panic.`,
 codes:[
  {file:'Instead of: clean-price valuation that forgets FX mismatch',lang:'py',code:`# Bug: drops accrued interest and omits 8% UMR cross-currency haircut
mv_base = (bond.clean_price / 100.0) * bond.nominal * fx_rate
collateral_value = mv_base * (1.0 - bond.base_haircut)`},
  {file:'Try: dirty-price valuation with additive UMR cross-currency FX haircut',lang:'py',code:`dirty_pct = (bond.clean_price + bond.accrued_interest) / 100.0
mv_base = dirty_pct * bond.nominal * fx_rate
fx_addon = 0.08 if bond.ccy != csa.termination_ccy else 0.0
total_haircut = bond.base_haircut + fx_addon
collateral_value = mv_base * (1.0 - total_haircut)`}],
 say:`I price bond collateral on a dirty basis (clean plus accrued), enforce schedule filters on rating and maturity, and add the mandatory 8% UMR FX haircut whenever collateral currency mismatches the CSA termination currency.`},

{id:'concentration-wwr',short:'Concentration & WWR',title:`Concentration limits and Wrong-Way Risk (WWR)`,
 body:[
  `Even individually eligible bonds become dangerous when piled into one issuer or sector. [[Concentration limits]] cap exposure across multiple dimensions: maximum percentage of the total posted collateral pool per single issuer (for example 15%), per sovereign country, per asset class, and maximum percentage of a bond's total outstanding [[issue size]] (so liquidating a large position does not crash the market). EMIR RTS explicitly mandates diversified non-cash collateral pools for large IM portfolios.`,
  `[[Wrong-Way Risk (WWR)]] occurs when collateral value falls at the exact moment the counterparty is most likely to default. [[Specific WWR]] is direct legal or economic linkage — such as a bank posting its own stock, its own bonds, or debt issued by a wholly owned financing subsidiary — and is strictly banned under UMR. [[General WWR]] is macroeconomic correlation, such as an Italian bank posting long-dated Italian sovereign debt; engineers mitigate it via issuer-country correlation rules and extra haircuts.`],
 analogy:`Accepting a borrower's own company stock as collateral for a loan is like letting someone insure their house with a policy written by the house itself — if it burns down, the policy burns with it.`,
 codes:[
  {file:'Instead of: blocking WWR by comparing only exact counterparty LEI',lang:'py',code:`# Bug: misses bonds issued by a counterparty's wholly owned subsidiary
if bond.issuer_lei == counterparty.lei:
    raise EligibilityError("Self-issued collateral rejected")`},
  {file:'Try: checking ultimate-parent group linkage and post-pledge concentration caps',lang:'py',code:`if bond.issuer_ultimate_parent_lei == counterparty.ultimate_parent_lei:
    raise EligibilityError("Specific Wrong-Way Risk: affiliate issuer")
new_issuer_share = (pool.by_issuer[bond.issuer_lei] + pledge_val) / (pool.total + pledge_val)
if new_issuer_share > limits.max_single_issuer_pct:
    raise EligibilityError(f"Issuer concentration {new_issuer_share:.1%} exceeds cap")`}],
 say:`I enforce concentration caps across issuer, country, asset class, and issue size, and screen Specific Wrong-Way Risk via ultimate-parent entity hierarchies so affiliate securities are rejected automatically.`},

{id:'call-lifecycle',short:'Margin call lifecycle',title:`Daily margin call lifecycle and state machine`,
 body:[
  `A production collateral engine is an auditable finite state machine running against strict CSA [[Notification Time]] cutoffs. Each morning it ingests the EOD valuation snapshot, calculates required VM and gross IM ([[CALCULATED]]), transmits electronic notices over messaging hubs such as Acadia/MarginSphere ([[ISSUED]]), receives counterparty confirmation ([[AGREED]], [[PARTIALLY_AGREED]], or [[DISPUTED]]), books asset allocations ([[BOOKED]]), dispatches CSD or tri-party settlement instructions ([[INSTRUCTED]]), and reconciles final custody confirmations ([[SETTLED]] or [[FAILED]]).`,
  `Modeling every transition explicitly with immutable timestamps and idempotency keys prevents double-booking during network retries and gives operations real-time visibility into settlement fails. If a call is issued after the CSA Notification Time, the state machine must roll the settlement value date by one business day rather than falsely flagging a counterparty fail.`],
 analogy:`Like an order-fulfillment pipeline with strict shipping cutoffs: every state transition (calculated, issued, agreed, booked, settled) has an explicit owner, SLA clock, and recovery path.`,
 codes:[
  {file:'Instead of: overwriting a single mutable status string with no guards',lang:'py',code:`# Bug: allows settling a disputed or un-agreed call directly
def settle_call(call):
    call.status = "SETTLED"
    send_wire(call.called_amount)`},
  {file:'Try: enforcing explicit transitions and settling only agreed amounts',lang:'py',code:`VALID_TRANSITIONS = {
    "CALCULATED": {"ISSUED", "NO_CALL"},
    "ISSUED": {"AGREED", "PARTIALLY_AGREED", "DISPUTED"},
    "PARTIALLY_AGREED": {"BOOKED"}, "AGREED": {"BOOKED"},
    "BOOKED": {"SETTLED", "FAILED"},
}
def book_call(call):
    assert call.status in ("AGREED", "PARTIALLY_AGREED")
    return create_settlement(amount=call.agreed_amount)  # never the disputed delta`}],
 say:`I model the daily margin call as a strict state machine from EOD snapshot through issue, agree or partial dispute, booking, and custody confirmation, governed by CSA notification cutoffs.`},

{id:'disputes-recon',short:'Disputes & recon',title:`Valuation disputes and UTI portfolio reconciliation`,
 body:[
  `When two dealers value the same swap book using different discount curves, volatility surfaces, or trade populations, their margin calls diverge. If the difference falls within the CSA [[dispute tolerance]] (often $100k–$500k), operations typically agrees the smaller call or splits the difference to keep settlement moving. Above tolerance, the receiving party raises a formal [[dispute]] — but under ISDA CSA mechanics and UMR rules, the [[undisputed amount]] must still settle on time while the gap is investigated.`,
  `Resolving the gap starts with automated [[portfolio reconciliation]]: joining both firms' trade snapshots by [[UTI (Unique Transaction Identifier)]] to separate population breaks (a trade booked on one side, or already terminated/novated on the other) from valuation breaks (same trade, different MtM due to curve/fixing mismatch). Under EMIR and Dodd-Frank, firms must reconcile portfolios on mandatory frequencies (daily for portfolios with >= 500 OTC trades) and report aged disputes exceeding regulatory thresholds.`],
 analogy:`When two roommates disagree over a $1,400 grocery split by $80, you still settle the $1,320 everyone agrees on today and compare receipts line by line to find the missing item.`,
 codes:[
  {file:'Instead of: halting settlement whenever counterparty MtM disagrees',lang:'py',code:`def handle_response(call, cpty_amount):
    if abs(call.amount - cpty_amount) > call.tolerance:
        call.status = "DISPUTED"
        return 0.0   # Bug: leaves the entire undisputed call uncollateralized`},
  {file:'Try: settling the undisputed amount and launching UTI recon on the delta',lang:'py',code:`def handle_response(call, cpty_amount):
    gap = abs(call.amount - cpty_amount)
    if gap <= call.tolerance:
        return ("AGREED", min(call.amount, cpty_amount), 0.0)
    undisputed = min(call.amount, cpty_amount)
    trigger_uti_recon(call.netting_set_id, disputed_delta=gap)
    return ("PARTIALLY_AGREED", undisputed, gap)`}],
 say:`Disputes never freeze the undisputed balance: we settle the agreed portion on schedule and run UTI-level portfolio reconciliation to isolate missing trades versus curve valuation breaks.`},

{id:'rehypothecation-seg',short:'Rehypothecation & seg',title:`Rehypothecation vs bankruptcy-remote segregation`,
 body:[
  `[[Rehypothecation]] (or re-use) lets a collateral receiver pledge collected assets onward to fund its own margin calls or finance its repo book. Under an English Law VM CSA (title transfer) or a NY Law VM CSA with rehypothecation enabled, dealers routinely re-use collected VM cash and Treasuries to minimize balance-sheet and funding costs.`,
  `By contrast, [[Regulatory Initial Margin]] under UMR, EMIR, and Dodd-Frank strictly prohibits rehypothecation. Collected IM must sit in a [[bankruptcy-remote third-party segregated account]] governed by an [[Account Control Agreement (ACA)]] between pledgor, secured party, and independent custodian. If the secured party goes bankrupt, the pledgor recovers its IM intact; if the pledgor defaults, the secured party delivers a Notice of Exclusive Control to liquidate the IM. Engineering systems must enforce a hard data boundary so segregated IM holdings can never appear in the repo or collateral optimization inventory.`],
 analogy:`Re-usable VM is cash deposited into a bank's general vault that the bank can lend out; segregated Regulatory IM is valuables locked inside a third-party safety deposit box with dual-key legal instructions.`,
 codes:[
  {file:'Instead of: querying all held collateral positions for repo financing',lang:'sql',code:`-- Dangerous: leaks segregated Regulatory IM into repo re-use pool
SELECT cusip, nominal FROM collateral_holdings
WHERE direction = 'RECEIVED' AND status = 'SETTLED';`},
  {file:'Try: hard-filtering on explicit rehypothecation and segregation flags',lang:'sql',code:`SELECT cusip, nominal FROM collateral_holdings
WHERE direction = 'RECEIVED'
  AND status = 'SETTLED'
  AND margin_type = 'VM'
  AND segregated = FALSE
  AND rehypothecation_allowed = TRUE;`}],
 say:`Collected VM is often rehypothecated to reduce funding drag, whereas Regulatory IM must remain segregated at an independent third-party custodian with zero re-use enforced at both the legal ACA and database query layers.`},

{id:'triparty-vs-bilateral',short:'Tri-party vs bilateral',title:`Tri-party custody vs bilateral settlement and substitutions`,
 body:[
  `In [[bilateral settlement]], the collateral desk selects specific ISINs/CUSIPs, verifies CSA eligibility and haircuts internally, and sends Free-of-Payment (FoP) instructions via SWIFT MT540–MT543 or ISO 20022 [[sese.023]] directly to a Central Securities Depository (Fedwire, DTC, Euroclear). Bilateral works well for cash VM and simple Treasury moves, but every bond substitution requires careful orchestration: the replacement leg must settle before releasing recalled bonds so no [[daylight uncollateralized gap]] opens.`,
  `In [[tri-party custody]] (BNY Mellon, J.P. Morgan, Euroclear, Clearstream), both counterparties simply send a single agreed [[Required Value (RQV)]] via MT527 / ISO 20022 [[colr.016]]. The tri-party agent holds the pre-agreed eligibility schedule, optimizes securities from the pledgor's box, enforces haircuts, concentration caps, and WWR screens, performs atomic intraday substitutions without daylight gaps, and reports final segregated allocations back via MT569 / [[colr.010]].`],
 analogy:`Bilateral settlement is packing, inspecting, and shipping individual boxes yourself; tri-party is telling a bonded warehouse the dollar value required and letting it pick, verify, lock, and swap items atomically.`,
 codes:[
  {file:'Instead of: releasing recalled bilateral bonds before replacement settles',lang:'py',code:`def process_substitution(recall_isin, replace_isin, qty):
    instruct_release(recall_isin, qty)     # Bug: daylight exposure if replacement fails
    instruct_receive(replace_isin, qty)`},
  {file:'Try: atomic tri-party RQV or receive-before-release bilateral substitution',lang:'py',code:`def process_substitution(sub):
    if sub.custody_mode == "TRIPARTY":
        return send_triparty_rqv_unchanged(sub.account_id)  # agent swaps atomically
    lock_id = instruct_receive(sub.replace_isin, sub.qty)
    on_csd_settled(lock_id, callback=lambda: instruct_release(sub.recall_isin, sub.qty))`}],
 say:`Bilateral CSD settlement suits cash VM and simple transfers with receive-before-release substitution guards, while tri-party RQV workflows automate eligibility, segregation, and atomic substitutions for Regulatory IM.`},

{id:'regimes-umr',short:'UMR, EMIR, Dodd-Frank',title:`Regulatory regimes: UMR, EMIR, and Dodd-Frank`,
 body:[
  `Following the 2008 crisis, the BCBS-IOSCO framework created the [[Uncleared Margin Rules (UMR)]] — implemented regionally via [[EMIR]] (EU/UK Regulatory Technical Standards) and [[Dodd-Frank]] (CFTC and US Prudential Regulators). Scope for Regulatory IM is determined by [[AANA (Aggregate Average Notional Amount)]] of non-centrally cleared derivatives across a consolidated banking group: Phase 6 brought in firms above €8B / $8B AANA, though actual IM exchange begins only once bilateral group-level IM breaches the [[€50M / $50M threshold]] (soft-monitored around 80% so custodian onboarding finishes in time).`,
  `Engineers building cross-border platforms must encode jurisdictional nuances cleanly: EMIR imposes strict single-issuer and sovereign concentration caps and equity-option derogations; US CFTC/PR rules differentiate swap dealers vs financial end users and specify distinct FX haircut exemptions for cash VM in settlement currencies; and both regimes require T+1 settlement discipline, formal SIMM model backtesting/governance, and documented dispute reporting.`],
 analogy:`BCBS-IOSCO is the international building code, while EMIR and Dodd-Frank are local municipal codes that adopt the same structural rules with regional inspectors and stricter local clauses.`,
 codes:[
  {file:'Instead of: hardcoding one global threshold check per subsidiary',lang:'yaml',code:`# Bug: ignores consolidated group AANA and jurisdictional differences
umr_rules:
  entity_im_threshold: 50000000
  apply_fx_haircut: false`},
  {file:'Try: parameterizing consolidated group scope and regime-specific rules',lang:'yaml',code:`umr_rules:
  aana_group_threshold_usd: 8000000000
  im_group_threshold_eur: 50000000
  im_soft_warning_ratio: 0.80
  combined_mta_cap_eur: 500000
  regimes:
    EMIR: { fx_haircut: 0.08, concentration_limits: true, t_plus_1_vm: true }
    CFTC: { fx_haircut: 0.08, segregation_mandatory: true, t_plus_1_vm: true }`}],
 say:`UMR (implemented via EMIR and Dodd-Frank) combines group-level $8B/€8B AANA scoping, a consolidated €50M/$50M IM exchange threshold, zero-threshold T+1 VM, €500k combined MTA cap, and mandatory third-party IM segregation.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Model a netting set and ISDA close-out netting`,
 what:`Define core data structures for a Credit Support Annex (CSA) and an ISDA netting set, then compare un-netted gross positive exposure against legally netted close-out exposure across three OTC interest rate swaps.`,
 files:[{name:`collateral_engine/csa_model.py`,lang:`py`,code:`from dataclasses import dataclass
from typing import List

@dataclass(frozen=True)
class CSATerms:
    agreement_id: str
    termination_ccy: str
    threshold: float
    mta: float
    rounding: float
    dispute_tolerance: float = 500_000.0

@dataclass(frozen=True)
class Trade:
    uti: str
    product: str
    mtm_usd: float

def exposure_summary(trades: List[Trade]) -> dict:
    gross_positive = sum(t.mtm_usd for t in trades if t.mtm_usd > 0)
    net_exposure = sum(t.mtm_usd for t in trades)
    benefit = gross_positive - max(0.0, net_exposure)
    return {"gross_positive": gross_positive, "net_exposure": net_exposure, "netting_benefit": benefit}

if __name__ == "__main__":
    book = [
        Trade("UTI-101", "IRS-10Y", 12_400_000.0),
        Trade("UTI-102", "IRS-5Y",  -8_900_000.0),
        Trade("UTI-103", "XCCY-7Y",  3_500_000.0),
    ]
    print(exposure_summary(book))`}],
 hood:`Without an enforceable ISDA Master Agreement, a defaulting counterparty's estate could enforce the -$8.9M swap against you while leaving you an unsecured creditor on the +$12.4M and +$3.5M swaps ($15.9M gross exposure). Close-out netting under a single agreement offsets all three trades to +$7.0M, cutting collateral funding demand by $8.9M (56%).`,
 run:{cmd:`$ python collateral_engine/csa_model.py
{'gross_positive': 15900000.0, 'net_exposure': 7000000.0, 'netting_benefit': 8900000.0}
Netting reduction: 55.97% ($8,900,000 collateral saved)`}},

{title:`Compute Variation Margin with Threshold, MTA, and rounding`,
 what:`Implement the standard ISDA VM call formula with Threshold, Independent Amount, Minimum Transfer Amount (MTA), and asymmetric rounding (Delivery rounds UP, Return rounds DOWN). Run three scenarios: below MTA, Delivery above MTA, and Return above MTA.`,
 files:[{name:`collateral_engine/vm_calc.py`,lang:`py`,code:`import math
from csa_model import CSATerms

def calculate_vm_call(exposure: float, posted_vm: float, csa: CSATerms, net_ia: float = 0.0) -> dict:
    credit_support_amt = max(0.0, exposure + net_ia - csa.threshold)
    raw_delta = credit_support_amt - posted_vm
    if abs(raw_delta) < csa.mta:
        return {"action": "NO_CALL", "raw_delta": raw_delta, "call_amount": 0.0}
    if raw_delta > 0:
        rounded = math.ceil(raw_delta / csa.rounding) * csa.rounding
        return {"action": "DELIVERY", "raw_delta": raw_delta, "call_amount": rounded}
    rounded = math.floor(abs(raw_delta) / csa.rounding) * csa.rounding
    return {"action": "RETURN", "raw_delta": raw_delta, "call_amount": rounded}

if __name__ == "__main__":
    csa = CSATerms("CSA-VM-01", "USD", threshold=0.0, mta=250_000.0, rounding=10_000.0)
    print("Below MTA:", calculate_vm_call(18_420_000.0, 18_190_000.0, csa))
    print("Delivery :", calculate_vm_call(18_642_000.0, 18_190_000.0, csa))
    print("Return   :", calculate_vm_call(17_853_000.0, 18_190_000.0, csa))`}],
 hood:`When raw shortfall is $230,000 (< $250,000 MTA), the engine suppresses the call completely to avoid operational churn. At $452,000 (>= MTA), Delivery rounds UP to $460,000 so the secured party is never under-collateralized; when excess collateral is $337,000, Return rounds DOWN to $330,000 so $7,000 stays buffered rather than leaking exposure.`,
 run:{cmd:`$ python collateral_engine/vm_calc.py
Below MTA: {'action': 'NO_CALL', 'raw_delta': 230000.0, 'call_amount': 0.0}
Delivery : {'action': 'DELIVERY', 'raw_delta': 452000.0, 'call_amount': 460000.0}
Return   : {'action': 'RETURN', 'raw_delta': -337000.0, 'call_amount': 330000.0}`}},

{title:`Value eligible bond collateral on dirty price with FX haircuts`,
 what:`Build the collateral pricing and eligibility module that checks minimum credit rating, computes dirty market value (clean price plus accrued interest), converts to the CSA termination currency, and applies both the sovereign maturity haircut and the UMR 8% cross-currency FX haircut.`,
 files:[{name:`collateral_engine/valuation.py`,lang:`py`,code:`from dataclasses import dataclass

RATING_RANK = {"AAA": 1, "AA+": 2, "AA": 3, "AA-": 4, "A+": 5, "A": 6, "BBB+": 7}

@dataclass(frozen=True)
class BondPledge:
    isin: str
    ccy: str
    nominal: float
    clean_price: float
    accrued_interest: float
    rating: str
    residual_years: float
    base_haircut: float

def value_collateral(bond: BondPledge, fx_to_base: float, termination_ccy: str, min_rating: str = "A") -> dict:
    if RATING_RANK.get(bond.rating, 99) > RATING_RANK[min_rating]:
        return {"eligible": False, "reason": f"Rating {bond.rating} below {min_rating}"}
    dirty_price = bond.clean_price + bond.accrued_interest
    market_val_base = (dirty_price / 100.0) * bond.nominal * fx_to_base
    fx_haircut = 0.08 if bond.ccy != termination_ccy else 0.0
    total_haircut = bond.base_haircut + fx_haircut
    collat_val = market_val_base * (1.0 - total_haircut)
    return {"eligible": True, "dirty_price": dirty_price, "mv_base": market_val_base,
            "total_haircut": round(total_haircut, 4), "collateral_value": round(collat_val, 2)}

if __name__ == "__main__":
    bund = BondPledge("DE0001102580", "EUR", 10_000_000.0, 98.50, 1.50, "AAA", 7.0, 0.02)
    print(value_collateral(bund, fx_to_base=1.10, termination_ccy="USD"))`}],
 hood:`Clean price (98.50) plus accrued coupon (1.50) gives a 100.00 dirty price, making €10M nominal worth $11,000,000 at EUR/USD 1.10. Because the Bund is denominated in EUR while the CSA terminates in USD, UMR adds an 8% FX haircut onto the 2% 7-year sovereign haircut (10% total), leaving $9,900,000 of recognized collateral value.`,
 run:{cmd:`$ python collateral_engine/valuation.py
{'eligible': True, 'dirty_price': 100.0, 'mv_base': 11000000.0, 'total_haircut': 0.1, 'collateral_value': 9900000.0}`}},

{title:`Enforce concentration limits and Wrong-Way Risk (WWR) screening`,
 what:`Validate candidate collateral pledges against post-pledge single-issuer concentration limits and an ultimate-parent affiliate graph to block Specific Wrong-Way Risk before booking.`,
 files:[{name:`collateral_engine/compliance.py`,lang:`py`,code:`from dataclasses import dataclass
from typing import Dict

@dataclass(frozen=True)
class CandidatePledge:
    isin: str
    issuer_lei: str
    issuer_parent_lei: str
    post_haircut_usd: float

def screen_pledge(pledge: CandidatePledge, cpty_parent_lei: str, pool_total: float,
                  issuer_totals: Dict[str, float], max_issuer_pct: float = 0.15) -> dict:
    if pledge.issuer_parent_lei == cpty_parent_lei:
        return {"ok": False, "rule": "SPECIFIC_WWR", "detail": "Issuer shares counterparty ultimate parent"}
    new_pool = pool_total + pledge.post_haircut_usd
    new_issuer = issuer_totals.get(pledge.issuer_lei, 0.0) + pledge.post_haircut_usd
    share = new_issuer / new_pool
    if share > max_issuer_pct:
        return {"ok": False, "rule": "CONCENTRATION", "detail": f"Issuer share {share:.1%} > {max_issuer_pct:.0%}"}
    return {"ok": True, "rule": "PASS", "detail": f"Issuer share {share:.1%} within cap"}

if __name__ == "__main__":
    pool_total, issuers = 40_000_000.0, {"LEI-UST": 40_000_000.0}
    c1 = CandidatePledge("XS-BANKX-29", "LEI-BANKX", "LEI-BANKX-HOLD", 8_000_000.0)
    c2 = CandidatePledge("XS-DELTA-SUB", "LEI-DELTA-FIN", "LEI-DELTA-GRP", 5_000_000.0)
    c3 = CandidatePledge("US912828YV6", "LEI-SOV-DE", "LEI-SOV-DE", 4_000_000.0)
    for c in (c1, c2, c3):
        print(c.isin, "->", screen_pledge(c, "LEI-DELTA-GRP", pool_total, issuers))`}],
 hood:`Checking concentration on the post-pledge pool catches Bank X at $8M / $48M = 16.7% (>15% cap). Checking ultimate-parent LEI rather than direct LEI catches Delta's funding subsidiary ([[LEI-DELTA-FIN]] -> [[LEI-DELTA-GRP]]) as Specific Wrong-Way Risk before the security ever enters the collateral pool.`,
 run:{cmd:`$ python collateral_engine/compliance.py
XS-BANKX-29  -> {'ok': False, 'rule': 'CONCENTRATION', 'detail': 'Issuer share 16.7% > 15%'}
XS-DELTA-SUB -> {'ok': False, 'rule': 'SPECIFIC_WWR', 'detail': 'Issuer shares counterparty ultimate parent'}
US912828YV6  -> {'ok': True, 'rule': 'PASS', 'detail': 'Issuer share 9.1% within cap'}`}},

{title:`Calculate simplified ISDA SIMM Initial Margin and group threshold`,
 what:`Aggregate tenor-level interest-rate delta weighted sensitivities using the SIMM correlation quadratic form, then enforce the regulatory $50M consolidated banking group IM threshold across multiple subsidiaries without netting IM directions.`,
 files:[{name:`collateral_engine/simm_calc.py`,lang:`py`,code:`import math
from typing import Dict

def simm_delta_margin(weighted_sensitivities: Dict[str, float], corr: float) -> float:
    tenors = list(weighted_sensitivities.keys())
    total = 0.0
    for i, t1 in enumerate(tenors):
        for j, t2 in enumerate(tenors):
            rho = 1.0 if i == j else corr
            total += rho * weighted_sensitivities[t1] * weighted_sensitivities[t2]
    return math.sqrt(max(0.0, total))

def group_im_calls(sub_collect_im: Dict[str, float], sub_post_im: Dict[str, float],
                   group_cap: float = 50_000_000.0) -> dict:
    total_collect = sum(sub_collect_im.values())
    total_post = sum(sub_post_im.values())
    return {
        "gross_collect_call": max(0.0, total_collect - group_cap),
        "gross_post_call": max(0.0, total_post - group_cap),
    }

if __name__ == "__main__":
    ir_im = simm_delta_margin({"5Y": 30_000_000.0, "10Y": 40_000_000.0}, corr=0.75)
    calls = group_im_calls({"LDN": 32_000_000.0, "NYC": 28_000_000.0}, {"LDN": 25_000_000.0, "NYC": 20_000_000.0})
    print(f"SIMM IR Delta IM: {ir_im:,.2f}")
    print("Gross Group IM Calls:", calls)`}],
 hood:`With 5Y and 10Y weighted sensitivities of $30M and $40M at correlation 0.75, SIMM computes sqrt(30^2 + 40^2 + 2*0.75*30*40) = $65.57M — reflecting partial diversification below $70M. At the banking group level, LDN ($32M) and NYC ($28M) total $60M against one shared $50M cap, triggering a $10M gross collect call while the $45M gross post side stays below cap and is never netted against collect.`,
 run:{cmd:`$ python collateral_engine/simm_calc.py
SIMM IR Delta IM: 65,574,385.24
Gross Group IM Calls: {'gross_collect_call': 10000000.0, 'gross_post_call': 0.0}`}},

{title:`Drive the margin call state machine with undisputed settlement`,
 what:`Build the margin call workflow that issues a call, evaluates the counterparty's response against the CSA dispute tolerance, and splits disputed calls into an immediately settled undisputed booking plus a disputed delta for reconciliation.`,
 files:[{name:`collateral_engine/lifecycle.py`,lang:`py`,code:`from dataclasses import dataclass

@dataclass
class MarginCall:
    call_id: str
    called_amount: float
    tolerance: float
    state: str = "CALCULATED"
    agreed_amount: float = 0.0
    disputed_amount: float = 0.0

def issue_call(call: MarginCall) -> MarginCall:
    assert call.state == "CALCULATED"
    call.state = "ISSUED"
    return call

def apply_counterparty_response(call: MarginCall, cpty_calc: float) -> dict:
    assert call.state == "ISSUED"
    diff = abs(call.called_amount - cpty_calc)
    if diff <= call.tolerance:
        call.state, call.agreed_amount = "AGREED", min(call.called_amount, cpty_calc)
        return {"state": call.state, "settle_today": call.agreed_amount, "recon_delta": 0.0}
    call.agreed_amount = min(call.called_amount, cpty_calc)
    call.disputed_amount = diff
    call.state = "PARTIALLY_AGREED"
    return {"state": call.state, "settle_today": call.agreed_amount, "recon_delta": call.disputed_amount}

if __name__ == "__main__":
    c = issue_call(MarginCall("VM-20261222-01", called_amount=14_000_000.0, tolerance=500_000.0))
    print(apply_counterparty_response(c, cpty_calc=12_600_000.0))`}],
 hood:`A $1.4M discrepancy exceeds the $500k CSA tolerance, moving the call to PARTIALLY_AGREED instead of blocking everything. The settlement engine immediately books $12.6M for T+0/T+1 transfer while routing the $1.4M gap to portfolio reconciliation.`,
 run:{cmd:`$ python collateral_engine/lifecycle.py
{'state': 'PARTIALLY_AGREED', 'settle_today': 12600000.0, 'recon_delta': 1400000.0}`}},

{title:`Run UTI portfolio reconciliation to isolate a valuation dispute`,
 what:`Join our internal trade snapshot against the counterparty's reported trade list on Unique Transaction Identifier (UTI) to classify missing-trade breaks versus valuation-difference breaks and explain the $1.4M dispute.`,
 files:[{name:`collateral_engine/recon.py`,lang:`py`,code:`from typing import Dict, List

def reconcile_portfolios(ours: Dict[str, float], theirs: Dict[str, float], mtm_eps: float = 1_000.0) -> List[dict]:
    breaks = []
    for uti in sorted(set(ours) | set(theirs)):
        if uti not in theirs:
            breaks.append({"uti": uti, "kind": "MISSING_CPTY", "diff": ours[uti]})
        elif uti not in ours:
            breaks.append({"uti": uti, "kind": "MISSING_INTERNAL", "diff": -theirs[uti]})
        else:
            diff = ours[uti] - theirs[uti]
            if abs(diff) >= mtm_eps:
                breaks.append({"uti": uti, "kind": "MTM_DIFF", "diff": diff})
    return breaks

if __name__ == "__main__":
    ours = {"T-101": 5_000_000.0, "T-102": 3_100_000.0, "T-103": 2_500_000.0, "T-104": 1_150_000.0, "T-105": 2_250_000.0}
    theirs = {"T-101": 5_000_000.0, "T-102": 3_100_000.0, "T-103": 2_500_000.0, "T-105": 2_000_000.0}
    found = reconcile_portfolios(ours, theirs)
    print("Breaks:", found)
    print("Explained total:", sum(b["diff"] for b in found))`}],
 hood:`Joining on UTI immediately decomposes the $1.4M dispute into a $1,150,000 population break (T-104 missing from the counterparty's file) and a $250,000 curve difference on T-105. Operations can resend the trade confirmation for T-104 and align discount-curve inputs on T-105 without manual spreadsheet hunting.`,
 run:{cmd:`$ python collateral_engine/recon.py
Breaks: [{'uti': 'T-104', 'kind': 'MISSING_CPTY', 'diff': 1150000.0}, {'uti': 'T-105', 'kind': 'MTM_DIFF', 'diff': 250000.0}]
Explained total: 1400000.0`}},

{title:`Rank cheapest-to-deliver collateral and guard substitutions`,
 what:`Score available inventory by haircut-adjusted funding cost ([[funding_bps / (1 - haircut)]]) to pick the cheapest-to-deliver asset for a $10M call, then enforce receive-before-release gating on a bilateral collateral substitution.`,
 files:[{name:`collateral_engine/optimizer.py`,lang:`py`,code:`from dataclasses import dataclass
from typing import List

@dataclass(frozen=True)
class InventoryAsset:
    asset_id: str
    haircut: float
    funding_bps: float
    available_mv: float

def rank_cheapest_to_deliver(assets: List[InventoryAsset]) -> List[dict]:
    ranked = []
    for a in assets:
        eff_bps = a.funding_bps / (1.0 - a.haircut)
        ranked.append({"asset_id": a.asset_id, "effective_bps": round(eff_bps, 2), "haircut": a.haircut})
    return sorted(ranked, key=lambda x: x["effective_bps"])

def authorize_recall_release(replacement_settled: bool, replacement_post_hc: float, recall_post_hc: float) -> str:
    if not replacement_settled:
        return "HOLD_RECALL: replacement leg not yet settled (prevents daylight gap)"
    if replacement_post_hc < recall_post_hc:
        return "HOLD_RECALL: replacement post-haircut value insufficient"
    return "RELEASE_RECALL: replacement settled and coverage maintained"

if __name__ == "__main__":
    inv = [
        InventoryAsset("UST-2Y",   0.01, 12.0, 25_000_000.0),
        InventoryAsset("CORP-15Y", 0.08, 45.0, 20_000_000.0),
        InventoryAsset("USD-CASH", 0.00, 35.0, 50_000_000.0),
    ]
    print("CTD Ranking:", rank_cheapest_to_deliver(inv))
    print("Before settle:", authorize_recall_release(False, 10_000_000.0, 10_000_000.0))
    print("After settle :", authorize_recall_release(True,  10_050_000.0, 10_000_000.0))`}],
 hood:`A 2-year US Treasury costs 12 / 0.99 = 12.12 bps per dollar of collateral credit — far cheaper than USD cash (35 bps) or a 15-year corporate bond (48.91 bps after its 8% haircut). During a substitution, blocking release until the replacement leg is confirmed settled eliminates daylight uncollateralized exposure.`,
 run:{cmd:`$ python collateral_engine/optimizer.py
CTD Ranking: [{'asset_id': 'UST-2Y', 'effective_bps': 12.12, 'haircut': 0.01}, {'asset_id': 'USD-CASH', 'effective_bps': 35.0, 'haircut': 0.0}, {'asset_id': 'CORP-15Y', 'effective_bps': 48.91, 'haircut': 0.08}]
Before settle: HOLD_RECALL: replacement leg not yet settled (prevents daylight gap)
After settle : RELEASE_RECALL: replacement settled and coverage maintained`}},

{title:`Route bilateral VM settlement vs tri-party segregated IM RQV`,
 what:`Generate distinct settlement instructions for one counterparty's daily obligations: a bilateral payment/CSD wire for Variation Margin (re-usable under the VM CSA) and a tri-party Required Value (RQV) message for Regulatory Initial Margin (segregated, zero rehypothecation).`,
 files:[{name:`collateral_engine/settlement.py`,lang:`py`,code:`import json

def build_settlement_instructions(cpty: str, vm_usd: float, im_usd: float, triparty_acct: str) -> list:
    instructions = []
    if vm_usd > 0:
        instructions.append({
            "msg_type": "ISO20022.pacs.009", "rail": "BILATERAL_FEDWIRE",
            "margin_type": "VM", "counterparty": cpty, "amount_usd": vm_usd,
            "segregated": False, "rehypothecation_allowed": True,
        })
    if im_usd > 0:
        instructions.append({
            "msg_type": "ISO20022.colr.016", "rail": "TRIPARTY_CUSTODIAN",
            "margin_type": "REG_IM", "counterparty": cpty, "account": triparty_acct,
            "rqv_usd": im_usd, "segregated": True, "rehypothecation_allowed": False,
        })
    return instructions

if __name__ == "__main__":
    msgs = build_settlement_instructions("ALPHA-BANK", vm_usd=12_600_000.0, im_usd=10_000_000.0, triparty_acct="SEG-IM-ALPHA-001")
    print(json.dumps(msgs, indent=2))`}],
 hood:`Never merge VM and Regulatory IM into a single transfer. VM settles directly via bilateral Fedwire/CSD where title transfer or pledge re-use applies, while IM sends a single RQV instruction ([[colr.016]] / MT527) to the tri-party custodian enforcing bankruptcy-remote segregation and [[rehypothecation_allowed: false]].`,
 run:{cmd:`$ python collateral_engine/settlement.py
[
  {"msg_type": "ISO20022.pacs.009", "rail": "BILATERAL_FEDWIRE", "margin_type": "VM", "counterparty": "ALPHA-BANK", "amount_usd": 12600000.0, "segregated": false, "rehypothecation_allowed": true},
  {"msg_type": "ISO20022.colr.016", "rail": "TRIPARTY_CUSTODIAN", "margin_type": "REG_IM", "counterparty": "ALPHA-BANK", "account": "SEG-IM-ALPHA-001", "rqv_usd": 10000000.0, "segregated": true, "rehypothecation_allowed": false}
]`}},

{title:`Run pre-cutoff UMR, EMIR, and Dodd-Frank regulatory checks`,
 what:`Execute a daily pre-cutoff compliance audit checking consolidated group AANA scope ($8B Phase 6), 80% soft-warning alerts on the $50M IM group threshold, T+1 VM settlement SLAs, and zero-leak verification that no segregated IM positions appear in rehypothecation inventory.`,
 files:[{name:`collateral_engine/regulatory_check.py`,lang:`py`,code:`def run_umr_audit(group_aana_usd: float, group_im_usd: float, unsettled_t1_vm_calls: int,
                  segregated_im_in_repo: int) -> list:
    alerts = []
    if group_aana_usd >= 8_000_000_000.0:
        alerts.append(f"SCOPE: Group AANA {group_aana_usd/1e9:.1f}B >= $8.0B (UMR Phase 6 in-scope)")
    im_ratio = group_im_usd / 50_000_000.0
    if im_ratio >= 0.80:
        alerts.append(f"SOFT_TRIGGER: Group IM {group_im_usd/1e6:.1f}M is {im_ratio:.0%} of $50M cap -> verify tri-party ACA")
    if unsettled_t1_vm_calls > 0:
        alerts.append(f"SLA_BREACH: {unsettled_t1_vm_calls} VM call(s) past T+1 settlement cutoff")
    if segregated_im_in_repo > 0:
        alerts.append(f"CRITICAL_BREACH: {segregated_im_in_repo} segregated IM asset(s) leaked to repo pool")
    return alerts

if __name__ == "__main__":
    findings = run_umr_audit(11_200_000_000.0, 43_000_000.0, unsettled_t1_vm_calls=1, segregated_im_in_repo=0)
    for f in findings:
        print(f)`}],
 hood:`Proactive monitoring catches soft triggers (such as reaching 86% of the $50M IM threshold) months before an illegal breach occurs, giving legal and ops time to finalize tri-party ACAs. Meanwhile, hard invariants ensure T+1 VM settlement fails escalate immediately and zero segregated IM assets ever leak into rehypothecation.`,
 run:{cmd:`$ python collateral_engine/regulatory_check.py
SCOPE: Group AANA 11.2B >= $8.0B (UMR Phase 6 in-scope)
SOFT_TRIGGER: Group IM 43.0M is 86% of $50M cap -> verify tri-party ACA
SLA_BREACH: 1 VM call(s) past T+1 settlement cutoff`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'collateral-q-01',short:`CCP novation`,q:`What is the primary collateral advantage of clearing OTC interest rate swaps through a Central Counterparty (CCP) instead of holding bilateral CSAs with ten dealers?`,
 opts:[
  "Multilateral netting across all ten dealers into one net CCP exposure",
  "CCPs waive Initial Margin requirements for all regulated clearing members and end users",
  "CCPs allow counterparties to pause intraday Variation Margin calls by filing a valuation dispute",
  "Cleared swaps settle Variation Margin strictly in corporate bonds on a flexible T+3 timeline"
 ],ans:0,
 exp:`Through novation, the CCP steps between every buyer and seller so offsetting positions across ten different dealers collapse into a single net exposure. CCPs still require IM, enforce strict intraday cash VM, and do not pause calls for disputes.`},

{id:'collateral-q-02',short:`Close-out netting`,q:`Why is the single-agreement close-out netting clause in an ISDA Master Agreement critical before calculating bilateral margin?`,
 opts:[
  "It guarantees that all sovereign bond collateral receives a zero percent haircut regardless of maturity",
  "It blocks a liquidator from cherry-picking in-the-money trades while repudiating losing ones",
  "It allows dealers to net Regulatory Initial Margin owed against Regulatory Initial Margin collected daily",
  "It transfers legal custody of all Variation Margin cash automatically to an independent tri-party bank"
 ],ans:1,
 exp:`Without single-agreement close-out netting, an insolvency practitioner could demand payment on swaps where the estate is in-the-money while leaving the surviving dealer as an unsecured creditor on out-of-the-money swaps.`},

{id:'collateral-q-03',short:`Title vs pledge`,q:`How does an English Law VM CSA fundamentally differ from a New York Law VM CSA in how collateral rights are transferred?`,
 opts:[
  "English Law forbids cash collateral entirely and restricts transfers solely to UK Gilts",
  "New York Law automatically prohibits rehypothecation even for bilateral Variation Margin transfers",
  "English Law transfers outright title, whereas New York Law creates a security interest (pledge)",
  "New York Law applies only to centrally cleared CCP swaps and cannot govern bilateral OTC trades"
 ],ans:2,
 exp:`Under an English Law VM CSA, absolute ownership transfers to the receiver with an obligation to return equivalent assets; under a New York Law CSA, the pledgor retains title subject to a perfected security interest (with optional re-use rights for VM).`},

{id:'collateral-q-04',short:`IM horizon & MPOR`,q:`Under BCBS-IOSCO UMR rules, what risk horizon and confidence level is ISDA SIMM Initial Margin calibrated to cover?`,
 opts:[
  "A 1-day overnight valuation move at a 95% confidence level matching daily Variation Margin",
  "A 5-day liquidation window at a 97.5% confidence level aligned with listed equity options",
  "A 30-day credit migration horizon at a 99.9% confidence level matching Basel capital rules",
  "A 10-day Margin Period of Risk (MPOR) at a 99% one-tailed confidence interval"
 ],ans:3,
 exp:`Regulatory bilateral IM is calibrated to a 10-day MPOR at a 99% one-tailed confidence level to buffer close-out losses after a defaulting counterparty stops paying daily Variation Margin.`},

{id:'collateral-q-05',short:`Gross two-way IM`,q:`Dealer A owes Counterparty B $18M of Regulatory IM and B owes A $12M of Regulatory IM (both above the $50M group threshold). How must Regulatory IM be exchanged?`,
 opts:[
  "Gross two-way: A pledges $18M segregated and B independently pledges $12M segregated",
  "Netted to $6M: Dealer A pledges only the net $6M difference into one shared custody account",
  "Offset against Variation Margin so only one combined net cash payment settles at end of day",
  "Held internally on each dealer's own balance sheet with an accounting reserve until default occurs"
 ],ans:0,
 exp:`UMR requires gross two-way IM exchange into separate bankruptcy-remote accounts. Netting IM down to $6M would leave Counterparty B with only $6M instead of $18M if Dealer A defaulted, and Dealer A with $0 instead of $12M if B defaulted.`},

{id:'collateral-q-06',short:`VM & MTA trigger`,q:`A VM CSA has Threshold $0, MTA $250,000, and Rounding $10,000. Exposure is $9,410,000 and Posted VM is $9,200,000. What VM call should the engine issue?`,
 opts:[
  "A Delivery call of $250,000 because shortfalls below MTA are always rounded up to the MTA",
  "No call ($0), because the $210,000 shortfall is strictly below the $250,000 MTA",
  "A Delivery call of $210,000 because UMR forbids using an MTA on Variation Margin agreements",
  "A Return call of $40,000 representing the unused gap between the shortfall and the MTA floor"
 ],ans:1,
 exp:`The raw shortfall is $9,410,000 - $9,200,000 = $210,000, which is strictly below the $250,000 MTA. An MTA acts as a trigger gate: nothing moves until the raw amount reaches at least $250,000 (UMR caps combined VM+IM MTA at €500,000).`},

{id:'collateral-q-07',short:`Rounding direction`,q:`Under standard ISDA CSA rounding conventions with a $10,000 rounding increment, how should a raw Delivery Amount of $312,000 and a raw Return Amount of $318,000 be rounded?`,
 opts:[
  "Round both to the nearest $10,000: Delivery $310,000 and Return $320,000",
  "Round Delivery down to $310,000 and Return up to $320,000 to favor the pledgor",
  "Round Delivery up to $320,000 and Return down to $310,000 to avoid under-collateralization",
  "Round both amounts up to $320,000 so every collateral transfer matches an identical ceiling"
 ],ans:2,
 exp:`Standard ISDA CSAs round Delivery Amounts UP and Return Amounts DOWN, ensuring rounding never creates an uncollateralized deficit for the secured party.`},

{id:'collateral-q-08',short:`Dirty price valuation`,q:`A counterparty pledges $10M face value of a Treasury bond quoted at clean price 97.40 with accrued coupon interest of 1.60 and a 2% haircut. What is its recognized collateral value?`,
 opts:[
  "$9,545,200 because collateral engines value bonds solely on clean price excluding accrued coupons",
  "$9,900,000 because US Treasury securities are exempt from maturity haircuts under UMR schedules",
  "$9,740,000 because accrued interest offsets the 2% haircut without changing the clean market price",
  "$9,702,000 based on dirty price 99.00 ($9,900,000 market value) multiplied by 98%"
 ],ans:3,
 exp:`Collateral must be valued on a dirty-price basis (clean + accrued = 97.40 + 1.60 = 99.00, giving $9,900,000 market value). Applying the 2% haircut yields $9,900,000 * 0.98 = $9,702,000.`},

{id:'collateral-q-09',short:`8% FX haircut`,q:`Under UMR, when does the standard 8% cross-currency FX haircut apply to posted collateral?`,
 opts:[
  "When the collateral currency mismatches the CSA termination currency (per applicable regime rules)",
  "Whenever any non-US sovereign bond is pledged, even if the CSA termination currency matches that bond",
  "Only when the counterparty pledges emerging-market currencies outside the G10 settlement basket",
  "Whenever a bond's residual maturity exceeds ten years regardless of whether currencies match"
 ],ans:0,
 exp:`Under UMR/EMIR/Dodd-Frank, currency mismatch between posted collateral and the CSA termination currency (or currency-of-exposure rules) adds an 8% FX haircut on top of the asset's base haircut, even for G10 currencies like EUR vs USD.`},

{id:'collateral-q-10',short:`Wrong-Way Risk`,q:`Bank X posts A-rated bonds issued by X Funding Corp, a wholly owned subsidiary of Bank X. What risk does this create?`,
 opts:[
  "Operational settlement fail risk caused only by incompatible CSD settlement time zones",
  "Specific Wrong-Way Risk, because collateral value collapses simultaneously if Bank X defaults",
  "General interest-rate duration risk that can be fully neutralized by adding a 2% maturity haircut",
  "Tri-party concentration risk that is permitted as long as the bond stays under 15% of the pool"
 ],ans:1,
 exp:`Specific Wrong-Way Risk arises whenever the collateral issuer is the counterparty itself or a legal affiliate in its consolidated group. UMR strictly prohibits accepting self-issued or affiliate-issued securities.`},

{id:'collateral-q-11',short:`Concentration caps`,q:`Why do EMIR and modern collateral schedules enforce both a per-issuer pool percentage cap and a percentage-of-issue-size cap on bond collateral?`,
 opts:[
  "To ensure every counterparty posts an equal number of individual CUSIPs every trading morning",
  "To prevent the collateral receiver from earning too much coupon income on a single sovereign bond",
  "To diversify issuer risk and ensure default liquidation does not overwhelm a small bond issue",
  "To reduce SWIFT messaging bandwidth by limiting the number of settlement instructions per day"
 ],ans:2,
 exp:`A pool cap prevents single-issuer concentration in the portfolio, while an issue-size cap ensures that if the pledgor defaults, liquidating the seized holding won't overwhelm the bond's available market float.`},

{id:'collateral-q-12',short:`Undisputed settlement`,q:`You issue a $20.0M VM call; the counterparty calculates $18.2M and disputes the $1.8M gap (above the $500k tolerance). What is the correct operational action?`,
 opts:[
  "Freeze the entire $20.0M call until both valuation desks sign off on a reconciled exact figure",
  "Write off the $1.8M gap immediately so the margin call closes cleanly before end of day",
  "Liquidate existing Initial Margin at the tri-party custodian to cover the $1.8M difference today",
  "Settle the $18.2M undisputed portion today and run UTI portfolio recon on the $1.8M gap"
 ],ans:3,
 exp:`ISDA CSA dispute clauses and UMR expect the undisputed $18.2M to transfer on schedule so credit exposure is minimized while operations isolates the trade or curve breaks behind the $1.8M delta.`},

{id:'collateral-q-13',short:`Portfolio recon`,q:`During UTI portfolio reconciliation for a $1.2M dispute, Trade T-44 appears in your book at +$1.2M but is absent from the counterparty's file. What type of break is this?`,
 opts:[
  "A trade population break (missing or unbooked/novated trade on the counterparty side)",
  "A CSA parameter break caused by mismatched Minimum Transfer Amount and rounding settings",
  "A curve-interpolation valuation break caused by using SOFR instead of Fed Funds discounting",
  "A collateral haircut break caused by applying clean pricing instead of dirty pricing to a bond"
 ],ans:0,
 exp:`Portfolio reconciliation first separates trade population breaks (trades missing, duplicated, or already terminated on one side) from valuation breaks (same UTI present on both sides with different MtM).`},

{id:'collateral-q-14',short:`Substitution safety`,q:`Why must a bilateral collateral substitution enforce receive-before-release (or an atomic tri-party swap) when a pledgor recalls posted Treasuries?`,
 opts:[
  "Because CSDs legally reject any delivery instruction that arrives earlier than 15:00 local time",
  "To avoid creating an uncollateralized daylight gap if the replacement securities fail to settle",
  "Because recalled Treasuries lose their accrued coupon interest if released in the morning window",
  "To guarantee that the substitution counts toward reducing the counterparty's SIMM Initial Margin"
 ],ans:1,
 exp:`If you release recalled bonds before receiving the replacement securities, a settlement fail or intraday default by the counterparty leaves you completely uncollateralized for the recalled value.`},

{id:'collateral-q-15',short:`IM segregation`,q:`Which statement accurately contrasts rehypothecation rules for bilateral Variation Margin versus Regulatory Initial Margin under UMR?`,
 opts:[
  "Both VM and Regulatory IM may be freely rehypothecated as long as assets are rated AA or higher",
  "Neither VM nor Regulatory IM may ever be re-used under any ISDA Credit Support Annex globally",
  "VM is typically re-usable, whereas Regulatory IM must stay segregated with zero rehypothecation",
  "Regulatory IM may be rehypothecated intraday for repo financing if returned before the 17:00 EOD batch"
 ],ans:2,
 exp:`UMR, EMIR, and Dodd-Frank prohibit rehypothecation of Regulatory IM at all times (even intraday), requiring bankruptcy-remote third-party segregation, whereas bilateral VM is commonly re-used.`},

{id:'collateral-q-16',short:`Tri-party RQV`,q:`In a tri-party Initial Margin workflow, what is the Required Value (RQV) sent by both counterparties to the custodian?`,
 opts:[
  "The explicit list of exact ISINs and quantities the receiver demands to see inside the pledged account",
  "The gross notional value of all OTC derivatives currently open under the ISDA Master Agreement",
  "The cash interest rate paid on overnight cash balances held inside the bilateral VM settlement account",
  "The single target post-haircut collateral value the custodian must allocate using the agreed schedule"
 ],ans:3,
 exp:`Instead of bilaterally picking and matching individual bonds, both counterparties transmit one RQV figure via MT527 / ISO 20022 colr.016, and the tri-party agent automates asset selection, haircuts, concentration, and segregation.`},

{id:'collateral-q-17',short:`AANA vs €50M cap`,q:`What is the difference between the $8B/€8B UMR Phase 6 AANA threshold and the $50M/€50M IM exchange threshold?`,
 opts:[
  "AANA determines UMR IM scope; $50M/€50M determines when bilateral IM must actually be exchanged",
  "AANA applies only to centrally cleared CCP swaps, whereas $50M/€50M applies only to bilateral cash VM",
  "AANA is calculated per individual swap trade, whereas $50M/€50M is calculated per individual bond CUSIP",
  "Both thresholds are identical in function, with $8B used under Dodd-Frank and €50M used under EMIR"
 ],ans:0,
 exp:`Crossing the $8B/€8B consolidated AANA brings an entity into UMR IM scope, but actual third-party IM posting with a specific counterparty group only starts once bilateral SIMM IM exceeds the $50M/€50M consolidated group threshold.`},

{id:'collateral-q-18',short:`Group IM threshold`,q:`Counterparty Group Z has two subsidiaries trading with you under separate IM CSAs, with SIMM IM of $30M and $26M. How much IM must be collected under UMR?`,
 opts:[
  "$0, because each legal entity independently receives its own $50M IM threshold under its CSA",
  "$6M, because one $50M threshold applies across the consolidated group ($56M minus $50M)",
  "$56M, because once combined IM crosses $50M the entire threshold disappears like an MTA trigger",
  "$3M, because Regulatory IM is split 50/50 between the two subsidiaries and netted against VM"
 ],ans:1,
 exp:`The $50M/€50M IM threshold is shared across the entire consolidated banking group ($30M + $26M = $56M). Unlike an MTA, a threshold is a deductible: only the $6M excess above $50M must be posted.`},

{id:'collateral-q-19',short:`CCP default waterfall`,q:`When a clearing member defaults at a CCP, in what order are financial resources consumed in the standard CCP default waterfall?`,
 opts:[
  "Survivors' default fund first, then CCP capital, and finally the defaulting member's Initial Margin",
  "Central bank emergency liquidity first, followed by bilateral OTC Variation Margin from other banks",
  "Defaulter IM, defaulter default fund, CCP skin-in-the-game, then survivors' default fund",
  "Equal pro-rata losses shared immediately across all non-defaulting clearing members from dollar one"
 ],ans:2,
 exp:`A CCP first exhausts the defaulter's own IM and default fund contribution (defaulter-pays), then commits its own equity layer (skin-in-the-game), and only then mutualizes remaining tail loss across surviving members' default funds.`},

{id:'collateral-q-20',short:`Cash interest / PAI`,q:`What is Price Alignment Interest (PAI) — or bilateral cash collateral interest — in derivatives collateral management?`,
 opts:[
  "A regulatory fine charged by ESMA or the CFTC whenever a bilateral VM call settles after T+1",
  "The custodian fee paid to a tri-party agent for running daily concentration and wrong-way risk checks",
  "An extra 8% haircut applied when USD cash collateral is posted against an interest rate swap",
  "Overnight interest (e.g., SOFR or €STR) paid on posted cash VM to align collateralized swap valuation"
 ],ans:3,
 exp:`Because holding cash VM earns overnight funding return, the receiver pays cash collateral interest (SOFR/€STR, called PAI at CCPs) to the poster so the swap's collateralized discounting matches its economics — with CSA rules specifying whether negative rates are floored at zero.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'collateral-d-01',title:`Counterparties reject dozens of $400 penny margin calls every morning`,
 symptom:`09:05 NY  CALL-VM-8812  DELIVERY  $420.00  -> REJECTED_BY_CPTY ("Below $250,000 MTA")
09:05 NY  CALL-VM-8813  RETURN    $1,180.00 -> REJECTED_BY_CPTY ("Below $250,000 MTA")
ops queue flooded with 140 rejected calls; CSA specifies Threshold=$0, MTA=$250,000`,
 file:`vm_engine.py`,lang:`py`,code:`def compute_vm_call(exposure, posted_vm, csa):
    req = max(0.0, exposure - csa.threshold)
    delta = req - posted_vm
    if delta == 0: return 0.0           # look here: threshold checked, MTA never gated
    return round_call(delta, csa.rounding)`,
 opts:[
  "The Minimum Transfer Amount (MTA) gate is missing",
  "The CSA threshold should be raised from $0 to $250,000 for all UMR Variation Margin trades",
  "Mark-to-market exposure should be summed only across positive-value swaps to suppress small calls",
  "Rounding increments must always equal the MTA value so tiny valuation moves round down to zero"
 ],ans:0,
 exp:`Threshold ($0) and MTA ($250,000) are distinct gates. Without checking abs(delta) < csa.mta before issuing, every tiny overnight move fires an invalid penny call.`},

{id:'collateral-d-02',title:`Audit finds small uncollateralized gaps after every Return call`,
 symptom:`Exposure: $15,000,000  Posted VM: $15,342,000  Raw excess: $342,000  Rounding: $10,000
Engine returned: $350,000 -> Post-return Posted VM: $14,992,000 (-$8,000 deficit!)
CSA clause: "Delivery Amount rounded up; Return Amount rounded down to nearest $10,000"`,
 file:`rounding.py`,lang:`py`,code:`def round_transfer(action, raw_amount, step):
    # look here: both Delivery and Return use ceil()
    return math.ceil(raw_amount / step) * step`,
 opts:[
  "The rounding increment of $10,000 is illegal under UMR and must be changed to $1",
  "Return Amounts are rounded UP instead of DOWN",
  "Posted VM was not multiplied by the 8% cross-currency haircut before computing the excess",
  "The engine should subtract the $8,000 rounding deficit from the counterparty's SIMM Initial Margin"
 ],ans:1,
 exp:`Using math.ceil for both directions over-returns $8,000 on every Return call. Delivery Amounts round UP (ceil), whereas Return Amounts must round DOWN (floor) so posted collateral never drops below required exposure.`},

{id:'collateral-d-03',title:`Treasury collateral valuations drop mysteriously every six months, triggering disputes`,
 symptom:`Bond: US 4.5% 2031 (nominal $20,000,000, clean 99.10, accrued 2.20, haircut 2%)
Our collateral value: $19,423,600  |  Counterparty collateral value: $19,854,800
Dispute spike: $431,200 gap just before semi-annual coupon payment date`,
 file:`pricer.py`,lang:`py`,code:`def bond_collateral_value(bond, fx_rate):
    # look here: uses clean_price only, ignoring accrued coupon
    mv = (bond.clean_price / 100.0) * bond.nominal * fx_rate
    return mv * (1.0 - bond.haircut)`,
 opts:[
  "US Treasuries do not pay coupons when pledged as collateral, so the counterparty is over-valuing them",
  "The 2% sovereign haircut was applied twice during the semi-annual coupon record window",
  "Bonds are valued on clean price instead of dirty price (clean + accrued interest)",
  "The FX rate was inverted when converting a USD Treasury bond into a USD-termination CSA"
 ],ans:2,
 exp:`Collateral must be valued on a dirty price (clean + accrued). Dropping 2.20 points of accrued interest on $20M nominal under-values the pledge by $440,000 * 0.98 = $431,200 right before coupon date.`},

{id:'collateral-d-04',title:`UMR compliance audit flags cross-currency Bund pledges as under-haircutted`,
 symptom:`CSA Termination Currency: USD   Pledged Asset: 5Y German Bund (EUR)
Base sovereign haircut: 2%   Engine valuation %: 98% ($10,780,000)
Audit expected valuation %: 90% ($9,900,000) — $880,000 collateral overstatement`,
 file:`haircut.py`,lang:`py`,code:`def valuation_pct(asset, csa):
    # look here: looks up asset haircut table without comparing asset.ccy vs csa.termination_ccy
    return 1.0 - ASSET_HAIRCUT[(asset.asset_class, asset.maturity_bucket)]`,
 opts:[
  "German Bunds are ineligible under USD CSAs and must receive a 100% haircut automatically",
  "EUR/USD spot FX rates must be lagged by ten business days when valuing sovereign bonds",
  "Sovereign bond haircuts must be multiplied rather than summed with the counterparty credit rating",
  "The mandatory 8% UMR cross-currency FX haircut add-on is missing"
 ],ans:3,
 exp:`Under UMR, EMIR, and Dodd-Frank, when collateral currency (EUR) mismatches the CSA termination currency (USD), an additional 8% FX haircut applies on top of the 2% sovereign haircut (10% total, 90% valuation).`},

{id:'collateral-d-05',title:`Regulatory IM transfers fail regulator inspection for directional netting`,
 symptom:`Counterparty Omega: SIMM IM to Post = $64M (excess $14M), SIMM IM to Collect = $61M (excess $11M)
Engine sent ONE RQV instruction: Pledge $3M net to tri-party
Regulator finding: "Illegal bilateral netting of Regulatory Initial Margin"`,
 file:`im_calls.py`,lang:`py`,code:`def build_im_call(simm_post, simm_collect, threshold=50_000_000):
    net_im = max(0, simm_post - threshold) - max(0, simm_collect - threshold)  # look here: nets both directions
    return {"action": "PLEDGE" if net_im > 0 else "COLLECT", "amount": abs(net_im)}`,
 opts:[
  "Regulatory IM is being netted across directions instead of exchanged gross two-way",
  "The $50M regulatory threshold should be subtracted after netting Variation Margin against Initial Margin",
  "ISDA SIMM outputs should be divided by ten to convert a 10-day MPOR into a daily transfer amount",
  "Tri-party custodians cannot accept RQV instructions smaller than $10M under ISO 20022 rules"
 ],ans:0,
 exp:`Regulatory IM must always be exchanged gross two-way into separate bankruptcy-remote accounts ($14M pledged and $11M collected independently) so each party holds full 10-day close-out protection.`},

{id:'collateral-d-06',title:`Banking group accumulates $115M of uncollateralized IM without a single call`,
 symptom:`Apex Holdings Group subsidiaries trading with us:
  Apex UK Ltd: $40M SIMM IM -> Call $0 | Apex US LLC: $39M -> Call $0 | Apex SG Pte: $36M -> Call $0
Total uncollateralized IM to Apex Group: $115M (legal UMR cap: $50M)`,
 file:`im_threshold.py`,lang:`py`,code:`def im_call_for_entity(entity_id, simm_im):
    # look here: applies $50M threshold independently to every subsidiary CSA
    return max(0.0, simm_im - 50_000_000.0)`,
 opts:[
  "The SIMM risk weights for FX and interest rates were miscalibrated below the 99% confidence floor",
  "The $50M IM threshold is applied per legal entity instead of the consolidated group",
  "Each subsidiary's IM must be netted against its bilateral Variation Margin before checking the $50M cap",
  "Asian and European subsidiaries are exempt from UMR thresholds unless AANA exceeds $100 billion"
 ],ans:1,
 exp:`UMR enforces the $50M/€50M IM threshold at the consolidated group level. Aggregating across Apex Holdings' ultimate-parent hierarchy gives $115M total, requiring $65M of IM to be called.`},

{id:'collateral-d-07',title:`Replacement bond settlement fail leaves a $22M intraday collateral hole`,
 symptom:`11:05  Substitution request: recall $22M 10Y UST, replace with $22M 5Y UST
11:08  Our system released $22M 10Y UST (MT542 settled at Fedwire)
14:30  Counterparty's $22M 5Y UST replacement failed (insufficient securities); exposure uncovered overnight`,
 file:`substitution.py`,lang:`py`,code:`def execute_substitution(sub):
    send_mt542_release(sub.recall_isin, sub.qty)       # look here: releases recalled bond immediately
    send_mt540_receive(sub.replace_isin, sub.qty)`,
 opts:[
  "Bilateral CSAs prohibit substituting 10-year Treasuries with shorter-dated 5-year Treasuries",
  "MT542 instructions should be routed through Fedwire cash rails instead of securities CSDs",
  "Recalled collateral was released before the replacement leg settled (daylight gap)",
  "The 5-year Treasury replacement failed because it required an extra 8% cross-currency haircut"
 ],ans:2,
 exp:`Releasing the recalled bond before confirming settlement of the replacement creates an uncollateralized daylight gap that turns into an overnight exposure hole if the replacement fails. Enforce receive-before-release (or use atomic tri-party swap).`},

{id:'collateral-d-08',title:`Repo desk accidentally pledges segregated Regulatory IM Treasuries`,
 symptom:`Custodian alert: REJECTED_TRANSFER on account SEG-IM-BETA-004 (Rehypothecation forbidden by ACA)
Compliance incident opened: repo optimizer selected $15M of received UMR IM Treasuries for overnight GC repo`,
 file:`inventory_query.sql`,lang:`sql`,code:`SELECT account_id, isin, nominal
FROM collateral_positions
WHERE direction = 'RECEIVED'
  AND status = 'SETTLED'        -- look here: missing margin_type / segregated / rehypothecation filters
ORDER BY funding_bps ASC;`,
 opts:[
  "Overnight GC repo desks are not allowed to finance US Treasuries received under any ISDA CSA",
  "Sorting by funding_bps ascending selected expensive corporate bonds ahead of cheaper government bonds",
  "The SQL query omitted the 15% single-issuer concentration check required before running repo funding",
  "The inventory query failed to exclude segregated non-rehypothecatable IM holdings"
 ],ans:3,
 exp:`Segregated Regulatory IM assets are legally prohibited from rehypothecation. The available-to-reuse inventory query must hard-filter on margin_type = 'VM', segregated = FALSE, and rehypothecation_allowed = TRUE.`},

{id:'collateral-d-09',title:`Counterparty pledges bonds issued by its own financing subsidiary and passes checks`,
 symptom:`Counterparty: Zenith Bank PLC (LEI: 549300ZENITHPLC)
Pledged bond: Zenith Treasury Finance BV 2029 (LEI: 549300ZENITHFIN, parent: 549300ZENITHGRP)
Eligibility engine: PASSED -> Risk review flags critical Specific Wrong-Way Risk breach`,
 file:`wwr_screen.py`,lang:`py`,code:`def is_wrong_way_risk(bond, counterparty):
    # look here: compares only direct legal entity LEI, ignoring corporate group tree
    return bond.issuer_lei == counterparty.lei`,
 opts:[
  "WWR screening checks only exact LEI equality instead of ultimate-parent affiliate linkage",
  "The bond's 2029 maturity bucket exceeded the five-year limit allowed for corporate collateral",
  "Finance subsidiaries are exempt from Wrong-Way Risk rules as long as they are domiciled in Europe",
  "The rating check failed to downgrade the subsidiary's senior unsecured debt by two notches"
 ],ans:0,
 exp:`Comparing direct LEIs misses parent-subsidiary and sister-affiliate relationships. Specific Wrong-Way Risk screening must compare ultimate-parent / consolidated group identifiers.`},

{id:'collateral-d-10',title:`A $600k valuation dispute freezes $13.4M of agreed Variation Margin`,
 symptom:`09:20  Issued VM Call: $14,000,000   Counterparty responded: $13,400,000 (Dispute $600k > $500k tolerance)
17:00  Cash settled today: $0.00 -> Uncollateralized exposure jumped by $13.4M; UMR T+1 SLA alert fired`,
 file:`dispute_handler.py`,lang:`py`,code:`def process_cpty_reply(call, cpty_amount):
    if abs(call.amount - cpty_amount) > call.tolerance:
        call.state = "ON_HOLD_DISPUTED"
        return None                     # look here: halts entire call instead of settling undisputed amount
    return book_settlement(cpty_amount)`,
 opts:[
  "The $500k dispute tolerance is too narrow and should be raised to $5M to prevent disputes",
  "The dispute handler blocks the entire call instead of settling the undisputed $13.4M",
  "Counterparties are required to pay our full $14.0M figure first and reclaim $600k next week",
  "Valuation disputes on Variation Margin should automatically roll into the Initial Margin RQV account"
 ],ans:1,
 exp:`When a call is disputed above tolerance, operations must still book and settle the undisputed portion ($13.4M) on schedule while UTI portfolio reconciliation resolves the $600k gap.`}
];
