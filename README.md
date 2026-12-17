# SAN CAFE — QR Table Ordering System

React (Vite) + Supabase · Indira Nagar, Neyveli

The customer scans the QR code on the table, types their name, orders from the menu, and the order goes straight to the kitchen screen. Staff can also take orders on their phones for customers who don't want to use the QR code. When the customer is done, the cashier generates the bill.

---

## What's inside

| Screen | Link | Who uses it |
|---|---|---|
| Customer menu | `/t/1` … `/t/10` (one per table QR) | Customers (no login) |
| Take Order | `/staff/order` | Waiter, Cashier, Admin |
| Kitchen (live) | `/staff/kitchen` | Chef (+ everyone can view) |
| Cashier & bills | `/staff/cashier` | Cashier, Admin |
| Admin panel | `/staff/admin` | Admin |
| Staff login | `/login` | All staff |

**Customer (QR)**
- Scanning the table QR opens the menu with the table number already filled in ("Table 3")
- Customer types their name, then picks items. Menu has categories, search and a veg-only filter
- Out-of-stock items show "Out of stock" right away, with no refresh needed
- Biryani shows only at lunch time (12–4 PM). You can change the time in Admin → Categories
- **Send to Kitchen**, then watch the status live: Received → Preparing → Ready → Served
- **Edit or cancel the order** while it is still "New". Once the kitchen starts it, it's locked, but the customer can still place another order
- The bill shows on the customer's phone once the cashier generates it

**Waiter (phone order)**
- Pick a table, type the customer's name (or add to a running bill), add items, then Send to Kitchen
- "Running orders": edit any order, mark it Served

**Kitchen**
- Live board: New → Preparing → Ready, with a "ding" sound for each new order
- Shows table number, customer name, items, cooking notes and an "EDITED" badge
- 📦 Stock button: switch items In stock / Out of stock

**Cashier**
- Every running table with its orders and running total
- **Generate bill** marks everything as delivered and creates the bill on its own (GST, discount, round-off)
- Print the bill, then mark it paid by Cash / UPI / Card
- Today's collection (Cash / UPI / Card), unpaid bills, and old bills

**Admin**
- Menu items: add / edit / delete, price, veg / non-veg, photo link, in stock, show on menu
- Categories: add new ones (Shakes, Desserts…), with an optional time window
- Stock, Tables & QR codes (print / download PNG, add more tables)
- Sales report (today / 7 days / 30 days, top-selling items, GST)
- Staff roles, and cafe settings (name, address, phone, GSTIN, GST %, bill message)

---

## Setup (about 15 minutes)

### 1. Supabase
1. Create a project at https://supabase.com
2. Go to **SQL Editor → New query**, paste everything from **`supabase/schema.sql`** and click **Run**.
   This creates the tables, security rules, functions, live updates, 10 tables and the starter menu.
3. Go to **Authentication → Users → Add user → Create new user**, enter your email and password, and tick **Auto Confirm User**.
4. Back in the SQL Editor, make yourself admin (use your own email):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
5. (Recommended) **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up". Only you create staff accounts.

### 2. Run the website on your laptop
Install Node.js 18 or newer, then:
```bash
cd san-cafe
cp .env.example .env        # on Windows: copy .env.example .env
```
Open `.env` and fill in the values from **Supabase → Project Settings → API**:
```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...   (the "anon public" key)
```
Then:
```bash
npm install
npm run dev
```
Open http://localhost:5173/login, log in, and you're the admin.
Open http://localhost:5173/t/1 to see what a customer sees.

> **Testing on your phone (same Wi-Fi):** `npm run dev` prints a "Network" address like `http://192.168.1.5:5173`. Open that on the phone. To make the QR codes work on the phone too, set `VITE_PUBLIC_SITE_URL=http://192.168.1.5:5173` in `.env` and restart.

### 3. Add staff
1. Supabase → Authentication → Add user (one for each chef / waiter / cashier, with Auto Confirm ticked)
2. In the app go to **Admin → Staff** and pick each person's role

| Role | Can do |
|---|---|
| Admin | Everything |
| Chef | Kitchen board + stock in/out |
| Waiter | Take orders, edit orders, mark served, view kitchen |
| Cashier | Bills, payments, take orders, view kitchen |

### 4. Go live (free hosting)
**Vercel:** push the folder to GitHub, then import it at vercel.com. Add the two `VITE_SUPABASE_*` variables and set `VITE_PUBLIC_SITE_URL=https://your-site.vercel.app`, then deploy. (`vercel.json` is already included.)

**Netlify:** build command `npm run build`, publish folder `dist`, and the same environment variables. (`public/_redirects` is already included.)

### 5. Print the QR codes
Admin → **Tables & QR** → **Print all QR codes** (or download each one as a PNG). Stick each one on its table.
⚠️ Print them **after** the site is live, so the QR codes hold the real website address.

---

## How the order flow works

```
Customer scans QR (Table 3) ─┐
                             ├─► order ─► Kitchen: New → Preparing → Ready → Served
Waiter takes order (phone) ──┘                          (customer sees each step live)
                                                                    │
                                    Cashier: Generate bill ◄────────┘
                                    (marks all delivered + creates bill)
                                                │
                                    Paid: Cash / UPI / Card ─► Customer sees "Thank you"
```

- One **customer visit** = one bill. It can have many orders (e.g. starters first, then mojitos later).
- Two groups at the same table can each scan the QR code and get separate bills.

## Security (already handled in the SQL)
- Customers can only **read the menu**. They can't see other people's orders or change prices.
- Every order is checked on the server: real price from the database, item in stock, lunch time for biryani, quantity 1–50.
- Each customer's phone keeps a private secret key for their own order. Only that phone can edit or cancel it.
- Staff screens need a login, and each role only sees what it's allowed to.

## Making changes
- **Menu / prices / stock:** Admin panel (no code needed)
- **Cafe name, phone, GST %:** Admin → Cafe settings
- **Colours / fonts:** `src/styles.css` (top of the file)
- **Phone number:** the default is a placeholder (`+91 98765 43210`). Change it in Admin → Cafe settings.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Supabase keys are missing" | Check `.env`, then restart `npm run dev` |
| Logged in but "Waiting for access" | Admin must set your role in Admin → Staff (or run the SQL `update` in step 1.4) |
| Kitchen not updating live | Make sure the whole `schema.sql` ran (the last part turns on live updates). The screen also refreshes every 20 seconds as a backup |
| QR opens localhost on phone | Set `VITE_PUBLIC_SITE_URL` to the live site and reprint |
| Biryani says "Not now" | It's outside 12–4 PM. Change the time in Admin → Categories → "All day" |

## Project structure
```
supabase/schema.sql        ← paste into Supabase SQL Editor
src/
  pages/Customer.jsx       ← QR customer menu + my orders + bill
  pages/Waiter.jsx         ← take order on phone
  pages/Kitchen.jsx        ← live kitchen board + stock
  pages/Cashier.jsx        ← bills & payments
  pages/admin/*            ← admin panel
  components/*             ← menu, cart, bill receipt, layout
  lib/*                    ← supabase client, live data hooks, helpers
```
