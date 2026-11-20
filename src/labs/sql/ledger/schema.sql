-- Settlement ledger: accounts form a tree, trades settle, every trade posts two ledger entries (double entry).
create table account (
  id        int primary key,
  name      text not null unique,
  kind      text not null check (kind in ('desk', 'fund', 'client')),
  parent_id int references account (id)
);

create table instrument (
  code   text primary key,
  market text not null,
  ccy    char(3) not null
);

create table trade (
  id          bigint generated always as identity primary key,
  ref         text not null unique,                 -- idempotency key from the upstream system
  account_id  int not null references account (id),
  instrument  text not null references instrument (code),
  market      text not null,                        -- denormalised on purpose: it is a function of instrument
  ccy         char(3) not null,
  qty         int not null check (qty <> 0),
  price       numeric(18, 4) not null check (price > 0),
  trade_date  date not null,
  settle_date date not null,
  status      text not null check (status in ('pending', 'settled', 'failed')),
  created_at  timestamptz not null default now()
);

create table ledger_entry (
  id         bigint generated always as identity primary key,
  trade_id   bigint not null references trade (id),   -- note: no index on the foreign key yet
  account_id int not null references account (id),
  amount     numeric(18, 2) not null,                 -- signed: debits negative, credits positive
  posted_at  timestamptz not null,
  memo       text
);
