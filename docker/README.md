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

## Upgrading from a version with MemMachine

Neo4j and MemMachine are no longer used. Remove their containers with:

```bash
docker compose -f docker/docker-compose.yml up -d --remove-orphans
```

Their data volumes are left in place. Delete `docker_neo4j_data` and `docker_neo4j_logs` yourself once you are sure you don't need them. Keep `docker_postgres_data`: it holds your AlcheMix data.
