# ABS Tour

The public website of the nepal-travel project, built with Next.js and TypeScript.

## Start it

You need Node.js 20.9 or newer. The tours and destinations come from the API, so start
the database and the API first (see ../api/README.md).

    npm install
    npm run dev

Then open http://localhost:3000. Changes appear as soon as you save a file.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site while you work on it |
| `npm run typecheck` | Finds TypeScript mistakes |
| `npm run build` | Prepares the live version |
| `npm start` | Runs the live version |

## Where things are

    public/images/       photos
    src/app/             pages: layout.tsx (header and footer), page.tsx (home)
    src/components/      one file for each part of the page
    src/styles/          globals.css (design)
    src/data/            contact details, destination photos, photo credits
    src/lib/             calls to the API, tour search rules, price formatting
    src/proxy.ts         security rules sent to the browser

Tours, prices and destinations are in the database, not in this folder. Changes there appear
on the website within about a minute. To use another API address, copy `.env.example` to `.env.local`.

To change the brand colours, edit the top of `src/styles/globals.css`.

## Before going live

- Replace the sample details in `src/data/contact.ts`, and remove the word "sample"
  from `Contact.tsx`.
- Check the tours and prices in the database. The seed data is for development only.
- Set `API_URL` to the address of the live API.
- Use HTTPS.
- Keep the photo credits in the footer, or replace the photos with your own.
