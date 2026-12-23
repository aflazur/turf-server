# Turf Booking: Server

## Problem
Phone-based turf booking causes double bookings and unclear payment status.

## Roles
- Player: browse, book, pay, see history
- Turf owner: manage own turfs, approve, decline and complete bookings
- Admin: view users, change roles, block users, see all payments

## Features
Email and Google login, search, filter, sort and pagination, hourly booking, SSLCommerz sandbox payment verified on the server, stats dashboard.

## Tech stack
TypeScript, Next.js, Tailwind CSS, Express, Prisma 7, PostgreSQL, SSLCommerz.

## Live links
- Client: ADD_VERCEL_LINK
- Server: ADD_RENDER_LINK
- Client repo: https://github.com/aflazur/turf-client
- Server repo: https://github.com/aflazur/turf-server

## Test logins (password: demo1234)
- Admin: admin@demo.com
- Owner: owner@demo.com
- Player: player@demo.com

## Token storage
The JWT is kept in an httpOnly cookie so page scripts cannot read it. Next.js proxies `/api` to Express, so the cookie is first-party.

## Design decision
`slotKey` is a unique column, so the database itself prevents two bookings of the same slot.

## Run locally
Copy `.env.example` to `.env`, then `npm install`, `npx prisma db push`, `npm run dev`.
