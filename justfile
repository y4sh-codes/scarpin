set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

default:
    @just --list

setup:
    if [[ -f bun.lock ]]; then bun install --frozen-lockfile; else bun install; fi
    if [[ ! -e .env ]]; then cp .env.example .env; fi

dev: dev-web

# Frontend only: skips server runtime env validation so the UI runs without API keys.
dev-ui:
    SCARPIN_UI_ONLY=1 bun run dev

dev-web:
    bun run dev

dev-workers:
    #!/usr/bin/env bash
    set -euo pipefail
    bun src/workers/upload-worker.ts &
    upload_pid=$!
    bun src/workers/email-worker.ts &
    email_pid=$!
    trap 'kill "$upload_pid" "$email_pid" 2>/dev/null || true; wait "$upload_pid" "$email_pid" 2>/dev/null || true' EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM
    wait -n "$upload_pid" "$email_pid"

build:
    bun run build

start:
    bun run start

lint:
    bun run lint

typecheck:
    bun run typecheck

knip:
    bun run knip

format:
    bun run format

test:
    bun run test

ci: lint typecheck knip test build

db-generate:
    bun --env-file=.env run drizzle-kit generate --config=drizzle.config.ts

db-migrate:
    bun --env-file=.env run drizzle-kit migrate --config=drizzle.config.ts

db-push:
    bun --env-file=.env run drizzle-kit push --config=drizzle.config.ts

db-studio:
    bun --env-file=.env run drizzle-kit studio --config=drizzle.config.ts

db-seed:
    bun src/db/seed.ts

worker-upload:
    bun src/workers/upload-worker.ts

worker-email:
    bun src/workers/email-worker.ts

worker-file-scan-dispatch:
    bun src/workers/dispatch-file-scans.ts

cleanup-submission-uploads:
    bun src/workers/cleanup-submission-uploads.ts

docker-up:
    docker compose up -d --wait
    docker compose run --rm --no-deps minio-init
    docker compose exec -T localstack awslocal sqs create-queue --queue-name file-scan
    just setup-local-email-queue

setup-local-email-queue:
    #!/usr/bin/env bash
    set -euo pipefail
    queue_url() {
      docker compose exec -T localstack awslocal sqs get-queue-url --queue-name "$1" --query QueueUrl --output text 2>/dev/null ||
        docker compose exec -T localstack awslocal sqs create-queue --queue-name "$1" --query QueueUrl --output text
    }
    email_url=$(queue_url email)
    dlq_url=$(queue_url email-dlq)
    dlq_arn=$(docker compose exec -T localstack awslocal sqs get-queue-attributes --queue-url "$dlq_url" --attribute-names QueueArn --query Attributes.QueueArn --output text)
    attributes=$(bun -e 'console.log(JSON.stringify({RedrivePolicy: JSON.stringify({deadLetterTargetArn: process.argv[1], maxReceiveCount: 6})}))' "$dlq_arn")
    docker compose exec -T localstack awslocal sqs set-queue-attributes --queue-url "$email_url" --attributes "$attributes"

docker-down:
    docker compose down
