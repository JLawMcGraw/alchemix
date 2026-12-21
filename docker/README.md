# Docker Configuration

| File | Purpose |
|------|---------|
| `docker-compose.yml` | PostgreSQL for local development |
| `docker-compose.prod.yml` | Adds the API and frontend, with production settings |
| `docker-compose.test.yml` | Runs the API tests in Docker |
| `Dockerfile.dev`, `Dockerfile.prod` | Frontend images (the API image is `api/Dockerfile`) |

## Development

```bash
docker compose -f docker/docker-compose.yml up -d
docker exec alchemix-postgres psql -U memmachine -c "CREATE DATABASE alchemix;"   # first time only
npm run dev:all
```

The database user is still called `memmachine`, so that existing data keeps working.

## Full stack

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.prod.yml up
```

Set `JWT_SECRET`, `POSTGRES_PASSWORD`, `FRONTEND_URL` and `ANTHROPIC_API_KEY` in the environment or `docker/.env`.

In production the API only accepts HTTPS. Put a proxy that sends `X-Forwarded-Proto: https` in front of the website, such as Caddy or your host's own.

## Deploying to a host

Run two services from this repository:

| Service | Dockerfile | Settings |
|---------|------------|----------|
| API | `api/Dockerfile` | `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL` (the website's address), and optionally `ANTHROPIC_API_KEY` and `RESEND_API_KEY` |
| Website | `docker/Dockerfile.prod` | `API_URL` (the API's address) as a **build argument** |

- Visitors only use the website. It passes `/api`, `/auth` and `/uploads` on to the API, so rebuild it if the API's address changes.
- `API_URL` must use HTTPS, or the website must be reached through a proxy that sends `X-Forwarded-Proto: https`.
- Mount a volume on `/app/uploads` in the API service. Without one, bottle photos are lost on every deploy.
- Set `DATABASE_SSL=false` only if the database is on a private network without TLS.

## Upgrading from a version with MemMachine

Neo4j and MemMachine are no longer used. Remove their containers with:

```bash
docker compose -f docker/docker-compose.yml up -d --remove-orphans
```

Their data volumes are left in place. Delete `docker_neo4j_data` and `docker_neo4j_logs` yourself once you are sure you don't need them. Keep `docker_postgres_data`: it holds your AlcheMix data.
