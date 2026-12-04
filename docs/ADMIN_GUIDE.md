# Administrator Guide

## First-time setup

1. Register your own account on the website (normal customer signup).
2. Promote yourself with the SQL snippet in docs/SUPABASE_SETUP.md (step 7).
3. Sign in at **`/admin/login`**. The backend validates your role from the
   `admin_roles` table on every request — frontend edits can never grant access.

## Roles

| Role | Access |
| --- | --- |
| `super_admin` | Everything, including granting/revoking administrator roles |
| `admin` | All modules except role management |
| `support` | Users, agents, transactions, referrals (read + triage) |
| `finance` | Stats, commissions, transactions, payments, withdrawals, audit |

Grant additional roles in **Admin → Settings → Administrator roles** (super_admin only).

## Module walkthrough

### Overview
Live aggregates: customers, agents, wallet balances, transaction volume/status, commissions,
referral rewards, deposits and pending withdrawals, plus a 14-day volume chart and the latest
transactions.

### Users
Search by name/phone/email/referral code; suspend or reactivate accounts (suspension blocks all
API access immediately — enforced by `requireUser`).

### Agents
Review applications (`pending`), approve/suspend/reject, set agent levels and assign parent
agents (the Master → Sub-Agent hierarchy). Approved agents get level pricing and commissions.

### Catalogue
Manage networks, data plans and biller products (airtime, electricity DISCOs, cable packages,
exam PINs). Set **cost price** (what the provider charges you) and **retail price** (customer
price) per item in kobo. Disable anything you cannot deliver.

> The migration seed contains **development placeholder prices** — review every item before
> going live.

### Pricing
Agent pricing rules with precedence: **user override → agent level + product → agent level
(service) → product rule → stored retail price**. Models: retail, cost + percentage markup,
cost + fixed markup, fixed price. All prices are applied server-side at purchase time.

### Commissions
- **Rules tab** — create rules: beneficiary (buying agent or parent agent), calculation
  (percentage/fixed), settlement (instant to wallet, or admin-approved), scoped to service,
  product or agent level.
- **Entries tab** — every commission for every transaction. Settle pending entries or reverse
  settled ones (reversal debits the beneficiary wallet and is itself one-time).

### Referrals
Configure the programme: on/off, registration reward, first-transaction reward, minimum first
transaction amount, phone-verification requirement. Review referred users and settled rewards.

### Transactions
Search by reference/provider reference; filter by status and service. **Inspect** shows the
stored provider request/response for reconciliation and support. **Refund** is available only
for failed transactions that have not been refunded — pending transactions must first resolve
via the reconcile cron.

### Payments
Deposit intents (Paystack) with fees and credit timestamps, plus the deduplicated webhook event
log.

### Withdrawals
Review customer payout requests: **Approve** debits the wallet immediately (funds held for
payout), **Reject** releases nothing (or refunds if already approved), **Mark paid** records the
payout reference after you send the money.

### Settings
Feature switches (agent system, referral programme, maintenance mode), provider configuration
notes, and administrator role management.

### Audit logs
Every administrative action and sensitive mutation is recorded with actor, entity, metadata and
IP. Filter by action prefix (e.g. `admin.`).

## Operational runbook

- **Pending transactions stuck?** The cron (`/api/v1/cron/reconcile`, every 10 minutes) asks the
  provider for the authoritative status. If a provider is permanently unreachable, decide
  manually: refund via Admin → Transactions (failed-only) or wait.
- **Pause purchases** (provider outage): Settings → maintenance mode ON. Customers see a clear
  message; wallet funding keeps working.
- **Disabling a data plan/product:** Catalogue → toggle the item off. In-flight purchases are
  unaffected; new ones are rejected with a clear message.
