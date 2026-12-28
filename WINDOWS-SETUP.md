# Run the project on Windows

This guide starts the whole project on a Windows computer: the **database**, the **API**
and the **website**. Follow the steps in order. Every command is typed in the VS Code
terminal (press `Ctrl` + `` ` `` to open it).

## How the three parts fit together

    Website (frontend)  --->  API (api)  --->  Database (PostgreSQL in Docker)
    localhost:3000            localhost:4000   localhost:5432

Start them from right to left: database first, then the API, then the website.

---

## Part 1. Install the tools (one time only)

| Tool | Where to get it | Why |
|---|---|---|
| Node.js 24 LTS | https://nodejs.org | Runs the API and the website |
| Docker Desktop | https://www.docker.com/products/docker-desktop | Runs the database |
| Git | https://git-scm.com | Downloads the code |
| VS Code | https://code.visualstudio.com | Editor and terminal |

After installing, **restart the computer**, then open Docker Desktop and wait until it
says "Engine running". Docker Desktop must be open every time you work on the project.

Check that everything is installed. Open a terminal and run:

```powershell
node -v
npm -v
docker -v
git --version
```

Each line should print a version number. `node -v` must show 22 or higher.

---

## Part 2. Get the code and open it

```powershell
git clone <repository-address>
cd nepal-travel
code .
```

VS Code opens the project. From now on use the terminal inside VS Code.
The terminal must be in the project folder, the one that contains `api`, `frontend`
and `docker-compose.yml`.

---

## Part 3. Create the settings files (one time only)

The project reads its settings from two files that are not in Git. Create them by
copying the examples:

```powershell
Copy-Item .env.example .env
Copy-Item frontend\.env.example frontend\.env.local
```

The copied values already work on your own computer. You do not need to change anything
to get started.

> Before the site goes live, `JWT_SECRET` and `POSTGRES_PASSWORD` in `.env` must be
> replaced with real secret values. Never share or commit the `.env` file.

---

## Part 4. Start the database

```powershell
docker compose up -d postgres adminer
```

The first time, this downloads PostgreSQL, so it can take a few minutes.

Check that it is running:

```powershell
docker ps
```

You should see `travel_web_postgres` with the word `healthy`.

The database is empty at this point. The next part creates the tables.

---

## Part 5. Set up the API (one time only)

```powershell
cd api
npm install
npm run db:seed
```

- `npm install` downloads the packages the API needs.
- `npm run db:seed` creates all the tables and adds sample tours, hotels and staff.
  It prints `[APPLY]` and `[SEED]` lines and ends with `Done.`

Now give the admin user a password, so you can log in to the admin panel:

```powershell
node scripts/create-user.mjs admin@travelweb.example.np administrator
```

It asks for a password. Type at least 10 characters and press Enter. Remember it.

---

## Part 6. Start the API

Still inside the `api` folder:

```powershell
npm run dev
```

You should see:

    Travel-Web API listening on http://localhost:4000 (development)

Open http://localhost:4000/health in the browser. It should show `{"status":"ok"}`.

**Leave this terminal open.** Closing it stops the API.

---

## Part 7. Start the website

Open a **second** terminal (the `+` button at the top right of the terminal panel).

```powershell
cd frontend
npm install
npm run dev
```

You should see:

    - Local:   http://localhost:3000
    ✓ Ready

Open http://localhost:3000. The home page appears with tours from the database.

**Leave this terminal open too.**

---

## Everything is running. Where to look

| Address | What it is |
|---|---|
| http://localhost:3000 | The website |
| http://localhost:3000/admin/login | Admin panel. Log in with `admin@travelweb.example.np` and the password from Part 5 |
| http://localhost:4000/health | API check |
| http://localhost:4000/api/v1/packages?limit=2 | Sample data from the API |
| http://localhost:8080 | Adminer, to look inside the database |

To log in to Adminer:

| Field | Value |
|---|---|
| System | PostgreSQL |
| Server | `postgres` |
| Username | `travel_admin` |
| Password | the `POSTGRES_PASSWORD` value in `.env` |
| Database | `travel_web_dev` |

---

## Every day after the first time

Parts 1, 2, 3 and 5 are done only once. On a normal day:

1. Open Docker Desktop and wait for "Engine running".
2. Terminal 1, in the project folder:
   ```powershell
   docker compose up -d postgres adminer
   cd api
   npm run dev
   ```
3. Terminal 2, in the project folder:
   ```powershell
   cd frontend
   npm run dev
   ```
4. Open http://localhost:3000.

After `git pull`, run `npm install` again in `api` and `frontend`, and `npm run db:migrate`
in `api`, in case someone added packages or database changes.

## How to stop

- Press `Ctrl` + `C` in each terminal to stop the API and the website.
- Stop the database (your data is kept):
  ```powershell
  docker compose stop
  ```

---

## Common problems

**"npm : File ...npm.ps1 cannot be loaded because running scripts is disabled on this system"**
Windows is blocking scripts in PowerShell. Run this once, then close and reopen the terminal:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

**"npm error enoent Could not read package.json"** or **"Missing script: dev"**
The terminal is in the wrong folder. The project root has no `package.json`. Run
`cd api` or `cd frontend` first.

**Pressing F5 or the Run button in VS Code does nothing useful**
The project is not set up for that button. Start it with `npm run dev` in the terminal.

**"docker : The term 'docker' is not recognized"** or **"cannot connect to the Docker daemon"**
Docker Desktop is not installed or not open. Open it and wait for "Engine running".
If Docker Desktop asks for WSL 2, run `wsl --install` in a terminal opened as
administrator, then restart the computer.

**"port is already allocated" when starting Docker**
Another program is using the port, often a PostgreSQL installed on Windows (5432) or
another app (8080). Change `POSTGRES_PORT` or `ADMINER_PORT` in `.env` to a free number,
for example `5433` or `8090`. If you change `POSTGRES_PORT`, change the same number
inside `DATABASE_URL` too.

**"EADDRINUSE: address already in use :::4000"** (or 3000)
The API or website is already running in another terminal. Close that terminal, or find
and stop the program:

```powershell
netstat -ano | findstr :4000
taskkill /PID <number-from-the-last-column> /F
```

**"Missing required environment variable DATABASE_URL"**
The `.env` file is missing. Do Part 3 again. The file must be in the project root, not
inside `api`.

**"ECONNREFUSED 127.0.0.1:5432"** or the health page shows `unavailable`
The database is not running. Do Part 4 again and check `docker ps`.

**"password authentication failed for user travel_admin"**
The password in `.env` was changed after the database was first created. The database
still has the old one. To start again with an empty database (**this deletes all data in it**):

```powershell
docker compose down -v
docker compose up -d postgres adminer
cd api
npm run db:seed
```

**The website opens but shows no tours**
The API is not running, or the tables are empty. Check http://localhost:4000/health,
then run `npm run db:seed` in `api`.

**`.\database\scripts\migrate.ps1` fails**
Use `npm run db:seed` in `api` instead, as this guide does. It does the same job.
