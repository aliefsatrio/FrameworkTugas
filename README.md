# Library & Bookstore REST API

Backend REST API untuk manajemen katalog buku, pengguna, hak akses (role & permission), serta transaksi pemesanan, pembayaran, dan pengiriman buku menggunakan **NestJS**, **TypeORM**, dan **PostgreSQL**.

**Author:** Alif Satrio (`alifsatrio757@gmail.com`)

## Teknologi

- **Framework:** NestJS 12 (TypeScript)
- **Database & ORM:** PostgreSQL 16 + TypeORM
- **Validasi:** `class-validator`, `class-transformer`, `joi`
- **Testing & Linting:** Vitest, Supertest, Oxlint, Prettier

## Modul & Endpoint Utama

- `/auth` — Registrasi, login, lupa password, dan pemulihan password
- `/books`, `/authors`, `/book-authors`, `/categories`, `/publishers` — Manajemen katalog buku beserta relasinya
- `/users`, `/customer-addresses` — Manajemen pengguna dan alamat pengiriman pelanggan
- `/role`, `/permission`, `/user/:id/assign-role` — Manajemen role dan permission
- `/orders`, `/order-items`, `/payments`, `/shipments` — Manajemen transaksi pesanan, pembayaran, dan pengiriman

## Konfigurasi Environment

Salin `.env.example` menjadi `.env` lalu sesuaikan nilainya (default sesuai dengan `docker-compose.yml`):

```env
PORT=3000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=root
DB_PASSWORD=secret
DB_DATABASE=library
```

## Cara Menjalankan

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Jalankan PostgreSQL via Docker:**
   ```bash
   docker compose up -d
   ```

3. **Build & jalankan migrasi database:**
   ```bash
   npm run migration:run
   ```

4. **Jalankan aplikasi:**
   ```bash
   # mode development
   npm run start:dev

   # mode produksi
   npm run build
   npm run start:prod
   ```

## Pengujian & Linting

```bash
# unit tests
npm run test

# e2e tests
npm run test:e2e

# linter
npm run lint
```
