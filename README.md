# Inventra – Inventory & Retail Management System
 
A full-stack web application for managing a retail business: products, stock, orders, purchases, returns, invoices, customers, employees and attendance, with analytics dashboards and reports.
 
**Live demo:** https://inventra.rf.gd
 
![Dashboard screenshot](screenshots/dashboard.png)
 
## Features
 
- **Dashboard:** total revenue, profit, orders, products and customers; top-selling products; sales by category; low-stock alerts; recent orders and activity.
- **Analytics:** KPI cards with period-over-period change, line and doughnut charts (Chart.js), and 7-day, 30-day, quarterly and yearly filters.
- **Reports:** sales, inventory, purchases, customers and employees reports with CSV export.
- **Products & Inventory:** SKU and barcode support, stock adjustments, warehouse-to-warehouse transfers, stock history, and automatic sync between Products and Inventory.
- **Orders:** line items, status tracking, automatic stock deduction, and auto-delivery after 3 days.
- **Purchases & Returns:** purchase orders that create or update stock, and a returns workflow.
- **Invoices:** create, view and print invoices.
- **People:** customers, employees and staff attendance.
- **Security & Audit:** bcrypt password hashing, session-based login, prepared statements, and an audit log (user, action, module, IP address, status).
- **Settings & Support:** application settings and a help and support ticket system.
- **Mobile API:** products endpoint for an Android app, plus a worker sync endpoint protected by a secret key.
 
## Tech Stack
 
| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, Chart.js, Font Awesome |
| Backend | PHP 8 (REST-style JSON endpoints, PDO) |
| Database | MySQL |
| Hosting | InfinityFree / XAMPP for local development |
 
## Project Structure
 
```
├── api/            # JSON endpoints (auth, orders, inventory, reports, ...)
├── config/         # Database configuration
├── includes/       # bootstrap.php (session, helpers) and Crud.php
├── *.html / *.css / *.js   # One page, stylesheet and script per module
└── logo.png
```
 
## Getting Started
 
1. Install [XAMPP](https://www.apachefriends.org/) (or any PHP 8 + MySQL stack).
2. Copy the project into `htdocs/inventra`.
3. Create a MySQL database and import the schema file (`database/schema.sql`).
4. Copy `config/db.example.php` to `config/db.php` and enter your own database credentials.
5. Set your own worker key in `api/worker_sync.php`, or load it from an environment variable.
6. Open `http://localhost/inventra/splash.html` and sign up for an account.
 
## Security Notes
 
Never commit real database credentials or the worker key. `config/db.php` is listed in `.gitignore`; use `config/db.example.php` as the template.
 
## What I Learned
 
- Designing a relational database and writing SQL for KPIs, trends and aggregations.
- Turning transactional data into dashboards and business reports.
- Building a secure, multi-module CRUD application end to end.
 
## Author
 
**Kashish Patel** – AI-Enabled Data Analyst
[LinkedIn](https://linkedin.com/in/your-profile) | patelkashish9091@gmail.com
 
