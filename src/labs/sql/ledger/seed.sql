select setseed(0.42);

insert into account
select g, 'ACC-' || lpad(g::text, 5, '0'),
       case when g <= 10 then 'desk' when g <= 60 then 'fund' else 'client' end,
       case when g <= 10 then null when g <= 60 then 1 + (g % 10) else 11 + (g % 50) end
from generate_series(1, 2000) g;

insert into instrument values
 ('GILT10','XLON','GBP'),('GILT30','XLON','GBP'),('UKX','XLON','GBP'),('FTSE250','XLON','GBP'),
 ('BUND10','XETR','EUR'),('DAX','XETR','EUR'),('OAT10','XPAR','EUR'),('CAC','XPAR','EUR'),
 ('UST10','XNYS','USD'),('UST2','XNYS','USD'),('SPX','XNYS','USD'),('NDX','XNYS','USD');

-- 300,000 trades; ids rise with trade_date, so the table is physically ordered by date
insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status)
select 'T' || lpad(g::text, 8, '0'), 61 + (random() * 1939)::int, i.code, i.market, i.ccy,
       (1 + random() * 999)::int * case when random() < 0.5 then 1 else -1 end,
       round((50 + random() * 150)::numeric, 4),
       d, d + 2,
       case when d > date '2026-06-20' then 'pending' when random() < 0.01 then 'failed' else 'settled' end
from (select g, date '2025-01-01' + (g * 546 / 300000) as d, 1 + (random() * 11)::int as k from generate_series(0, 299999) g) s
join (select code, market, ccy, row_number() over (order by code) as k from instrument) i using (k);

-- two entries per trade: client leg and desk cash leg
insert into ledger_entry (trade_id, account_id, amount, posted_at, memo)
select t.id, t.account_id, -round(t.qty * t.price, 2), t.settle_date + time '09:00' + random() * interval '8 hours', 'settlement'
from trade t;
insert into ledger_entry (trade_id, account_id, amount, posted_at, memo)
select t.id, 1 + (t.id % 10)::int, round(t.qty * t.price, 2), t.settle_date + time '09:00' + random() * interval '8 hours', 'settlement'
from trade t;

analyze;
