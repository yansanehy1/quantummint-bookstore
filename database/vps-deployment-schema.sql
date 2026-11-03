-- ==========================================
-- 1. ORGANIZATIONS, USERS, ROLES & CUGs
-- ==========================================
CREATE TABLE IF NOT EXISTS "Organizations" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "contactEmail" VARCHAR(255),
    "metadata" JSONB,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Users" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) UNIQUE NOT NULL,
    "phoneNumber" VARCHAR(20) UNIQUE,
    "password" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "role" VARCHAR(20) DEFAULT 'learner', -- learner, creator, admin, org_admin
    "cugId" UUID REFERENCES "Organizations"("id") ON DELETE SET NULL,
    "referralCode" VARCHAR(10) UNIQUE,
    "referredBy" UUID REFERENCES "Users"("id") ON DELETE SET NULL,
    "avatarUrl" VARCHAR(255),
    "isVerified" BOOLEAN DEFAULT FALSE,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 2. WALLETS & TRANSACTIONS (ACID Compliant)
-- ==========================================
CREATE TABLE IF NOT EXISTS "Wallets" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID UNIQUE NOT NULL REFERENCES "Users"("id") ON DELETE CASCADE,
    "availableBalance" DECIMAL(15, 4) DEFAULT 0.0000,
    "escrowBalance" DECIMAL(15, 4) DEFAULT 0.0000,
    "currency" VARCHAR(3) DEFAULT 'SLE',
    "status" VARCHAR(20) DEFAULT 'active',
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Transactions" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "Users"("id"),
    "walletId" UUID REFERENCES "Wallets"("id"),
    "type" VARCHAR(30) NOT NULL, -- deposit, withdrawal, payg_deduction, escrow_lock, escrow_refund, creator_earning, referral_bonus
    "amount" DECIMAL(15, 4) NOT NULL,
    "currency" VARCHAR(3) DEFAULT 'SLE',
    "paymentMethod" VARCHAR(50),
    "externalRef" VARCHAR(255),
    "status" VARCHAR(20) DEFAULT 'pending',
    "description" TEXT,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 3. BOOKS & CONTENT
-- ==========================================
CREATE TABLE IF NOT EXISTS "Books" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "creatorId" UUID NOT NULL REFERENCES "Users"("id"),
    "title" VARCHAR(255) NOT NULL,
    "author" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "priceUSD" DECIMAL(10, 2) DEFAULT 0.00,
    "priceSLL" DECIMAL(10, 2) DEFAULT 0.00,
    "pricePerMinute" DECIMAL(10, 4) DEFAULT 0.0500,
    "coverUrl" VARCHAR(255),
    "fileUrl" VARCHAR(255) NOT NULL,
    "hasAudio" BOOLEAN DEFAULT FALSE,
    "audioUrl" VARCHAR(255),
    "sellerId" UUID,
    "status" VARCHAR(20) DEFAULT 'draft', -- draft, processing, published
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 4. GAMIFICATION & AWARDS
-- ==========================================
CREATE TABLE IF NOT EXISTS "Awards" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "title" VARCHAR(100) NOT NULL,
    "roleTarget" VARCHAR(20) NOT NULL, -- learner, creator
    "description" TEXT,
    "iconUrl" VARCHAR(255),
    "rewardAmount" DECIMAL(15, 4) DEFAULT 0.0000,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "UserAwards" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "Users"("id") ON DELETE CASCADE,
    "awardId" UUID NOT NULL REFERENCES "Awards"("id") ON DELETE CASCADE,
    "unlockedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE("userId", "awardId")
);

-- Referral Program Table
CREATE TABLE IF NOT EXISTS "Referrals" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "referrerId" UUID NOT NULL REFERENCES "Users"("id"),
    "referredId" UUID REFERENCES "Users"("id"),
    "code" VARCHAR(10) NOT NULL,
    "status" VARCHAR(20) DEFAULT 'pending', -- pending, completed, expired
    "rewardAmount" DECIMAL(15, 4) DEFAULT 5.0000,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- B2B / CUG Groups (Legacy support for previous schema)
CREATE TABLE IF NOT EXISTS "UserGroups" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "type" VARCHAR(20) DEFAULT 'CUG',
    "status" VARCHAR(20) DEFAULT 'active',
    "sponsorId" UUID REFERENCES "Users"("id"),
    "maxMembers" INTEGER DEFAULT 2000,
    "prepaidBalance" DECIMAL(15, 2) DEFAULT 0.00,
    "currency" VARCHAR(3) DEFAULT 'SLE',
    "allowedBookIds" JSONB,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS "idx_transactions_user_id" ON "Transactions"("userId");
CREATE INDEX IF NOT EXISTS "idx_transactions_external_ref" ON "Transactions"("externalRef");
CREATE INDEX IF NOT EXISTS "idx_wallets_user_id" ON "Wallets"("userId");
CREATE INDEX IF NOT EXISTS "idx_users_cug_id" ON "Users"("cugId");
CREATE INDEX IF NOT EXISTS "idx_books_creator_id" ON "Books"("creatorId");
CREATE INDEX IF NOT EXISTS "idx_transactions_wallet_id" ON "Transactions"("walletId");
CREATE INDEX IF NOT EXISTS "idx_transactions_type" ON "Transactions"("type");
CREATE INDEX IF NOT EXISTS "idx_transactions_created_at" ON "Transactions"("createdAt");
CREATE INDEX IF NOT EXISTS "idx_transactions_reference_id" ON "Transactions"("externalRef"); -- Mapping to reference_id concept
