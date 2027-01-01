-- CreateEnum
CREATE TYPE "AccountEnvironmentMode" AS ENUM ('SANDBOX', 'LIVE');

-- AlterTable
ALTER TABLE "seller_accounts" ADD COLUMN     "environment_mode" "AccountEnvironmentMode" NOT NULL DEFAULT 'SANDBOX',
ADD COLUMN     "external_store_name" VARCHAR(160),
ADD COLUMN     "granted_scopes" TEXT;

-- CreateTable
CREATE TABLE "oauth_states" (
    "id" UUID NOT NULL,
    "state_token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "marketplace_code" "MarketplaceCode" NOT NULL,
    "account_label" VARCHAR(120) NOT NULL,
    "shop_domain" VARCHAR(255),
    "reconnect_account_id" UUID,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "oauth_states_state_token_hash_key" ON "oauth_states"("state_token_hash");

-- CreateIndex
CREATE INDEX "oauth_states_user_id_idx" ON "oauth_states"("user_id");

-- CreateIndex
CREATE INDEX "oauth_states_expires_at_idx" ON "oauth_states"("expires_at");

-- AddForeignKey
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
